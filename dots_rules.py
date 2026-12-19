"""Pure Python rules for 1:1 async Dots & Boxes (4x4 boxes, 5x5 dots)."""

N = 4  # 4x4 boxes => 5x5 dots
H_COUNT = (N + 1) * N       # 20 horizontal edges: index 0..19 (r in 0..4, c in 0..3)
V_COUNT = N * (N + 1)       # 20 vertical edges:   index 20..39 (r in 0..3, c in 0..4)
TOTAL_EDGES = H_COUNT + V_COUNT  # 40
TOTAL_BOXES = N * N              # 16

# Pre-drawn neutral outer edges for Quick Start (never creates a 3-sided giveaway).
_QUICK_START_EDGES = [
    (0, "a"),   # top-left horizontal
    (3, "b"),   # top-right horizontal
    (16, "b"),  # bottom-left horizontal
    (19, "a"),  # bottom-right horizontal
    (20, "a"),  # left-top vertical
    (24, "b"),  # right-top vertical
    (35, "b"),  # left-bottom vertical
    (39, "a"),  # right-bottom vertical
]


def _box_edges(r, c):
    top = r * N + c
    bottom = (r + 1) * N + c
    left = H_COUNT + r * (N + 1) + c
    right = H_COUNT + r * (N + 1) + (c + 1)
    return top, bottom, left, right


def initial_state(quick_start=False):
    edges = [""] * TOTAL_EDGES
    if quick_start:
        for idx, owner in _QUICK_START_EDGES:
            edges[idx] = owner
    return {
        "n": N,
        "edges": edges,
        "boxes": [""] * TOTAL_BOXES,
        "status": "active",
        "last_move": None,
        "history": [],
        "quick_start": bool(quick_start),
    }


def apply_move(state, role, edge_idx, note=""):
    if state.get("status") != "active":
        return None, None, "This game is already finished."
    try:
        idx = int(edge_idx)
    except (TypeError, ValueError):
        return None, None, "Tap a line between two dots."
    if not (0 <= idx < TOTAL_EDGES):
        return None, None, "Invalid line."

    edges = list(state.get("edges") or [""] * TOTAL_EDGES)
    boxes = list(state.get("boxes") or [""] * TOTAL_BOXES)
    if edges[idx]:
        return None, None, "That line is already drawn."

    edges[idx] = role
    claimed = []
    for r in range(N):
        for c in range(N):
            bi = r * N + c
            if boxes[bi]:
                continue
            t, b, lf, rt = _box_edges(r, c)
            if edges[t] and edges[b] and edges[lf] and edges[rt]:
                boxes[bi] = role
                claimed.append(bi)

    score_a = sum(1 for x in boxes if x == "a")
    score_b = sum(1 for x in boxes if x == "b")
    status = "active"
    if score_a + score_b == TOTAL_BOXES:
        if score_a > score_b:
            status = "won_a"
        elif score_b > score_a:
            status = "won_b"
        else:
            status = "draw"

    next_turn = role if (claimed and status == "active") else ("b" if role == "a" else "a")
    last_move = {"edge": idx, "by": role, "claimed": claimed, "note": note}
    history = list(state.get("history") or [])
    history.append(last_move)

    next_state = dict(state)
    next_state["edges"] = edges
    next_state["boxes"] = boxes
    next_state["status"] = status
    next_state["last_move"] = last_move
    next_state["history"] = history
    return next_state, next_turn, None


def public_view(state):
    boxes = list(state.get("boxes") or [""] * TOTAL_BOXES)
    return {
        "gridSize": N,
        "edges": list(state.get("edges") or [""] * TOTAL_EDGES),
        "boxes": boxes,
        "scoreA": sum(1 for x in boxes if x == "a"),
        "scoreB": sum(1 for x in boxes if x == "b"),
        "totalBoxes": TOTAL_BOXES,
    }
