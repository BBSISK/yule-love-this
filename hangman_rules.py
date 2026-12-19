"""Pure Python rules for 1:1 async Hangman played back and forth over WhatsApp."""
import random
import re

MAX_WRONG = 6

QUICK_START_WORDS = [
    ("STAR WARS", "Movie saga"),
    ("DUBLIN", "Capital city"),
    ("ESPRESSO", "Morning drink"),
    ("PENGUIN", "Flightless bird"),
    ("BOHEMIAN", "Classic rock vibe"),
    ("AVOCADO", "Brunch favourite"),
    ("GIRAFFE", "Tallest animal"),
    ("ICELAND", "Fire and ice"),
    ("SOURDOUGH", "Artisan bread"),
    ("WIMBLEDON", "Tennis grand slam"),
    ("PIZZA NIGHT", "Friday classic"),
    ("NORTHERN LIGHTS", "Night sky wonder"),
    ("CROISSANT", "Flaky pastry"),
    ("KANGAROO", "Aussie hopper"),
    ("SUBMARINE", "Under the sea"),
    ("CHOCOLATE", "Sweet treat"),
    ("BLUEBERRY", "Tiny fruit"),
    ("MARATHON", "Long run"),
    ("CAMPFIRE", "Toasting marshmallows"),
    ("CHECKMATE", "Winning move"),
]

_VALID_RE = re.compile(r"^[A-Z][A-Z \-']{1,26}[A-Z]$")


def clean_secret(raw):
    text = re.sub(r"\s+", " ", (raw or "").strip().upper())
    text = re.sub(r"[^A-Z \-']", "", text)
    return text[:28].strip()


def validate_secret(raw):
    text = clean_secret(raw)
    letters = [ch for ch in text if "A" <= ch <= "Z"]
    if len(letters) < 3:
        return None, "Pick a word or phrase with at least 3 letters."
    if len(text) > 28 or not _VALID_RE.match(text):
        return None, "Use only letters, spaces, apostrophes, or hyphens (3–28 chars)."
    return text, None


def initial_state(secret=None, hint=None, quick_start=False):
    if secret:
        word, err = validate_secret(secret)
        if err:
            word, default_hint = random.choice(QUICK_START_WORDS)
            hint = hint or default_hint
        else:
            hint = (hint or "").strip()[:60] or "Custom word"
    else:
        word, default_hint = random.choice(QUICK_START_WORDS)
        hint = (hint or "").strip()[:60] or default_hint
    return {
        "secret": word,
        "hint": hint,
        "guessed": [],
        "wrong": 0,
        "status": "active",
        "last_move": None,
        "history": [],
        "quick_start": bool(quick_start or not secret),
    }


def apply_guess(state, role, letter, note=""):
    if state.get("status") != "active":
        return None, "This game is already finished."
    ch = (letter or "").strip().upper()
    if len(ch) != 1 or not ("A" <= ch <= "Z"):
        return None, "Pick a single letter A–Z."
    guessed = list(state.get("guessed") or [])
    if ch in guessed:
        return None, f"'{ch}' has already been guessed."

    secret = (state.get("secret") or "").upper()
    guessed.append(ch)
    hit = ch in secret
    wrong = int(state.get("wrong") or 0) + (0 if hit else 1)

    needed = {c for c in secret if "A" <= c <= "Z"}
    status = "active"
    if needed and needed.issubset(set(guessed)):
        status = f"won_{role}"
    elif wrong >= MAX_WRONG:
        status = "won_a" if role == "b" else "won_b"

    last_move = {"letter": ch, "hit": hit, "by": role, "note": note}
    history = list(state.get("history") or [])
    history.append(last_move)

    next_state = dict(state)
    next_state["guessed"] = guessed
    next_state["wrong"] = wrong
    next_state["status"] = status
    next_state["last_move"] = last_move
    next_state["history"] = history
    return next_state, None


def public_view(state, role):
    secret = (state.get("secret") or "").upper()
    guessed = list(state.get("guessed") or [])
    gset = set(guessed)
    status = state.get("status") or "active"
    reveal = (status != "active") or (role == "a" and not state.get("quick_start"))

    masked = []
    for ch in secret:
        if "A" <= ch <= "Z":
            masked.append(ch if (reveal or ch in gset) else "_")
        else:
            masked.append(ch)

    needed = {c for c in secret if "A" <= c <= "Z"}
    return {
        "hint": state.get("hint") or "Guess the phrase",
        "masked": "".join(masked),
        "secret": secret if reveal else None,
        "guessed": guessed,
        "wrong": int(state.get("wrong") or 0),
        "maxWrong": MAX_WRONG,
        "lettersLeft": len(needed - gset),
        "isGuesser": role == "b" or bool(state.get("quick_start")),
        "quickStart": bool(state.get("quick_start")),
    }
