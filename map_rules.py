"""Craic-the-Map 1:1 head-to-head rules (5 blind simultaneous rounds, nearest pin wins)."""
import math
import random

from map_places import PLACES

NUM_ROUNDS = 5
TIE_KM = 0.1


def haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance between two lat/lon points in kilometres."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def _pick_rounds(num=NUM_ROUNDS):
    """Pick 5 unique Irish places with a balanced difficulty curve (L1, L1, L2, L3, L4)."""
    by_level = {}
    for p in PLACES:
        by_level.setdefault(p["level"], []).append(p)
    plan = [1, 1, 2, 3, 4][:num]
    chosen = []
    used = set()
    for lvl in plan:
        pool = [p for p in by_level.get(lvl, PLACES) if p["name"] not in used]
        if not pool:
            pool = [p for p in PLACES if p["name"] not in used]
        pick = random.choice(pool)
        used.add(pick["name"])
        chosen.append({
            "name": pick["name"],
            "cat": pick["cat"],
            "level": pick["level"],
            "lat": pick["lat"],
            "lon": pick["lon"],
            "county": pick["county"],
            "irish": pick["irish"],
            "fact": pick["fact"],
            "meaning": pick["meaning"],
            "guess_a": None,
            "guess_b": None,
            "dist_a": None,
            "dist_b": None,
            "winner": None,
        })
    return chosen


def initial_state():
    return {
        "rounds": _pick_rounds(NUM_ROUNDS),
        "scores": {"a": 0, "b": 0, "draw": 0},
        "total_km": {"a": 0.0, "b": 0.0},
        "last_move": None,
        "history": [],
    }


def _recompute(state):
    sa = sb = sd = 0
    ka = kb = 0.0
    all_done = True
    for r in state["rounds"]:
        ga = r.get("guess_a")
        gb = r.get("guess_b")
        if ga is not None and gb is not None:
            da = round(haversine_km(ga["lat"], ga["lon"], r["lat"], r["lon"]), 1)
            db = round(haversine_km(gb["lat"], gb["lon"], r["lat"], r["lon"]), 1)
            r["dist_a"] = da
            r["dist_b"] = db
            ka += da
            kb += db
            if abs(da - db) <= TIE_KM:
                r["winner"] = "draw"
                sd += 1
            elif da < db:
                r["winner"] = "a"
                sa += 1
            else:
                r["winner"] = "b"
                sb += 1
        else:
            r["dist_a"] = None
            r["dist_b"] = None
            r["winner"] = None
            all_done = False

    state["scores"] = {"a": sa, "b": sb, "draw": sd}
    state["total_km"] = {"a": round(ka, 1), "b": round(kb, 1)}

    if not all_done:
        return "active"
    if sa > sb:
        return "won_a"
    if sb > sa:
        return "won_b"
    # Rare tie on rounds won -> lowest total km error wins cleanly (no bonus round)
    if abs(ka - kb) <= TIE_KM:
        return "draw"
    return "won_a" if ka < kb else "won_b"


def next_round_for(state, role):
    key = "guess_a" if role == "a" else "guess_b"
    for i, r in enumerate(state["rounds"]):
        if r.get(key) is None:
            return i
    return None


def next_turn(state, last_actor=None):
    ca = sum(1 for r in state["rounds"] if r.get("guess_a") is not None)
    cb = sum(1 for r in state["rounds"] if r.get("guess_b") is not None)
    if ca >= NUM_ROUNDS and cb >= NUM_ROUNDS:
        return last_actor or "a"
    if ca < cb:
        return "a"
    if cb < ca:
        return "b"
    # Equal rounds played: the other player goes next
    return "b" if last_actor == "a" else "a"


def can_play(state, role):
    """Player can submit their next unplayed round as long as they aren't more than 1 round ahead of opponent."""
    my_i = next_round_for(state, role)
    if my_i is None:
        return False
    opp = "b" if role == "a" else "a"
    opp_done = sum(1 for r in state["rounds"] if r.get("guess_" + opp) is not None)
    # Allow playing the round opponent just finished OR starting 1 round ahead right after a reveal
    return my_i <= opp_done


def submit_guess(state, role, round_idx, lat, lon, note=None):
    """Validate and apply a pin drop. Returns (status_str, error_str_or_None)."""
    if role not in ("a", "b"):
        return None, "Invalid player."
    if not isinstance(round_idx, int) or round_idx < 0 or round_idx >= len(state["rounds"]):
        return None, "Invalid round."
    try:
        lat = float(lat)
        lon = float(lon)
    except (TypeError, ValueError):
        return None, "Tap the map to drop your pin first."
    if not (50.5 <= lat <= 56.2 and -12.0 <= lon <= -4.5):
        return None, "Drop your pin on Ireland."

    expected = next_round_for(state, role)
    if expected is None:
        return None, "You have already completed all 5 rounds."
    if round_idx != expected:
        return None, f"Please play Round {expected + 1} next."
    if not can_play(state, role):
        return None, "Waiting for your opponent to catch up on this round."

    r = state["rounds"][round_idx]
    r["guess_" + role] = {"lat": round(lat, 5), "lon": round(lon, 5)}
    revealed = r.get("guess_a") is not None and r.get("guess_b") is not None
    status = _recompute(state)
    state["last_move"] = {
        "by": role,
        "round": round_idx,
        "revealed": revealed,
        "winner": r["winner"] if revealed else None,
        "note": note,
    }
    state.setdefault("history", []).append({
        "by": role,
        "round": round_idx,
        "revealed": revealed,
    })
    return status, None


def public_state(state, role):
    """Strip target coords & opponent pins for any round that isn't revealed yet (anti-cheat)."""
    opp = "b" if role == "a" else "a"
    out_rounds = []
    for i, r in enumerate(state["rounds"]):
        my_g = r.get("guess_" + role)
        opp_g = r.get("guess_" + opp)
        revealed = my_g is not None and opp_g is not None
        if revealed:
            out_rounds.append({
                "idx": i,
                "name": r["name"],
                "cat": r["cat"],
                "level": r["level"],
                "revealed": True,
                "target": {"lat": r["lat"], "lon": r["lon"]},
                "county": r["county"],
                "irish": r["irish"],
                "fact": r["fact"],
                "meaning": r["meaning"],
                "myGuess": my_g,
                "oppGuess": opp_g,
                "myDist": r["dist_" + role],
                "oppDist": r["dist_" + opp],
                "winner": r["winner"],
            })
        else:
            out_rounds.append({
                "idx": i,
                "name": r["name"],
                "cat": r["cat"],
                "level": r["level"],
                "revealed": False,
                "myGuess": my_g,
                "oppSubmitted": opp_g is not None,
            })

    my_next = next_round_for(state, role)
    return {
        "rounds": out_rounds,
        "scores": state.get("scores", {"a": 0, "b": 0, "draw": 0}),
        "totalKm": state.get("total_km", {"a": 0.0, "b": 0.0}),
        "myNextRound": my_next,
        "canPlay": can_play(state, role),
        "lastMove": state.get("last_move"),
    }
