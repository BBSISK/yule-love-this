"""Self-contained pure-Python English Draughts / Checkers rules engine.

Board is a 64-element list (0..63, row-major from top row 0 to bottom row 7).
Only dark squares ((r + c) % 2 == 1) are playable.
Player A ('a', moves UP):   'w' man, 'W' king (starts rows 5..7)
Player B ('b', moves DOWN): 'r' man, 'R' king (starts rows 0..2)
"""


def _rc(idx):
    return idx // 8, idx % 8


def _idx(r, c):
    return r * 8 + c


def _in(r, c):
    return 0 <= r < 8 and 0 <= c < 8


def _owner(piece):
    if not piece:
        return None
    return "a" if piece in ("w", "W") else "b"


def _is_king(piece):
    return piece in ("W", "R")


def _dirs(piece):
    if _is_king(piece):
        return ((-1, -1), (-1, 1), (1, -1), (1, 1))
    return ((-1, -1), (-1, 1)) if _owner(piece) == "a" else ((1, -1), (1, 1))


def start_board():
    b = [""] * 64
    for r in range(8):
        for c in range(8):
            if (r + c) % 2 == 1:
                if r <= 2:
                    b[_idx(r, c)] = "r"
                elif r >= 5:
                    b[_idx(r, c)] = "w"
    return b


def initial_state():
    return {
        "board": start_board(),
        "chain_from": None,      # set during multi-jump turn so same piece continues
        "last_move": None,       # {"from": i, "to": j, "by": "a", "cap": bool, "note": "..."}
        "history": [],
        "captured": {"a": 0, "b": 0},
        "status": "active",
    }


def _jumps_from(board, frm, role):
    piece = board[frm]
    if _owner(piece) != role:
        return []
    r, c = _rc(frm)
    opp = "b" if role == "a" else "a"
    out = []
    for dr, dc in _dirs(piece):
        mr, mc = r + dr, c + dc
        lr, lc = r + 2 * dr, c + 2 * dc
        if _in(lr, lc):
            mid = _idx(mr, mc)
            land = _idx(lr, lc)
            if _owner(board[mid]) == opp and not board[land]:
                out.append((frm, land, mid))
    return out


def _steps_from(board, frm, role):
    piece = board[frm]
    if _owner(piece) != role:
        return []
    r, c = _rc(frm)
    out = []
    for dr, dc in _dirs(piece):
        nr, nc = r + dr, c + dc
        if _in(nr, nc) and not board[_idx(nr, nc)]:
            out.append((frm, _idx(nr, nc), None))
    return out


def legal_moves_info(state, role):
    """Returns (move_map, must_jump) where move_map is {str(from): [to, ...]}."""
    board = state["board"]
    chain_from = state.get("chain_from")

    if chain_from is not None:
        jumps = _jumps_from(board, chain_from, role)
        return ({str(chain_from): [t for _, t, _ in jumps]} if jumps else {}), True

    jumps = []
    for i in range(64):
        if _owner(board[i]) == role:
            jumps.extend(_jumps_from(board, i, role))
    if jumps:
        mp = {}
        for f, t, _ in jumps:
            mp.setdefault(str(f), []).append(t)
        return mp, True

    steps = []
    for i in range(64):
        if _owner(board[i]) == role:
            steps.extend(_steps_from(board, i, role))
    mp = {}
    for f, t, _ in steps:
        mp.setdefault(str(f), []).append(t)
    return mp, False


def _count_pieces(board, role):
    return sum(1 for p in board if _owner(p) == role)


def apply_move(state, role, frm, to, note=None):
    """Applies one step or jump. Returns (new_state, next_turn, error)."""
    if not (isinstance(frm, int) and isinstance(to, int) and 0 <= frm < 64 and 0 <= to < 64):
        return None, None, "Pick a valid square."
    board = list(state["board"])
    chain_from = state.get("chain_from")
    if chain_from is not None and frm != chain_from:
        return None, None, "Continue jumping with the same piece."

    legal_map, must_jump = legal_moves_info(state, role)
    if to not in (legal_map.get(str(frm)) or []):
        return None, None, ("You have a jump available — captures are mandatory!" if must_jump else "That's not a legal move.")

    piece = board[frm]
    r0, c0 = _rc(frm)
    r1, c1 = _rc(to)
    captured_mid = None
    if abs(r1 - r0) == 2 and abs(c1 - c0) == 2:
        captured_mid = _idx((r0 + r1) // 2, (c0 + c1) // 2)
        board[captured_mid] = ""

    board[frm] = ""
    crowned = False
    if piece == "w" and r1 == 0:
        piece = "W"
        crowned = True
    elif piece == "r" and r1 == 7:
        piece = "R"
        crowned = True
    board[to] = piece

    cap = dict(state.get("captured") or {"a": 0, "b": 0})
    if captured_mid is not None:
        cap[role] = cap.get(role, 0) + 1

    # Multi-jump continuation (only if it was a capture and piece wasn't just crowned)
    more_jumps = _jumps_from(board, to, role) if (captured_mid is not None and not crowned) else []
    opp = "b" if role == "a" else "a"

    next_state = {
        "board": board,
        "chain_from": to if more_jumps else None,
        "captured": cap,
        "history": list(state.get("history") or []) + [{"from": frm, "to": to, "by": role, "cap": captured_mid is not None}],
        "last_move": {"from": frm, "to": to, "by": role, "cap": captured_mid is not None, "crowned": crowned, "note": note},
        "status": "active",
    }

    if more_jumps:
        return next_state, role, None

    if _count_pieces(board, opp) == 0:
        next_state["status"] = f"won_{role}"
    else:
        opp_moves, _ = legal_moves_info(next_state, opp)
        if not opp_moves:
            next_state["status"] = f"won_{role}"
    return next_state, opp, None


def replay_frames(history):
    """Reconstruct 8x8 draughts frames [0..N] from history entries."""
    board = start_board()
    frames = [{"board": list(board), "from": None, "to": None, "label": "Start", "by": None}]
    for i, mv in enumerate(history or []):
        if not isinstance(mv, dict):
            break
        frm = mv.get("from")
        to = mv.get("to")
        by = mv.get("by")
        if not (isinstance(frm, int) and isinstance(to, int) and 0 <= frm < 64 and 0 <= to < 64):
            break
        piece = board[frm]
        if not piece:
            break
        r0, c0 = _rc(frm)
        r1, c1 = _rc(to)
        board[frm] = ""
        is_cap = abs(r1 - r0) == 2 and abs(c1 - c0) == 2
        if is_cap:
            board[_idx((r0 + r1) // 2, (c0 + c1) // 2)] = ""
        crowned = False
        if piece == "w" and r1 == 0:
            piece = "W"
            crowned = True
        elif piece == "r" and r1 == 7:
            piece = "R"
            crowned = True
        board[to] = piece
        label = f"#{i + 1}" + (" (jump)" if is_cap else "") + (" 👑" if crowned else "")
        frames.append({"board": list(board), "from": frm, "to": to, "label": label, "by": by})
    return frames


def quick_start_state():
    """Balanced neutral mid-opening after 2 moves per side — action right away with no free capture."""
    s = initial_state()
    seq = [
        ("a", 40, 33), ("b", 23, 30),
        ("a", 42, 35), ("b", 14, 23),
    ]
    for role, f, t in seq:
        ns, _, err = apply_move(s, role, f, t)
        if not err:
            s = ns
    return s
