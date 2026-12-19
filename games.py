"""Turn-based 1:1 games played back and forth via private WhatsApp links."""
import re

from flask import Blueprint, abort, current_app, flash, jsonify, redirect, render_template, request, url_for
from flask_login import current_user, login_required

import catalog
from cards import clean
from extensions import csrf, limiter
from mailer import send_email
from models import Game, User, db, utcnow

bp = Blueprint("games", __name__)

_WIN_LINES = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),  # rows
    (0, 3, 6), (1, 4, 7), (2, 5, 8),  # cols
    (0, 4, 8), (2, 4, 6),             # diagonals
)


def _check_ttt_outcome(board):
    for line in _WIN_LINES:
        a, b, c = line
        if board[a] and board[a] == board[b] == board[c]:
            return f"won_{board[a]}", list(line)
    if all(cell for cell in board):
        return "draw", None
    return "active", None


def _series_score(series_id):
    rows = Game.query.filter_by(series_id=series_id).all()
    return {
        "a": sum(1 for g in rows if g.status == "won_a"),
        "b": sum(1 for g in rows if g.status == "won_b"),
        "draw": sum(1 for g in rows if g.status == "draw"),
        "total": len(rows),
    }


def _player_url(token):
    return f"{current_app.config['BASE_URL']}/g/{token}"


def _share_text(game, sender_role):
    opp_role = "b" if sender_role == "a" else "a"
    sender_name = game.player_a_name if sender_role == "a" else game.player_b_name
    opp_token = game.token_b if opp_role == "b" else game.token_a
    url = _player_url(opp_token)
    st = game.state
    last_note = (st.get("last_move") or {}).get("note")
    note_txt = f' "{last_note}"' if last_note else ""

    if game.status == f"won_{sender_role}":
        return f"{sender_name} just won our game of X's & O's!{note_txt} See the final board or play a rematch: {url}"
    if game.status == "draw":
        return f"It's a draw in X's & O's!{note_txt} See the final board or play a rematch: {url}"
    if game.move_count == 0:
        return f"{sender_name} challenged you to a game of X's & O's! Tap to make the first move: {url}"
    if game.move_count == 1 and sender_role == "a":
        return f"{sender_name} challenged you to a game of X's & O's and already made Move #1!{note_txt} Your turn: {url}"
    return f"Your turn in X's & O's! {sender_name} just played Move #{game.move_count}.{note_txt} Play here: {url}"


def _notify_opponent_move(game, moved_role, note):
    if not game.notify_turn or moved_role != "b":
        return
    try:
        creator = db.session.get(User, game.user_id)
        if not creator:
            return
        url = _player_url(game.token_a)
        if game.status == "won_b":
            subj = f"{game.player_b_name} won your X's & O's game"
            body = f"{game.player_b_name} just played the winning move (Move #{game.move_count})."
        elif game.status == "draw":
            subj = f"Draw in X's & O's with {game.player_b_name}"
            body = f"Move #{game.move_count} ended in a draw!"
        else:
            subj = f"Your turn in X's & O's vs {game.player_b_name}"
            body = f"{game.player_b_name} just played Move #{game.move_count}."
        if note:
            body += f'\nNote: "{note}"'
        send_email(creator.email, subj, body + f"\n\nPlay your move: {url}")
    except Exception:
        current_app.logger.exception("game notify email failed for game %s", game.id)


def _live_game_and_role(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", token or ""):
        abort(404)
    game = Game.query.filter((Game.token_a == token) | (Game.token_b == token)).first()
    if not game or game.is_expired:
        return None, None
    return game, game.role_for(token)


def game_payload_for(game, role):
    st = game.state
    opp_role = "b" if role == "a" else "a"
    opp_token = game.token_b if opp_role == "b" else game.token_a
    can_handoff = (game.turn == opp_role) or (game.status != "active")
    return {
        "id": game.id,
        "gameType": game.game_type,
        "role": role,
        "myName": game.player_a_name if role == "a" else game.player_b_name,
        "oppName": game.player_b_name if role == "a" else game.player_a_name,
        "myMark": "X" if role == "a" else "O",
        "oppMark": "O" if role == "a" else "X",
        "turn": game.turn,
        "isMyTurn": game.status == "active" and game.turn == role,
        "status": game.status,
        "moveCount": game.move_count,
        "board": st.get("board") or [""] * 9,
        "lastMove": st.get("last_move"),
        "winLine": st.get("win_line"),
        "series": _series_score(game.series_id),
        "daysLeft": game.days_left,
        "myUrl": _player_url(game.token_a if role == "a" else game.token_b),
        "oppUrl": _player_url(opp_token) if can_handoff else None,
        "shareText": _share_text(game, role) if can_handoff else None,
        "moveUrl": url_for("games.make_move", token=game.token_a if role == "a" else game.token_b),
        "rematchUrl": url_for("games.rematch", token=game.token_a if role == "a" else game.token_b),
    }


@bp.post("/api/games")
@login_required
@limiter.limit("30 per hour")
def create_game():
    cfg = current_app.config
    data = request.get_json(silent=True) or {}
    game_type = str(data.get("game_type") or "tictactoe").strip()
    if game_type != "tictactoe":
        return jsonify(error="Pick a valid game."), 400
    player_a = clean(data.get("from"), cfg["MAX_NAME_CHARS"])
    player_b = clean(data.get("to"), cfg["MAX_NAME_CHARS"])
    if not player_a:
        return jsonify(error="Add your name so your opponent knows who challenged them."), 400
    if not player_b:
        return jsonify(error="Add your opponent's name."), 400

    board = [""] * 9
    move_count = 0
    turn = "a"
    last_move = None
    history = []
    note = clean(data.get("note"), 140) or None

    raw_first = data.get("first_move")
    if raw_first not in (None, ""):
        try:
            idx = int(raw_first)
        except (TypeError, ValueError):
            return jsonify(error="Pick a valid starting square."), 400
        if not (0 <= idx <= 8):
            return jsonify(error="Pick a valid starting square."), 400
        board[idx] = "a"
        move_count = 1
        turn = "b"
        last_move = {"idx": idx, "by": "a", "note": note}
        history.append(last_move)
    elif note:
        last_move = {"idx": None, "by": "a", "note": note}

    game = Game(
        user_id=current_user.id,
        series_id=Game.new_token(),
        game_type=game_type,
        token_a=Game.new_token(),
        token_b=Game.new_token(),
        player_a_name=player_a,
        player_b_name=player_b,
        turn=turn,
        move_count=move_count,
        status="active",
        notify_turn=bool(data.get("notify_turn")),
        expires_at=Game.default_expiry(),
    )
    game.set_state({"board": board, "last_move": last_move, "history": history, "win_line": None})
    db.session.add(game)
    db.session.commit()

    return jsonify(
        id=game.id,
        url=_player_url(game.token_b),          # Opponent link for WhatsApp challenge
        my_url=_player_url(game.token_a),       # Creator's own board link
        share_text=_share_text(game, "a"),
        days_left=game.days_left,
    ), 201


@bp.get("/g/<token>")
@limiter.limit("120 per minute")
def view_game(token):
    game, role = _live_game_and_role(token)
    if not game:
        return render_template("gone.html"), 410
    payload = game_payload_for(game, role)
    return render_template(
        "game.html",
        game=game,
        role=role,
        payload=payload,
        og_url=_player_url(token),
    )


@bp.post("/g/<token>/move")
@csrf.exempt  # players use unguessable per-player tokens; rate-limited below
@limiter.limit("60 per hour; 15 per minute")
def make_move(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game is already finished. Start a rematch!"), 400
    if game.turn != role:
        return jsonify(error="Hold on — it's not your turn yet!"), 400

    data = request.get_json(silent=True) or {}
    try:
        idx = int(data.get("idx"))
    except (TypeError, ValueError):
        return jsonify(error="Pick an empty square."), 400
    if not (0 <= idx <= 8):
        return jsonify(error="Pick an empty square."), 400

    st = game.state
    board = list(st.get("board") or [""] * 9)
    if board[idx]:
        return jsonify(error="That square is already taken."), 400

    note = clean(data.get("note"), 140) or None
    board[idx] = role
    game.move_count += 1
    status, win_line = _check_ttt_outcome(board)
    game.status = status
    game.turn = "b" if role == "a" else "a"
    last_move = {"idx": idx, "by": role, "note": note}
    history = list(st.get("history") or [])
    history.append(last_move)
    game.set_state({"board": board, "last_move": last_move, "history": history, "win_line": win_line})
    game.updated_at = utcnow()
    db.session.commit()

    _notify_opponent_move(game, role, note)
    return jsonify(game_payload_for(game, role))


@bp.post("/g/<token>/rematch")
@csrf.exempt
@limiter.limit("20 per hour; 5 per minute")
def rematch(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    # Alternate who starts the rematch (or loser goes first)
    if game.status == "won_a":
        starter = "b"
    elif game.status == "won_b":
        starter = "a"
    else:
        starter = "b" if role == "a" else "a"

    next_game = Game(
        user_id=game.user_id,
        series_id=game.series_id,
        game_type=game.game_type,
        token_a=Game.new_token(),
        token_b=Game.new_token(),
        player_a_name=game.player_a_name,
        player_b_name=game.player_b_name,
        turn=starter,
        move_count=0,
        status="active",
        notify_turn=game.notify_turn,
        expires_at=Game.default_expiry(),
    )
    next_game.set_state({"board": [""] * 9, "last_move": None, "history": [], "win_line": None})
    db.session.add(next_game)
    db.session.commit()

    my_token = next_game.token_a if role == "a" else next_game.token_b
    return jsonify(
        id=next_game.id,
        myUrl=_player_url(my_token),
        shareText=_share_text(next_game, role),
    ), 201


@bp.post("/my/games/<int:game_id>/delete")
@login_required
def delete_my_game(game_id):
    game = db.session.get(Game, game_id)
    if not game or game.user_id != current_user.id:
        abort(404)
    db.session.delete(game)
    db.session.commit()
    flash("Game deleted. Both links no longer work.", "ok")
    return redirect(url_for("cards.my_cards"))
