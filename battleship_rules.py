"""Self-contained pure-Python Battleships rules engine (7x7 quick-play WhatsApp grid).

Each player gets a random, non-overlapping fleet of 4 ships:
  Flagship (4), Cruiser (3), Destroyer (2), Patrol (2) — 11 hits to win.

Fog of war is enforced strictly in `public_view(state, role)`: unhit opponent
ship coordinates are NEVER sent to the player's browser.
"""
import random

SIZE = 7
CELLS = SIZE * SIZE
FLEET_SPEC = (
    ("Flagship", 4),
    ("Cruiser", 3),
    ("Destroyer", 2),
    ("Patrol", 2),
)
FILES = "ABCDEFG"


def sq_name(idx):
    return f"{FILES[idx % SIZE]}{(idx // SIZE) + 1}"


def _place_fleet(rng=None):
    rng = rng or random.Random()
    occupied = set()
    ships = []
    for name, length in FLEET_SPEC:
        placed = False
        for _ in range(250):
            horiz = rng.choice((True, False))
            if horiz:
                r = rng.randrange(SIZE)
                c = rng.randrange(SIZE - length + 1)
                coords = [r * SIZE + (c + k) for k in range(length)]
            else:
                r = rng.randrange(SIZE - length + 1)
                c = rng.randrange(SIZE)
                coords = [(r + k) * SIZE + c for k in range(length)]
            if not any(pt in occupied for pt in coords):
                occupied.update(coords)
                ships.append({"name": name, "cells": coords})
                placed = True
                break
        if not placed:
            raise RuntimeError(f"Could not place ship {name}")
    return ships


def initial_state(seed=None):
    rng = random.Random(seed) if seed is not None else random.Random()
    return {
        "ships": {
            "a": _place_fleet(rng),
            "b": _place_fleet(rng),
        },
        "shots": {
            "a": [],  # cells fired BY role 'a' at role 'b'
            "b": [],  # cells fired BY role 'b' at role 'a'
        },
        "last_move": None,  # {"idx": i, "by": "a", "result": "hit"|"miss"|"sunk", "ship": str|None, "note": str|None}
        "status": "active",
    }


def _find_ship(ships, idx):
    for sh in ships:
        if idx in sh["cells"]:
            return sh
    return None


def _is_sunk(ship, shots_set):
    return all(c in shots_set for c in ship["cells"])


def public_view(state, role):
    """Returns strictly fog-of-war-safe grids for `role`."""
    opp = "b" if role == "a" else "a"
    my_ships = state["ships"][role]
    opp_ships = state["ships"][opp]
    my_shots = set(state["shots"][role])    # shots I fired at opponent
    opp_shots = set(state["shots"][opp])    # shots opponent fired at me

    # Enemy radar grid: ONLY reveal miss, hit, sunk — NEVER unhit ships!
    enemy_grid = [""] * CELLS
    for s in my_shots:
        sh = _find_ship(opp_ships, s)
        if not sh:
            enemy_grid[s] = "miss"
        elif _is_sunk(sh, my_shots):
            enemy_grid[s] = "sunk"
        else:
            enemy_grid[s] = "hit"

    # My fleet grid: show all my ships + opponent's shots
    own_grid = [""] * CELLS
    for sh in my_ships:
        sunk = _is_sunk(sh, opp_shots)
        for c in sh["cells"]:
            if c in opp_shots:
                own_grid[c] = "sunk" if sunk else "hit"
            else:
                own_grid[c] = "ship"
    for s in opp_shots:
        if own_grid[s] == "":
            own_grid[s] = "miss"

    enemy_afloat = sum(1 for sh in opp_ships if not _is_sunk(sh, my_shots))
    own_afloat = sum(1 for sh in my_ships if not _is_sunk(sh, opp_shots))
    return {
        "enemyGrid": enemy_grid,
        "ownGrid": own_grid,
        "enemyAfloat": enemy_afloat,
        "ownAfloat": own_afloat,
        "fleetTotal": len(FLEET_SPEC),
        "sunkEnemyNames": [sh["name"] for sh in opp_ships if _is_sunk(sh, my_shots)],
    }


def fire(state, role, idx, note=None):
    """Fire a salvo at cell `idx` (0..48). Returns (new_state, error)."""
    if not isinstance(idx, int) or not (0 <= idx < CELLS):
        return None, "Pick a square on the radar."
    opp = "b" if role == "a" else "a"
    my_shots = list(state["shots"][role])
    if idx in my_shots:
        return None, "You already fired there!"
    my_shots.append(idx)
    my_shots_set = set(my_shots)

    opp_ships = state["ships"][opp]
    hit_ship = _find_ship(opp_ships, idx)
    if not hit_ship:
        result = "miss"
        ship_name = None
    elif _is_sunk(hit_ship, my_shots_set):
        result = "sunk"
        ship_name = hit_ship["name"]
    else:
        result = "hit"
        ship_name = None

    all_sunk = all(_is_sunk(sh, my_shots_set) for sh in opp_ships)
    next_state = {
        "ships": state["ships"],
        "shots": {
            "a": my_shots if role == "a" else list(state["shots"]["a"]),
            "b": my_shots if role == "b" else list(state["shots"]["b"]),
        },
        "last_move": {
            "idx": idx,
            "sq": sq_name(idx),
            "by": role,
            "result": result,
            "ship": ship_name,
            "note": note,
        },
        "status": f"won_{role}" if all_sunk else "active",
    }
    return next_state, None
