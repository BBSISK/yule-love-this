"""Self-contained pure-Python chess rules engine (no external dependencies).

Board is a 64-element list indexed 0..63 from rank 8 (a8=0, h8=7) down to rank 1 (a1=56, h1=63).
White pieces (role 'a'): 'P','N','B','R','Q','K'.
Black pieces (role 'b'): 'p','n','b','r','q','k'.
Empty square: ''.
"""

FILES = "abcdefgh"
RANKS = "87654321"

START_BOARD = [
    "r", "n", "b", "q", "k", "b", "n", "r",
    "p", "p", "p", "p", "p", "p", "p", "p",
    "", "", "", "", "", "", "", "",
    "", "", "", "", "", "", "", "",
    "", "", "", "", "", "", "", "",
    "", "", "", "", "", "", "", "",
    "P", "P", "P", "P", "P", "P", "P", "P",
    "R", "N", "B", "Q", "K", "B", "N", "R",
]


def initial_state():
    return {
        "board": list(START_BOARD),
        "castling": {"wk": True, "wq": True, "bk": True, "bq": True},
        "ep": None,              # en passant target square index or None
        "last_move": None,       # {"from": i, "to": j, "san": "...", "by": "a", "note": "..."}
        "history": [],           # list of SAN strings
        "captured": {"a": [], "b": []},  # pieces captured by role 'a' (White) and 'b' (Black)
        "in_check": False,
        "status": "active",      # active | won_a | won_b | draw
    }


def sq_name(idx):
    return FILES[idx % 8] + RANKS[idx // 8]


def _color(piece):
    if not piece:
        return None
    return "a" if piece.isupper() else "b"


def _rc(idx):
    return idx // 8, idx % 8


def _idx(r, c):
    return r * 8 + c


def _in_bounds(r, c):
    return 0 <= r < 8 and 0 <= c < 8


def _is_attacked(board, target, by_role):
    tr, tc = _rc(target)

    # Pawns
    pr = tr + 1 if by_role == "a" else tr - 1
    pawn = "P" if by_role == "a" else "p"
    if 0 <= pr < 8:
        for dc in (-1, 1):
            pc = tc + dc
            if 0 <= pc < 8 and board[_idx(pr, pc)] == pawn:
                return True

    # Knights
    knight = "N" if by_role == "a" else "n"
    for dr, dc in ((-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)):
        r, c = tr + dr, tc + dc
        if _in_bounds(r, c) and board[_idx(r, c)] == knight:
            return True

    # King
    king = "K" if by_role == "a" else "k"
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            if dr == 0 and dc == 0:
                continue
            r, c = tr + dr, tc + dc
            if _in_bounds(r, c) and board[_idx(r, c)] == king:
                return True

    # Diagonal sliders (B, Q)
    bishops = ("B", "Q") if by_role == "a" else ("b", "q")
    for dr, dc in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        r, c = tr + dr, tc + dc
        while _in_bounds(r, c):
            p = board[_idx(r, c)]
            if p:
                if p in bishops:
                    return True
                break
            r += dr
            c += dc

    # Orthogonal sliders (R, Q)
    rooks = ("R", "Q") if by_role == "a" else ("r", "q")
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        r, c = tr + dr, tc + dc
        while _in_bounds(r, c):
            p = board[_idx(r, c)]
            if p:
                if p in rooks:
                    return True
                break
            r += dr
            c += dc

    return False


def find_king(board, role):
    k = "K" if role == "a" else "k"
    for i, p in enumerate(board):
        if p == k:
            return i
    return None


def in_check(board, role):
    k = find_king(board, role)
    if k is None:
        return False
    opp = "b" if role == "a" else "a"
    return _is_attacked(board, k, opp)


def _pseudo_moves(state, role):
    board = state["board"]
    castling = state.get("castling") or {}
    ep = state.get("ep")
    opp = "b" if role == "a" else "a"
    moves = []

    for i, p in enumerate(board):
        if _color(p) != role:
            continue
        pt = p.lower()
        r, c = _rc(i)

        if pt == "p":
            step = -1 if role == "a" else 1
            start_r = 6 if role == "a" else 1
            promo_r = 0 if role == "a" else 7
            # Forward 1
            nr = r + step
            if _in_bounds(nr, c) and not board[_idx(nr, c)]:
                to = _idx(nr, c)
                if nr == promo_r:
                    for pr in ("q", "r", "b", "n"):
                        moves.append((i, to, pr))
                else:
                    moves.append((i, to, None))
                    # Forward 2
                    nr2 = r + 2 * step
                    if r == start_r and not board[_idx(nr2, c)]:
                        moves.append((i, _idx(nr2, c), None))
            # Captures + en passant
            for dc in (-1, 1):
                nc = c + dc
                if not _in_bounds(nr, nc):
                    continue
                to = _idx(nr, nc)
                if _color(board[to]) == opp or (ep is not None and to == ep):
                    if nr == promo_r:
                        for pr in ("q", "r", "b", "n"):
                            moves.append((i, to, pr))
                    else:
                        moves.append((i, to, None))

        elif pt == "n":
            for dr, dc in ((-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)):
                nr, nc = r + dr, c + dc
                if _in_bounds(nr, nc):
                    to = _idx(nr, nc)
                    if _color(board[to]) != role:
                        moves.append((i, to, None))

        elif pt in ("b", "r", "q"):
            dirs = []
            if pt in ("b", "q"):
                dirs.extend(((-1, -1), (-1, 1), (1, -1), (1, 1)))
            if pt in ("r", "q"):
                dirs.extend(((-1, 0), (1, 0), (0, -1), (0, 1)))
            for dr, dc in dirs:
                nr, nc = r + dr, c + dc
                while _in_bounds(nr, nc):
                    to = _idx(nr, nc)
                    pc = _color(board[to])
                    if pc == role:
                        break
                    moves.append((i, to, None))
                    if pc == opp:
                        break
                    nr += dr
                    nc += dc

        elif pt == "k":
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    if dr == 0 and dc == 0:
                        continue
                    nr, nc = r + dr, c + dc
                    if _in_bounds(nr, nc):
                        to = _idx(nr, nc)
                        if _color(board[to]) != role:
                            moves.append((i, to, None))
            # Castling
            if role == "a" and i == 60 and not _is_attacked(board, 60, opp):
                if castling.get("wk") and board[63] == "R" and not board[61] and not board[62]:
                    if not _is_attacked(board, 61, opp) and not _is_attacked(board, 62, opp):
                        moves.append((60, 62, None))
                if castling.get("wq") and board[56] == "R" and not board[59] and not board[58] and not board[57]:
                    if not _is_attacked(board, 59, opp) and not _is_attacked(board, 58, opp):
                        moves.append((60, 58, None))
            elif role == "b" and i == 4 and not _is_attacked(board, 4, opp):
                if castling.get("bk") and board[7] == "r" and not board[5] and not board[6]:
                    if not _is_attacked(board, 5, opp) and not _is_attacked(board, 6, opp):
                        moves.append((4, 6, None))
                if castling.get("bq") and board[0] == "r" and not board[3] and not board[2] and not board[1]:
                    if not _is_attacked(board, 3, opp) and not _is_attacked(board, 2, opp):
                        moves.append((4, 2, None))

    return moves


def _apply_raw(board, frm, to, promo, ep):
    b = list(board)
    piece = b[frm]
    pt = piece.lower()
    role = _color(piece)
    captured = b[to]
    is_ep = pt == "p" and ep is not None and to == ep and not captured
    if is_ep:
        cap_sq = to + 8 if role == "a" else to - 8
        captured = b[cap_sq]
        b[cap_sq] = ""

    b[frm] = ""
    if promo:
        b[to] = promo.upper() if role == "a" else promo.lower()
    else:
        b[to] = piece

    # Move rook when castling
    is_castle = None
    if pt == "k" and abs(to - frm) == 2:
        if to == 62:
            b[61], b[63] = "R", ""
            is_castle = "O-O"
        elif to == 58:
            b[59], b[56] = "R", ""
            is_castle = "O-O-O"
        elif to == 6:
            b[5], b[7] = "r", ""
            is_castle = "O-O"
        elif to == 2:
            b[3], b[0] = "r", ""
            is_castle = "O-O-O"

    return b, captured, is_ep, is_castle


def legal_moves_map(state, role):
    """Returns {str(from_idx): [to_idx, ...]} for all legal moves for `role`."""
    out = {}
    ep = state.get("ep")
    board = state["board"]
    for frm, to, promo in _pseudo_moves(state, role):
        # Only need unique (frm, to) destinations for the UI map
        nb, _, _, _ = _apply_raw(board, frm, to, promo, ep)
        if not in_check(nb, role):
            k = str(frm)
            lst = out.setdefault(k, [])
            if to not in lst:
                lst.append(to)
    return out


def apply_move(state, role, frm, to, promo=None, note=None):
    """Validate and apply a move. Returns (new_state, error_message)."""
    if not (isinstance(frm, int) and isinstance(to, int) and 0 <= frm < 64 and 0 <= to < 64):
        return None, "Pick a valid square."
    board = state["board"]
    piece = board[frm]
    if _color(piece) != role:
        return None, "That's not your piece."

    pt = piece.lower()
    nr, _ = _rc(to)
    need_promo = pt == "p" and ((role == "a" and nr == 0) or (role == "b" and nr == 7))
    if need_promo:
        promo = str(promo or "q").lower()
        if promo not in ("q", "r", "b", "n"):
            promo = "q"
    else:
        promo = None

    legal = _pseudo_moves(state, role)
    if (frm, to, promo) not in legal:
        return None, "That's not a legal move."

    ep = state.get("ep")
    nb, captured, is_ep, is_castle = _apply_raw(board, frm, to, promo, ep)
    if in_check(nb, role):
        return None, "That move leaves your king in check."

    # Update castling rights
    castling = dict(state.get("castling") or {"wk": False, "wq": False, "bk": False, "bq": False})
    if frm == 60 or to == 60:
        castling["wk"] = castling["wq"] = False
    if frm == 4 or to == 4:
        castling["bk"] = castling["bq"] = False
    if frm == 63 or to == 63:
        castling["wk"] = False
    if frm == 56 or to == 56:
        castling["wq"] = False
    if frm == 7 or to == 7:
        castling["bk"] = False
    if frm == 0 or to == 0:
        castling["bq"] = False

    # Update en passant target
    new_ep = None
    if pt == "p" and abs(to - frm) == 16:
        new_ep = (frm + to) // 2

    opp = "b" if role == "a" else "a"
    opp_in_check = in_check(nb, opp)
    next_state = {
        "board": nb,
        "castling": castling,
        "ep": new_ep,
        "captured": {
            "a": list((state.get("captured") or {}).get("a") or []),
            "b": list((state.get("captured") or {}).get("b") or []),
        },
        "history": list(state.get("history") or []),
    }
    if captured:
        next_state["captured"][role].append(captured)

    opp_legal = legal_moves_map(next_state, opp)
    if not opp_legal:
        status = f"won_{role}" if opp_in_check else "draw"
    else:
        status = "active"

    # Build clean SAN notation
    if is_castle:
        san = is_castle
    else:
        cap_sym = "x" if captured else ""
        if pt == "p":
            san = (FILES[frm % 8] + "x" if captured else "") + sq_name(to)
        else:
            san = pt.upper() + cap_sym + sq_name(to)
        if promo:
            san += "=" + promo.upper()
    if status.startswith("won_"):
        san += "#"
    elif opp_in_check:
        san += "+"

    next_state["history"].append(san)
    next_state["last_move"] = {"from": frm, "to": to, "san": san, "by": role, "note": note}
    next_state["in_check"] = opp_in_check
    next_state["status"] = status
    return next_state, None


def replay_frames(history):
    """Reconstruct board frames [0..N] from SAN history strings.
    Returns list of dicts: {board, from, to, label, by}."""
    st = initial_state()
    frames = [{"board": list(st["board"]), "from": None, "to": None, "label": "Start", "by": None}]
    role = "a"
    for i, raw_san in enumerate(history or []):
        target = str(raw_san or "").rstrip("+#")
        if not target:
            break
        matched = None
        legal = _pseudo_moves(st, role)
        ep = st.get("ep")
        for frm, to, promo in legal:
            nb, captured, _is_ep, is_castle = _apply_raw(st["board"], frm, to, promo, ep)
            if in_check(nb, role):
                continue
            pt = st["board"][frm].lower()
            if is_castle:
                cand = is_castle
            else:
                cap_sym = "x" if captured else ""
                if pt == "p":
                    cand = (FILES[frm % 8] + "x" if captured else "") + sq_name(to)
                else:
                    cand = pt.upper() + cap_sym + sq_name(to)
                if promo:
                    cand += "=" + promo.upper()
            if cand == target:
                matched = (frm, to, promo)
                break
        if not matched:
            break
        frm, to, promo = matched
        nxt, err = apply_move(st, role, frm, to, promo=promo)
        if err or not nxt:
            break
        st = nxt
        frames.append({
            "board": list(st["board"]),
            "from": frm,
            "to": to,
            "label": str(raw_san),
            "by": role,
        })
        role = "b" if role == "a" else "a"
    return frames
