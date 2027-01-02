"""Turn-based 1:1 games played back and forth via private WhatsApp links."""
import re

from flask import Blueprint, abort, current_app, flash, jsonify, redirect, render_template, request, url_for
from flask_login import current_user, login_required

import battleship_rules
import catalog
import chess_rules
import dots_rules
import draughts_rules
import hangman_rules
import map_rules
from datetime import timedelta
from cards import _get_guest_user, clean
from extensions import csrf, limiter
from mailer import send_email
from models import Game, RivalryStat, User, db, utcnow

bp = Blueprint("games", __name__)
_LIVE_SEEN = {}  # (game_id, role) -> unix timestamp of last /poll (in-memory, zero DB writes)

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


def _check_c4_outcome(board):
    """6 rows x 7 cols flat list (row * 7 + col)."""
    R, C = 6, 7
    for r in range(R):
        for c in range(C):
            p = board[r * C + c]
            if not p:
                continue
            for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
                line = [r * C + c]
                for k in range(1, 4):
                    nr, nc = r + dr * k, c + dc * k
                    if 0 <= nr < R and 0 <= nc < C and board[nr * C + nc] == p:
                        line.append(nr * C + nc)
                    else:
                        break
                if len(line) == 4:
                    return f"won_{p}", line
    if all(cell for cell in board):
        return "draw", None
    return "active", None


def _game_label(game_type):
    if game_type == "chess":
        return "Chess"
    if game_type == "connect4":
        return "Connect Four"
    if game_type == "draughts":
        return "Draughts"
    if game_type == "battleship":
        return "Battleships"
    if game_type == "hangman":
        return "Hangman"
    if game_type == "dots":
        return "Dots & Boxes"
    if game_type == "map":
        return "Craic-the-Map"
    return "X's & O's"


def _series_score(series_id):
    rows = Game.query.filter_by(series_id=series_id).filter(Game.status != "restarted").all()
    return {
        "a": sum(1 for g in rows if g.status == "won_a"),
        "b": sum(1 for g in rows if g.status == "won_b"),
        "draw": sum(1 for g in rows if g.status == "draw"),
        "total": len(rows),
    }


def _record_lifetime_result(game):
    """Persist a finished game's outcome into the lifetime rivalry_stats table."""
    if game.status not in ("won_a", "won_b", "draw"):
        return
    pk = game.pair_key or Game.make_pair_key(game.user_id, game.player_b_name)
    row = RivalryStat.query.filter_by(pair_key=pk, game_type=game.game_type).first()
    if not row:
        row = RivalryStat(
            user_id=game.user_id,
            pair_key=pk,
            opp_name=game.player_b_name,
            game_type=game.game_type,
            wins_a=0,
            wins_b=0,
            draws=0,
        )
        db.session.add(row)
    else:
        row.opp_name = game.player_b_name
    if game.status == "won_a":
        row.wins_a += 1
    elif game.status == "won_b":
        row.wins_b += 1
    elif game.status == "draw":
        row.draws += 1


def _rivalry_stats(game):
    """Lifetime head-to-head record between these two players (this game type + overall)."""
    pk = game.pair_key or Game.make_pair_key(game.user_id, game.player_b_name)
    rows = RivalryStat.query.filter_by(pair_key=pk).all()
    overall = {"a": 0, "b": 0, "draw": 0, "total": 0}
    by_game = {}
    for r in rows:
        gt = r.game_type
        total = r.wins_a + r.wins_b + r.draws
        rec = {
            "label": _game_label(gt),
            "a": r.wins_a,
            "b": r.wins_b,
            "draw": r.draws,
            "total": total,
        }
        by_game[gt] = rec
        overall["a"] += r.wins_a
        overall["b"] += r.wins_b
        overall["draw"] += r.draws
        overall["total"] += total
    this_game = by_game.get(game.game_type, {"label": _game_label(game.game_type), "a": 0, "b": 0, "draw": 0, "total": 0})
    return {"overall": overall, "thisGame": this_game, "byGame": list(by_game.values())}


def rivalry_leaderboard(user_id):
    """Lifetime head-to-head summary per opponent for the My Cards dashboard."""
    rows = RivalryStat.query.filter_by(user_id=user_id).order_by(RivalryStat.updated_at.desc()).all()
    by_opp = {}
    for r in rows:
        total = r.wins_a + r.wins_b + r.draws
        if total <= 0:
            continue
        entry = by_opp.setdefault(r.pair_key, {
            "pairKey": r.pair_key,
            "oppName": r.opp_name,
            "wins": 0, "losses": 0, "draws": 0, "total": 0,
            "games": {},
        })
        entry["wins"] += r.wins_a
        entry["losses"] += r.wins_b
        entry["draws"] += r.draws
        entry["total"] += total
        lbl = _game_label(r.game_type)
        entry["games"][lbl] = {"w": r.wins_a, "l": r.wins_b, "d": r.draws}
    return sorted(by_opp.values(), key=lambda x: x["total"], reverse=True)


def _player_url(token):
    from brand import request_base_url
    return f"{request_base_url()}/g/{token}"


def _fmt_clock(secs):
    s = max(0, int(round(secs or 0)))
    if s >= 3600:
        return f"{s // 3600}:{(s % 3600) // 60:02d}:{s % 60:02d}"
    return f"{s // 60:02d}:{s % 60:02d}"


def _sync_clock(game, commit=True):
    """Check if the active player's running clock has expired. Returns clock info dict or None."""
    st = game.state
    clk = st.get("clock")
    if not clk:
        return None
    rem_a = float(clk.get("rem_a", 0))
    rem_b = float(clk.get("rem_b", 0))
    started_iso = clk.get("turn_started_at")
    allowance = max(0.0, float(clk.get("last_opp_secs", 0.0)))
    elapsed = 0.0
    if game.status == "active" and started_iso:
        from datetime import datetime
        try:
            started = datetime.fromisoformat(started_iso)
            elapsed = max(0.0, (utcnow() - started).total_seconds())
        except ValueError:
            elapsed = 0.0
        charged_elapsed = max(0.0, elapsed - allowance)
        cur_rem = (rem_a if game.turn == "a" else rem_b) - charged_elapsed
        if cur_rem <= 0:
            if game.turn == "a":
                rem_a = 0.0
                game.status = "won_b"
            else:
                rem_b = 0.0
                game.status = "won_a"
            clk["rem_a"] = rem_a
            clk["rem_b"] = rem_b
            clk["turn_started_at"] = None
            clk["timeout"] = True
            st["clock"] = clk
            st["status"] = game.status
            game.set_state(st)
            _record_lifetime_result(game)
            if commit:
                db.session.commit()
            elapsed = 0.0
    charged = max(0.0, elapsed - allowance) if (game.status == "active" and started_iso) else 0.0
    allowance_rem = max(0.0, allowance - elapsed) if (game.status == "active" and started_iso) else allowance
    live_a = max(0.0, rem_a - (charged if (game.status == "active" and game.turn == "a" and started_iso) else 0.0))
    live_b = max(0.0, rem_b - (charged if (game.status == "active" and game.turn == "b" and started_iso) else 0.0))
    return {
        "limitSecs": int(clk.get("limit_secs", 0)),
        "remA": live_a,
        "remB": live_b,
        "running": bool(game.status == "active" and started_iso),
        "timeout": bool(clk.get("timeout")),
        "allowanceSecs": allowance,
        "allowanceRem": allowance_rem,
        "turnElapsed": elapsed,
        "turnCharged": charged,
    }


def _share_text(game, sender_role):
    opp_role = "b" if sender_role == "a" else "a"
    sender_name = game.player_a_name if sender_role == "a" else game.player_b_name
    opp_name = game.player_b_name if opp_role == "b" else game.player_a_name
    opp_token = game.token_b if opp_role == "b" else game.token_a
    url = _player_url(opp_token)
    # Append a lightweight version query param so WhatsApp refreshes the link
    # preview card on each move / end screen instead of showing a stale cached move.
    if game.status != "active":
        url = f"{url}?end={game.move_count}"
    elif game.move_count > 0:
        url = f"{url}?m={game.move_count}"
    st = game.state
    last_move = st.get("last_move") or {}
    last_note = last_move.get("note")
    note_txt = f' "{last_note}"' if last_note else ""
    label = _game_label(game.game_type)
    san_txt = f" ({last_move['san']})" if last_move.get("san") else ""

    if game.game_type == "map" and game.status == "active":
        sc = st.get("scores") or {"a": 0, "b": 0, "draw": 0}
        my_s = sc.get(sender_role, 0)
        op_s = sc.get(opp_role, 0)
        if game.move_count == 0:
            return f"{sender_name} challenged {opp_name} to Craic-the-Map (5 Irish rounds, nearest pin wins)! {opp_name}, play Round 1: {url}"
        lm = st.get("last_move") or {}
        rd = (lm.get("round") or 0) + 1
        if lm.get("revealed"):
            return f"{sender_name} locked in Round {rd} of Craic-the-Map! Score: {sender_name} {my_s}–{op_s} {opp_name}. {opp_name}, see the reveal & play next: {url}"
        return f"{sender_name} dropped a pin on Round {rd} of Craic-the-Map! {opp_name}, your turn to guess: {url}"
    if game.game_type == "battleship" and last_move.get("result"):
        res = last_move["result"]
        sq = last_move.get("sq") or ""
        if game.status == f"won_{sender_role}":
            return f"BOOM! {sender_name} sank {opp_name}'s last ship ({last_move.get('ship')}) at {sq} and won Battleships!{note_txt} See the result or rematch: {url}"
        if res == "sunk":
            return f"SUNK! {sender_name} sank {opp_name}'s {last_move.get('ship')} at {sq}!{note_txt} {opp_name}, return fire: {url}"
        if res == "hit":
            return f"HIT! {sender_name} hit one of {opp_name}'s ships at {sq}!{note_txt} {opp_name}, return fire: {url}"
        return f"SPLASH! {sender_name} missed at {sq}!{note_txt} {opp_name}'s turn to fire: {url}"

    if game.status == f"won_{sender_role}":
        verb = "just won by checkmate in" if game.game_type == "chess" else "just won our game of"
        clk_info = _sync_clock(game, commit=False)
        if clk_info and clk_info.get("timeout"):
            return f"Time's up! {sender_name} won Timed Chess on the clock. {opp_name}, see the final board or rematch: {url}"
        return f"{sender_name} {verb} {label}!{san_txt}{note_txt} {opp_name}, see the final board or play a rematch: {url}"
    if game.status == f"won_{opp_role}":
        return f"Good game in {label}! {opp_name} won — tap to see the final board or play a rematch: {url}"
    clk_info = _sync_clock(game, commit=False)
    clk_txt = ""
    if clk_info:
        opp_rem = _fmt_clock(clk_info["remB"] if opp_role == "b" else clk_info["remA"])
        my_rem = _fmt_clock(clk_info["remA"] if sender_role == "a" else clk_info["remB"])
        clk_txt = f" [Clock: {opp_name} {opp_rem} · {sender_name} {my_rem}]"
    if game.status == "draw":
        return f"It's a draw in {label}!{san_txt}{note_txt}{clk_txt} {opp_name}, see the final board or play a rematch: {url}"
    if game.move_count == 0:
        return f"{sender_name} challenged {opp_name} to a game of {label}!{clk_txt} {opp_name}, tap to make Move #1: {url}"
    if game.move_count == 1 and sender_role == "a":
        return f"{sender_name} challenged {opp_name} to {label} and played Move #1{san_txt}!{note_txt}{clk_txt} {opp_name}, tap to play: {url}"
    return f"{opp_name}'s turn in {label}! {sender_name} played Move #{game.move_count}{san_txt}.{note_txt}{clk_txt} {opp_name}, tap to play: {url}"


def _nudge_text(game, sender_role):
    """Friendly, low-pressure WhatsApp nudge for a game that hasn't started or stalled."""
    opp_role = "b" if sender_role == "a" else "a"
    opp_name = game.player_b_name if opp_role == "b" else game.player_a_name
    opp_token = game.token_b if opp_role == "b" else game.token_a
    url = f"{_player_url(opp_token)}?n={game.move_count}"
    label = _game_label(game.game_type)
    if game.move_count <= 1:
        return f"Hey {opp_name}! 👋 Still up for that {label} game? No rush — tap whenever you're ready: {url}"
    return f"Hey {opp_name}! 👋 Friendly nudge — it's your turn in {label} (Move #{game.move_count + 1}). Pick it up whenever suits: {url}"


def send_due_game_nudges():
    """Send at most one reminder email per stalled turn (48h idle) to the game creator only."""
    import urllib.parse
    from datetime import timedelta
    cutoff = utcnow() - timedelta(hours=48)
    stale = Game.query.filter(
        Game.status == "active",
        Game.expires_at > utcnow(),
        Game.updated_at <= cutoff,
    ).all()
    sent = 0
    for game in stale:
        if game.nudged_at_move == game.move_count:
            continue
        creator = db.session.get(User, game.user_id)
        if not creator or not creator.email:
            continue
        label = _game_label(game.game_type)
        opp_name = game.player_b_name
        if game.turn == "a":
            subj = f"Your turn in {label} with {opp_name} (waiting 48h)"
            body = (
                f"Your {label} game with {opp_name} has been waiting on you for 48 hours "
                f"(Move #{game.move_count + 1}).\n\n"
                f"Play your move whenever you're ready:\n{_player_url(game.token_a)}"
            )
        else:
            nudge_msg = _nudge_text(game, "a")
            wa_url = "https://wa.me/?text=" + urllib.parse.quote(nudge_msg)
            subj = f"{label} with {opp_name} has been quiet for 48h"
            body = (
                f"Your {label} game with {opp_name} hasn't had a move in 48 hours "
                f"(waiting on {opp_name} — Move #{game.move_count + 1}).\n\n"
                f"Send {opp_name} a friendly nudge on WhatsApp:\n{wa_url}\n\n"
                f"Or open the board:\n{_player_url(game.token_a)}"
            )
        try:
            send_email(creator.email, subj, body)
            # Preserve updated_at so setting nudged_at_move doesn't trigger onupdate=utcnow
            # and falsely reset the 48h idle timer back to "Nudge in 48h".
            saved_updated_at = game.updated_at
            game.nudged_at_move = game.move_count
            game.updated_at = saved_updated_at
            db.session.commit()
            sent += 1
        except Exception:
            db.session.rollback()
            current_app.logger.exception("game nudge email failed for game %s", game.id)
    return {"nudged": sent}


def _notify_opponent_move(game, moved_role, note):
    """Game turn comms are intentionally WhatsApp-only (push & turn emails paused)."""
    return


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
    is_chess = game.game_type == "chess"
    is_c4 = game.game_type == "connect4"
    is_dr = game.game_type == "draughts"
    is_bs = game.game_type == "battleship"
    is_hm = game.game_type == "hangman"
    is_dt = game.game_type == "dots"
    is_map = game.game_type == "map"
    if is_chess:
        my_mark, opp_mark = ("White", "Black") if role == "a" else ("Black", "White")
    elif is_c4:
        my_mark, opp_mark = ("Yellow", "Red") if role == "a" else ("Red", "Yellow")
    elif is_dr:
        my_mark, opp_mark = ("Gold", "Red") if role == "a" else ("Red", "Gold")
    elif is_bs:
        my_mark, opp_mark = "Admiral", "Admiral"
    elif is_hm:
        my_mark, opp_mark = ("Setter", "Guesser") if role == "a" else ("Guesser", "Setter")
    elif is_dt:
        my_mark, opp_mark = ("Gold", "Teal") if role == "a" else ("Teal", "Gold")
    elif is_map:
        my_mark, opp_mark = ("Pin", "Pin")
    else:
        my_mark, opp_mark = ("X", "O") if role == "a" else ("O", "X")
    my_tok = game.token_a if role == "a" else game.token_b
    base = {
        "id": game.id,
        "seriesId": game.series_id,
        "gameType": game.game_type,
        "role": role,
        "pollUrl": url_for("games.poll_game", token=my_tok),
        "myName": game.player_a_name if role == "a" else game.player_b_name,
        "oppName": game.player_b_name if role == "a" else game.player_a_name,
        "myMark": my_mark,
        "oppMark": opp_mark,
        "turn": game.turn,
        "isMyTurn": game.status == "active" and game.turn == role,
        "status": game.status,
        "endReason": st.get("end_reason"),
        "restartRequestedBy": st.get("restart_requested_by"),
        "moveCount": game.move_count,
        "board": [] if is_bs else (st.get("board") or ([""] * (64 if (is_chess or is_dr) else (42 if is_c4 else 9)))),
        "lastMove": st.get("last_move"),
        "winLine": st.get("win_line"),
        "series": _series_score(game.series_id),
        "rivalry": _rivalry_stats(game) if game.status != "active" else None,
        "daysLeft": game.days_left,
        "myUrl": _player_url(my_tok),
        "oppUrl": _player_url(opp_token) if can_handoff else None,
        "shareText": _share_text(game, role) if can_handoff else None,
        "idleHours": round(max(0.0, (utcnow() - (game.updated_at or utcnow())).total_seconds()) / 3600.0, 1),
        "nudgeText": _nudge_text(game, role) if (game.status == "active" and game.turn != role) else None,
        "moveUrl": url_for("games.make_move", token=my_tok),
        "rematchUrl": url_for("games.rematch", token=my_tok),
        "restartRequestUrl": url_for("games.request_restart", token=my_tok),
        "restartRespondUrl": url_for("games.respond_restart", token=my_tok),
        "resignUrl": url_for("games.resign_game", token=my_tok),
    }
    try:
        from push import has_push_subscription, push_enabled
        p_on = push_enabled()
        base["pushEnabled"] = p_on
        base["vapidPublicKey"] = current_app.config.get("VAPID_PUBLIC_KEY", "") if p_on else ""
        base["myPushSubscribed"] = has_push_subscription(game.id, role) if p_on else False
        base["oppHasPush"] = has_push_subscription(game.id, opp_role) if p_on else False
        base["pushSubscribeUrl"] = url_for("push.subscribe", token=my_tok)
        base["pushUnsubscribeUrl"] = url_for("push.unsubscribe", token=my_tok)
    except Exception:
        base["pushEnabled"] = False
    if is_chess:
        clk_info = _sync_clock(game, commit=True)
        # Lock board for BOTH links while the active player's clock hasn't started yet
        # so nobody can peek at the position using the opponent's previous WhatsApp link.
        clock_locked = bool(clk_info and game.status == "active" and not clk_info.get("running"))
        if clock_locked:
            base["board"] = [""] * 64
            base["lastMove"] = None
            base["legalMoves"] = {}
            base["inCheck"] = False
            base["captured"] = {"a": [], "b": []}
            base["history"] = []
        else:
            base["legalMoves"] = chess_rules.legal_moves_map(st, role) if (game.status == "active" and game.turn == role) else {}
            base["inCheck"] = bool(st.get("in_check"))
            base["captured"] = st.get("captured") or {"a": [], "b": []}
            base["history"] = st.get("history") or []
        base["clock"] = clk_info
        tok = game.token_a if role == "a" else game.token_b
        base["startClockUrl"] = url_for("games.start_clock", token=tok)
        base["timeoutUrl"] = url_for("games.clock_timeout", token=tok)
    elif is_dr:
        if game.status == "active" and game.turn == role:
            lm, must_jump = draughts_rules.legal_moves_info(st, role)
        else:
            lm, must_jump = {}, False
        base["legalMoves"] = lm
        base["mustJump"] = must_jump
        base["chainFrom"] = st.get("chain_from")
        base["captured"] = st.get("captured") or {"a": 0, "b": 0}
    elif is_bs:
        base.update(battleship_rules.public_view(st, role))
    elif is_hm:
        base.update(hangman_rules.public_view(st, role))
    elif is_dt:
        base.update(dots_rules.public_view(st))
    elif is_map:
        mp = map_rules.public_state(st, role)
        base.update(mp)
        base["isMyTurn"] = game.status == "active" and mp["canPlay"]
        base["oppUrl"] = _player_url(opp_token)
        base["shareText"] = _share_text(game, role)
    return base


@bp.post("/api/games")
@login_required
@limiter.limit("30 per hour")
def create_game():
    cfg = current_app.config
    data = request.get_json(silent=True) or {}
    game_type = str(data.get("game_type") or "tictactoe").strip()
    if game_type not in ("tictactoe", "chess", "connect4", "draughts", "battleship", "hangman", "dots", "map"):
        return jsonify(error="Pick a valid game."), 400
    player_a = clean(data.get("from"), cfg["MAX_NAME_CHARS"])
    player_b = clean(data.get("to"), cfg["MAX_NAME_CHARS"])
    if not player_a:
        return jsonify(error="Add your name so your opponent knows who challenged them."), 400
    if not player_b:
        return jsonify(error="Add your opponent's name."), 400

    note = clean(data.get("note"), 140) or None

    if game_type == "hangman":
        quick_start = bool(data.get("quick_start"))
        secret = clean(data.get("secret_word"), 28)
        hint = clean(data.get("secret_hint"), 60)
        if not quick_start and secret:
            valid, err = hangman_rules.validate_secret(secret)
            if err:
                return jsonify(error=err), 400
            secret = valid
        else:
            secret = None
            quick_start = True
        state = hangman_rules.initial_state(secret=secret, hint=hint, quick_start=quick_start)
        if note:
            state["last_move"] = {"by": "a", "note": note}
        move_count = 0
        turn = "b"
    elif game_type == "dots":
        quick_start = bool(data.get("quick_start"))
        state = dots_rules.initial_state(quick_start=quick_start)
        if note:
            state["last_move"] = {"by": "a", "note": note}
        move_count = 0
        turn = "b"
    elif game_type == "map":
        state = map_rules.initial_state()
        if note:
            state["last_move"] = {"by": "a", "note": note}
        move_count = 0
        turn = "a"
    elif game_type == "chess":
        quick_start = bool(data.get("quick_start"))
        state = chess_rules.initial_state()
        if quick_start:
            def _sq(name):
                return (8 - int(name[1])) * 8 + "abcdefgh".index(name[0])
            for role, frm, to in (
                ("a", "e2", "e4"), ("b", "e7", "e5"),
                ("a", "g1", "f3"), ("b", "b8", "c6"),
                ("a", "f1", "c4"), ("b", "f8", "c5"),
            ):
                state, _ = chess_rules.apply_move(state, role, _sq(frm), _sq(to))
            move_count = 6
            if note and state.get("last_move"):
                state["last_move"]["note"] = note
        else:
            move_count = 0
            if note:
                state["last_move"] = {"from": None, "to": None, "san": None, "by": "a", "note": note}
        raw_mins = data.get("clock_minutes")
        if raw_mins not in (None, "", 0, "0"):
            try:
                mins = int(raw_mins)
            except (TypeError, ValueError):
                mins = 0
            if mins in (3, 5, 10, 15, 30, 60, 120):
                secs = mins * 60
                state["clock"] = {"limit_secs": secs, "rem_a": secs, "rem_b": secs, "turn_started_at": None, "timeout": False}
        turn = "a"
    elif game_type == "connect4":
        quick_start = bool(data.get("quick_start"))
        board = [""] * 42
        history = []
        move_count = 0
        last_move = {"col": None, "idx": None, "by": "a", "note": note} if note else None
        if quick_start:
            # Balanced 6-disc opening (3 Yellow, 3 Red) with immediate tactical play
            for role, col in (("a", 3), ("b", 3), ("a", 2), ("b", 4), ("a", 4), ("b", 2)):
                for r in range(5, -1, -1):
                    if not board[r * 7 + col]:
                        idx = r * 7 + col
                        board[idx] = role
                        last_move = {"col": col, "idx": idx, "by": role, "note": None}
                        history.append(last_move)
                        move_count += 1
                        break
            if note and last_move:
                last_move["note"] = note
        state = {"board": board, "last_move": last_move, "history": history, "win_line": None}
        turn = "a"
    elif game_type == "battleship":
        state = battleship_rules.initial_state()
        if note:
            state["last_move"] = {"idx": None, "sq": None, "by": "a", "result": None, "ship": None, "note": note}
        move_count = 0
        turn = "a"
    elif game_type == "draughts":
        quick_start = bool(data.get("quick_start"))
        state = draughts_rules.quick_start_state() if quick_start else draughts_rules.initial_state()
        move_count = len(state.get("history") or [])
        if note:
            lm = dict(state.get("last_move") or {"from": None, "to": None, "by": "a", "cap": False})
            lm["note"] = note
            state["last_move"] = lm
        turn = "a"
    else:
        board = [""] * 9
        move_count = 0
        turn = "a"
        last_move = None
        history = []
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
        state = {"board": board, "last_move": last_move, "history": history, "win_line": None}

    game = Game(
        user_id=current_user.id,
        series_id=Game.new_token(),
        pair_key=Game.make_pair_key(current_user.id, player_b),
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
    game.set_state(state)
    db.session.add(game)
    db.session.commit()

    return jsonify(
        id=game.id,
        game_type=game_type,
        url=_player_url(game.token_b),
        my_url=_player_url(game.token_a),
        share_text=_share_text(game, "a"),
        days_left=game.days_left,
    ), 201


@bp.post("/g/<token>/spawn")
@csrf.exempt  # players have no session; rate-limited below
@limiter.limit("12 per hour; 4 per minute")
def spawn_game(token):
    """Spawn a brand-new 1:1 game from any live game page (no login required)."""
    orig, _ = _live_game_and_role(token)
    if not orig:
        abort(404)

    cfg = current_app.config
    data = request.get_json(silent=True) or {}
    game_type = str(data.get("game_type") or orig.game_type or "chess").strip()
    if game_type not in ("tictactoe", "chess", "connect4", "draughts", "battleship", "hangman", "dots", "map"):
        return jsonify(error="Pick a valid game."), 400
    player_a = clean(data.get("from"), cfg["MAX_NAME_CHARS"])
    player_b = clean(data.get("to"), cfg["MAX_NAME_CHARS"])
    if not player_a:
        return jsonify(error="Add your name so your opponent knows who challenged them."), 400
    if not player_b:
        return jsonify(error="Add your friend's name."), 400

    if game_type == "hangman":
        state = hangman_rules.initial_state(secret=None, hint="", quick_start=True)
        move_count = 0
        turn = "b"
    elif game_type == "dots":
        state = dots_rules.initial_state(quick_start=True)
        move_count = 0
        turn = "b"
    elif game_type == "map":
        state = map_rules.initial_state()
        move_count = 0
        turn = "a"
    elif game_type == "chess":
        state = chess_rules.initial_state()
        raw_mins = data.get("clock_minutes")
        if raw_mins not in (None, "", 0, "0"):
            try:
                mins = int(raw_mins)
            except (TypeError, ValueError):
                mins = 0
            if mins in (3, 5, 10, 15, 30, 60, 120):
                secs = mins * 60
                state["clock"] = {"limit_secs": secs, "rem_a": secs, "rem_b": secs, "turn_started_at": None, "timeout": False}
        move_count = 0
        turn = "a"
    elif game_type == "connect4":
        state = {"board": [""] * 42, "last_move": None, "history": [], "win_line": None}
        move_count = 0
        turn = "a"
    elif game_type == "battleship":
        state = battleship_rules.initial_state()
        move_count = 0
        turn = "a"
    elif game_type == "draughts":
        state = draughts_rules.initial_state()
        move_count = 0
        turn = "a"
    else:
        state = {"board": [""] * 9, "last_move": None, "history": [], "win_line": None}
        move_count = 0
        turn = "a"

    owner = current_user if current_user.is_authenticated else _get_guest_user()
    is_signed_in = current_user.is_authenticated
    new_game = Game(
        user_id=owner.id,
        series_id=Game.new_token(),
        pair_key=Game.make_pair_key(owner.id, player_b),
        game_type=game_type,
        token_a=Game.new_token(),
        token_b=Game.new_token(),
        player_a_name=player_a,
        player_b_name=player_b,
        turn=turn,
        move_count=move_count,
        status="active",
        notify_turn=False,
        expires_at=Game.default_expiry() if is_signed_in else (utcnow() + timedelta(days=14)),
    )
    new_game.set_state(state)
    db.session.add(new_game)
    db.session.commit()

    return jsonify(
        id=new_game.id,
        game_type=game_type,
        turn=turn,
        my_url=_player_url(new_game.token_a),
        opp_url=_player_url(new_game.token_b),
        share_text=_share_text(new_game, "a"),
    ), 201


@bp.get("/g/<token>")
@limiter.limit("120 per minute")
def view_game(token):
    game, role = _live_game_and_role(token)
    if not game:
        return render_template("gone.html"), 410
    payload = game_payload_for(game, role)
    tpl_name = {
        "chess": "chess.html",
        "connect4": "connect4.html",
        "draughts": "draughts.html",
        "battleship": "battleship.html",
        "hangman": "hangman.html",
        "dots": "dots.html",
        "map": "map.html",
    }.get(game.game_type, "game.html")
    og_url = _player_url(token)
    end_q = request.args.get("end", "")
    move_q = request.args.get("m", "")
    nudge_q = request.args.get("n", "")
    if re.fullmatch(r"\d{1,5}", end_q):
        og_url = f"{og_url}?end={end_q}"
    elif re.fullmatch(r"\d{1,5}", move_q):
        og_url = f"{og_url}?m={move_q}"
    elif re.fullmatch(r"\d{1,5}", nudge_q):
        og_url = f"{og_url}?n={nudge_q}"
    return render_template(
        tpl_name,
        game=game,
        role=role,
        payload=payload,
        og_url=og_url,
    )


@bp.get("/g/<token>/poll")
@limiter.limit("120 per minute")
def poll_game(token):
    """Ultra-lightweight poll for live couch-play sessions (zero DB writes for presence)."""
    import time
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="expired"), 404
    now = time.time()
    _LIVE_SEEN[(game.id, role)] = now
    opp_role = "b" if role == "a" else "a"
    opp_online = (now - _LIVE_SEEN.get((game.id, opp_role), 0.0)) < 15.0
    mc_arg = request.args.get("mc")
    st_arg = request.args.get("st")
    tr_arg = request.args.get("tr")
    changed = False
    try:
        if mc_arg is not None and int(mc_arg) != game.move_count:
            changed = True
    except ValueError:
        pass
    if st_arg is not None and st_arg != game.status:
        changed = True
    if tr_arg is not None and tr_arg != game.turn:
        changed = True
    if changed:
        return jsonify(changed=True, oppOnline=opp_online, state=game_payload_for(game, role))
    return jsonify(changed=False, oppOnline=opp_online)


@bp.post("/g/<token>/move")
@csrf.exempt  # players use unguessable per-player tokens; rate-limited below
@limiter.limit("60 per hour; 15 per minute")
def make_move(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game is already finished. Start a rematch!"), 400
    if game.game_type != "map" and game.turn != role:
        return jsonify(error="Hold on — it's not your turn yet!"), 400

    data = request.get_json(silent=True) or {}
    note = clean(data.get("note"), 140) or None

    if game.game_type == "chess":
        clk_info = _sync_clock(game, commit=True)
        if game.status != "active":
            return jsonify(game_payload_for(game, role))
        try:
            frm = int(data.get("from"))
            to = int(data.get("to"))
        except (TypeError, ValueError):
            return jsonify(error="Select a piece and destination square."), 400
        promo = data.get("promotion")
        prev_clk = game.state.get("clock")
        next_state, err = chess_rules.apply_move(game.state, role, frm, to, promo=promo, note=note)
        if err:
            return jsonify(error=err), 400
        if prev_clk and clk_info:
            next_state["clock"] = {
                "limit_secs": int(prev_clk.get("limit_secs", 0)),
                "rem_a": clk_info["remA"],
                "rem_b": clk_info["remB"],
                "turn_started_at": None,
                "timeout": False,
                "last_opp_secs": float(clk_info.get("turnCharged", 0.0)),
            }
        game.move_count += 1
        game.status = next_state["status"]
        game.turn = "b" if role == "a" else "a"
        game.set_state(next_state)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "hangman":
        letter = str(data.get("letter") or "").strip().upper()
        next_state, err = hangman_rules.apply_guess(game.state, role, letter, note=note)
        if err:
            return jsonify(error=err), 400
        game.move_count += 1
        game.status = next_state["status"]
        # Guesser keeps guessing until game ends (or setter watches live)
        game.turn = role if game.status == "active" else ("b" if role == "a" else "a")
        game.set_state(next_state)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        if game.status != "active":
            _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "map":
        try:
            round_idx = int(data.get("round"))
        except (TypeError, ValueError):
            return jsonify(error="Invalid round."), 400
        st = game.state
        status, err = map_rules.submit_guess(st, role, round_idx, data.get("lat"), data.get("lon"), note=note)
        if err:
            return jsonify(error=err), 400
        game.move_count += 1
        game.status = status
        game.turn = map_rules.next_turn(st, last_actor=role)
        game.set_state(st)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "dots":
        next_state, next_turn, err = dots_rules.apply_move(game.state, role, data.get("edge"), note=note)
        if err:
            return jsonify(error=err), 400
        game.move_count += 1
        game.status = next_state["status"]
        game.turn = next_turn
        game.set_state(next_state)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        if next_turn != role or game.status != "active":
            _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "battleship":
        try:
            idx = int(data.get("idx"))
        except (TypeError, ValueError):
            return jsonify(error="Pick a square on the radar."), 400
        next_state, err = battleship_rules.fire(game.state, role, idx, note=note)
        if err:
            return jsonify(error=err), 400
        game.move_count += 1
        game.status = next_state["status"]
        game.turn = "b" if role == "a" else "a"
        game.set_state(next_state)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "draughts":
        try:
            frm = int(data.get("from"))
            to = int(data.get("to"))
        except (TypeError, ValueError):
            return jsonify(error="Select a piece and destination square."), 400
        next_state, next_turn, err = draughts_rules.apply_move(game.state, role, frm, to, note=note)
        if err:
            return jsonify(error=err), 400
        game.move_count += 1
        game.status = next_state["status"]
        game.turn = next_turn
        game.set_state(next_state)
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        if next_turn != role or game.status != "active":
            _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

    if game.game_type == "connect4":
        try:
            col = int(data.get("col"))
        except (TypeError, ValueError):
            return jsonify(error="Pick a column."), 400
        if not (0 <= col <= 6):
            return jsonify(error="Pick a column."), 400
        st = game.state
        board = list(st.get("board") or [""] * 42)
        target = None
        for r in range(5, -1, -1):
            if not board[r * 7 + col]:
                target = r * 7 + col
                break
        if target is None:
            return jsonify(error="That column is full — pick another one."), 400
        board[target] = role
        game.move_count += 1
        status, win_line = _check_c4_outcome(board)
        game.status = status
        game.turn = "b" if role == "a" else "a"
        last_move = {"col": col, "idx": target, "by": role, "note": note}
        history = list(st.get("history") or [])
        history.append(last_move)
        game.set_state({"board": board, "last_move": last_move, "history": history, "win_line": win_line})
        game.updated_at = utcnow()
        _record_lifetime_result(game)
        db.session.commit()
        _notify_opponent_move(game, role, note)
        return jsonify(game_payload_for(game, role))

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
    _record_lifetime_result(game)
    db.session.commit()

    _notify_opponent_move(game, role, note)
    return jsonify(game_payload_for(game, role))


@bp.post("/g/<token>/start-clock")
@csrf.exempt
@limiter.limit("60 per hour; 20 per minute")
def start_clock(token):
    game, role = _live_game_and_role(token)
    if not game or game.game_type != "chess":
        return jsonify(error="Game not found."), 404
    _sync_clock(game, commit=True)
    if game.status != "active" or game.turn != role:
        return jsonify(game_payload_for(game, role))
    st = game.state
    clk = st.get("clock")
    if clk and not clk.get("turn_started_at"):
        clk["turn_started_at"] = utcnow().isoformat()
        st["clock"] = clk
        game.set_state(st)
        db.session.commit()
    return jsonify(game_payload_for(game, role))


@bp.post("/g/<token>/timeout")
@csrf.exempt
@limiter.limit("60 per hour; 20 per minute")
def clock_timeout(token):
    game, role = _live_game_and_role(token)
    if not game or game.game_type != "chess":
        return jsonify(error="Game not found."), 404
    _sync_clock(game, commit=True)
    return jsonify(game_payload_for(game, role))


@bp.post("/my/games/<int:game_id>/pause-clock")
@login_required
def pause_clock_owner(game_id):
    """Creator escape hatch: pause an accidentally started timed-chess clock without deducting time."""
    game = db.session.get(Game, game_id)
    if not game or game.user_id != current_user.id or game.game_type != "chess":
        abort(404)
    st = game.state
    clk = st.get("clock")
    if not clk:
        flash("That game isn't using a chess clock.", "error")
        return redirect(url_for("cards.my_cards"))
    clk["turn_started_at"] = None
    clk["timeout"] = False
    st["clock"] = clk
    saved_updated = game.updated_at
    game.set_state(st)
    game.updated_at = saved_updated
    db.session.commit()
    whose = game.player_a_name if game.turn == "a" else game.player_b_name
    flash(f"Clock paused for {whose}'s turn — no time was deducted.", "ok")
    return redirect(url_for("cards.my_cards"))


def _spawn_rematch(game, starter):
    next_game = Game(
        user_id=game.user_id,
        series_id=game.series_id,
        pair_key=game.pair_key or Game.make_pair_key(game.user_id, game.player_b_name),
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
    if game.game_type == "chess":
        ns = chess_rules.initial_state()
        old_clk = game.state.get("clock")
        if old_clk and old_clk.get("limit_secs"):
            secs = int(old_clk["limit_secs"])
            ns["clock"] = {"limit_secs": secs, "rem_a": secs, "rem_b": secs, "turn_started_at": None, "timeout": False}
        next_game.set_state(ns)
    elif game.game_type == "draughts":
        next_game.set_state(draughts_rules.initial_state())
    elif game.game_type == "battleship":
        next_game.set_state(battleship_rules.initial_state())
    elif game.game_type == "hangman":
        next_game.set_state(hangman_rules.initial_state(quick_start=True))
    elif game.game_type == "dots":
        next_game.set_state(dots_rules.initial_state(quick_start=bool(game.state.get("quick_start"))))
    elif game.game_type == "map":
        next_game.set_state(map_rules.initial_state())
    elif game.game_type == "connect4":
        next_game.set_state({"board": [""] * 42, "last_move": None, "history": [], "win_line": None})
    else:
        next_game.set_state({"board": [""] * 9, "last_move": None, "history": [], "win_line": None})
    db.session.add(next_game)
    db.session.commit()
    return next_game


@bp.post("/g/<token>/restart-request")
@csrf.exempt
@limiter.limit("30 per hour; 10 per minute")
def request_restart(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game has already finished."), 400
    st = game.state
    st["restart_requested_by"] = role
    game.set_state(st)
    db.session.commit()
    return jsonify(game_payload_for(game, role))


@bp.post("/g/<token>/restart-respond")
@csrf.exempt
@limiter.limit("30 per hour; 10 per minute")
def respond_restart(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game has already finished."), 400
    st = game.state
    req_by = st.get("restart_requested_by")
    if not req_by:
        return jsonify(error="No restart request is pending."), 400
    data = request.get_json(silent=True) or {}
    accept = bool(data.get("accept"))
    if accept and req_by != role:
        game.status = "restarted"
        st.pop("restart_requested_by", None)
        st["end_reason"] = "restarted"
        game.set_state(st)
        db.session.commit()
        next_game = _spawn_rematch(game, starter=role)
        my_tok = next_game.token_a if role == "a" else next_game.token_b
        opp_tok = next_game.token_b if role == "a" else next_game.token_a
        return jsonify(
            accepted=True,
            id=next_game.id,
            myUrl=_player_url(my_tok),
            oppUrl=_player_url(opp_tok),
            shareText=_share_text(next_game, role),
        ), 201
    st.pop("restart_requested_by", None)
    game.set_state(st)
    db.session.commit()
    return jsonify(game_payload_for(game, role))


@bp.post("/g/<token>/resign")
@csrf.exempt
@limiter.limit("20 per hour; 5 per minute")
def resign_game(token):
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game has already finished."), 400
    st = game.state
    st.pop("restart_requested_by", None)
    st["end_reason"] = "resign"
    clk = st.get("clock")
    if isinstance(clk, dict):
        clk["turn_started_at"] = None
    game.status = "won_b" if role == "a" else "won_a"
    game.set_state(st)
    _record_lifetime_result(game)
    db.session.commit()
    return jsonify(game_payload_for(game, role))


_PREF_COOKIE = "ylt_wa_pref"


def _find_player_pref():
    from models import PlayerReminderPref
    tok = request.cookies.get(_PREF_COOKIE)
    if tok and re.fullmatch(r"[A-Za-z0-9_-]{16,32}", tok):
        pref = PlayerReminderPref.query.filter_by(token=tok).first()
        if pref:
            return pref
    if current_user.is_authenticated:
        return PlayerReminderPref.query.filter_by(user_id=current_user.id).first()
    return None


def _attach_pref_to_game(game, role, phone_enc):
    from models import GameReminder
    rem = GameReminder.query.filter_by(game_id=game.id, role=role).first()
    if rem:
        rem.phone_enc = phone_enc
    else:
        db.session.add(GameReminder(game_id=game.id, role=role, phone_enc=phone_enc))


def _delete_reminders_for_phone(e164):
    """Remove every GameReminder & PlayerReminderPref matching this decrypted phone number."""
    from models import GameReminder, PlayerReminderPref
    from reminders import decrypt_phone
    removed = 0
    for rem in GameReminder.query.all():
        if decrypt_phone(rem.phone_enc) == e164:
            db.session.delete(rem)
            removed += 1
    for pref in PlayerReminderPref.query.all():
        if decrypt_phone(pref.phone_enc) == e164:
            db.session.delete(pref)
    return removed


@bp.get("/g/<token>/whatsapp-reminder")
@limiter.limit("120 per minute")
def get_game_whatsapp_reminder(token):
    from models import GameReminder
    from reminders import game_whatsapp_enabled
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="Game not found."), 404
    enabled = game_whatsapp_enabled()
    pref = _find_player_pref()
    active = False
    if game.status == "active":
        rem = GameReminder.query.filter_by(game_id=game.id, role=role).first()
        if rem:
            active = True
        elif pref and enabled:
            _attach_pref_to_game(game, role, pref.phone_enc)
            db.session.commit()
            active = True
    from brand import request_base_url
    stop_url = f"{request_base_url()}/reminders/stop/{pref.token}" if pref else None
    return jsonify(enabled=enabled, active=active, gameActive=(game.status == "active"), stopUrl=stop_url)


@bp.post("/g/<token>/whatsapp-reminder")
@csrf.exempt  # players may have no session; rate-limited below
@limiter.limit("15 per hour; 5 per minute")
def set_game_whatsapp_reminder(token):
    from models import PlayerReminderPref
    from reminders import encrypt_phone, game_whatsapp_enabled, normalise_phone
    if not game_whatsapp_enabled():
        return jsonify(error="Automated WhatsApp reminders are not enabled yet."), 503
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    if game.status != "active":
        return jsonify(error="This game has already finished."), 400
    data = request.get_json(silent=True) or {}
    e164 = normalise_phone(data.get("phone"))
    if not e164:
        return jsonify(error="Enter a valid mobile number (e.g. 087 123 4567 or +353…)."), 400

    phone_enc = encrypt_phone(e164)
    pref = _find_player_pref()
    if pref:
        pref.phone_enc = phone_enc
        if current_user.is_authenticated and not pref.user_id:
            pref.user_id = current_user.id
    else:
        pref = PlayerReminderPref(
            token=PlayerReminderPref.new_token(),
            user_id=current_user.id if current_user.is_authenticated else None,
            phone_enc=phone_enc,
        )
        db.session.add(pref)

    # Apply to this game + all other active games owned by the signed-in player
    _attach_pref_to_game(game, role, phone_enc)
    if current_user.is_authenticated:
        other_games = Game.query.filter(
            Game.user_id == current_user.id,
            Game.status == "active",
            Game.expires_at > utcnow(),
        ).all()
        for og in other_games:
            _attach_pref_to_game(og, "a", phone_enc)

    db.session.commit()
    from brand import request_base_url
    stop_url = f"{request_base_url()}/reminders/stop/{pref.token}"
    resp = jsonify(ok=True, active=True, stopUrl=stop_url)
    resp.set_cookie(
        _PREF_COOKIE,
        pref.token,
        max_age=365 * 24 * 3600,
        httponly=True,
        samesite="Lax",
        secure=current_app.config.get("SESSION_COOKIE_SECURE", True),
    )
    return resp


@bp.delete("/g/<token>/whatsapp-reminder")
@csrf.exempt
@limiter.limit("30 per hour; 10 per minute")
def delete_game_whatsapp_reminder(token):
    from models import GameReminder
    from reminders import decrypt_phone
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="Game not found."), 404
    pref = _find_player_pref()
    if pref:
        e164 = decrypt_phone(pref.phone_enc)
        if e164:
            _delete_reminders_for_phone(e164)
        else:
            db.session.delete(pref)
    GameReminder.query.filter_by(game_id=game.id, role=role).delete()
    db.session.commit()
    resp = jsonify(ok=True, active=False)
    resp.delete_cookie(_PREF_COOKIE)
    return resp


@bp.route("/reminders/stop/<pref_token>", methods=["GET", "POST"])
@csrf.exempt
@limiter.limit("30 per minute")
def stop_all_reminders(pref_token):
    """One-tap unsubscribe link that deletes the player's phone number from all games."""
    from flask import Response
    from models import PlayerReminderPref
    from reminders import decrypt_phone
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", pref_token or ""):
        abort(404)
    pref = PlayerReminderPref.query.filter_by(token=pref_token).first()
    if pref:
        e164 = decrypt_phone(pref.phone_enc)
        if e164:
            _delete_reminders_for_phone(e164)
        else:
            db.session.delete(pref)
        db.session.commit()
    html = (
        "<!doctype html><meta name='viewport' content='width=device-width,initial-scale=1'>"
        "<title>Reminders stopped · Yule Love This</title>"
        "<body style='background:#150f29;color:#fff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:1rem;text-align:center'>"
        "<div style='max-width:420px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:16px;padding:1.8rem'>"
        "<h1 style='margin:.2rem 0 .6rem;font-size:1.4rem'>🔕 WhatsApp reminders stopped</h1>"
        "<p style='color:#cfcbe8;margin:0 0 1.2rem'>Your mobile number has been deleted from all active games on Yule Love This.</p>"
        "<a href='/' style='display:inline-block;background:#f5c946;color:#1b1206;font-weight:700;padding:.65rem 1.2rem;border-radius:99px;text-decoration:none'>Back to Yule Love This</a>"
        "</div></body>"
    )
    resp = Response(html, mimetype="text/html")
    resp.delete_cookie(_PREF_COOKIE)
    return resp


@bp.post("/webhooks/twilio/whatsapp")
@csrf.exempt
@limiter.limit("60 per minute")
def twilio_whatsapp_webhook():
    """Handle incoming STOP / UNSUBSCRIBE replies from WhatsApp automatically."""
    from flask import Response
    from reminders import normalise_phone
    body = (request.form.get("Body") or "").strip().upper()
    frm_raw = (request.form.get("From") or "").replace("whatsapp:", "").strip()
    if body in ("STOP", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"):
        e164 = normalise_phone(frm_raw)
        if e164:
            _delete_reminders_for_phone(e164)
            db.session.commit()
        twiml = "<?xml version='1.0' encoding='UTF-8'?><Response><Message>Done — WhatsApp game reminders are stopped and your number has been deleted.</Message></Response>"
        return Response(twiml, mimetype="application/xml")
    return Response("<?xml version='1.0' encoding='UTF-8'?><Response></Response>", mimetype="application/xml")


@bp.get("/g/<token>/replay")
@limiter.limit("120 per minute")
def game_replay(token):
    """Return board frames [0..N] so players can scrub through every move played so far."""
    game, role = _live_game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    st = game.state
    gt = game.game_type
    if gt == "chess":
        clk_info = _sync_clock(game, commit=False)
        if clk_info and game.status == "active" and not clk_info.get("running"):
            return jsonify(error="Start your clock to view the board and replay."), 403
        frames = chess_rules.replay_frames(st.get("history") or [])
    elif gt == "draughts":
        frames = draughts_rules.replay_frames(st.get("history") or [])
    elif gt == "connect4":
        board = [""] * 42
        frames = [{"board": list(board), "idx": None, "label": "Start", "by": None}]
        for i, mv in enumerate(st.get("history") or []):
            idx = mv.get("idx")
            by = mv.get("by")
            col = mv.get("col")
            if isinstance(idx, int) and 0 <= idx < 42 and by in ("a", "b"):
                board[idx] = by
                frames.append({
                    "board": list(board),
                    "idx": idx,
                    "label": f"Col {(col + 1) if isinstance(col, int) else '?'}",
                    "by": by,
                })
    elif gt == "tictactoe":
        board = [""] * 9
        frames = [{"board": list(board), "idx": None, "label": "Start", "by": None}]
        for i, mv in enumerate(st.get("history") or []):
            idx = mv.get("idx")
            by = mv.get("by")
            if isinstance(idx, int) and 0 <= idx < 9 and by in ("a", "b"):
                board[idx] = by
                frames.append({
                    "board": list(board),
                    "idx": idx,
                    "label": f"Sq {idx + 1}",
                    "by": by,
                })
    else:
        return jsonify(error="Replay is not available for this game yet."), 400

    return jsonify(
        gameType=gt,
        role=role,
        playerA=game.player_a_name,
        playerB=game.player_b_name,
        frames=frames,
    )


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

    next_game = _spawn_rematch(game, starter=starter)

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
