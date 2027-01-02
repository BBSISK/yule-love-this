"""Zero-GDPR solo 2027 resolutions tracker via private link + recurring .ics weekly alert."""
from datetime import date, datetime, timedelta, timezone
import re
from zoneinfo import ZoneInfo

from flask import Blueprint, Response, abort, current_app, jsonify, redirect, render_template, request, url_for

from cards import clean
from extensions import csrf, limiter
from models import ResolutionTracker, db, utcnow

bp = Blueprint("resolutions", __name__)
DUBLIN = ZoneInfo("Europe/Dublin")
VALID_STATUSES = ("done", "part", "miss")
PRESETS = [
    "Walk 10k steps a day",
    "Read 1 book a month",
    "Less doomscrolling before bed",
    "Drink more water daily",
    "Move / exercise 3x a week",
    "Call a friend or family member",
    "Cook more from scratch",
    "Save a little every week",
]


def _current_week_num():
    today = datetime.now(DUBLIN).date()
    if today.year < 2027:
        return 1
    if today.year > 2027:
        return 52
    return max(1, min(52, today.isocalendar().week))


def _stats(items, checkins):
    n_items = max(1, len(items))
    done_total = 0
    part_total = 0
    logged_total = 0
    week_summary = {}
    for wk in range(1, 53):
        entry = checkins.get(str(wk)) or {}
        st_list = entry.get("statuses") or []
        d = sum(1 for x in st_list[:n_items] if x == "done")
        p = sum(1 for x in st_list[:n_items] if x == "part")
        m = sum(1 for x in st_list[:n_items] if x == "miss")
        cnt = d + p + m
        if cnt:
            done_total += d
            part_total += p
            logged_total += cnt
            ratio = (d + 0.5 * p) / n_items
            week_summary[str(wk)] = "great" if ratio >= 0.99 else ("good" if ratio >= 0.5 else "low")
        else:
            week_summary[str(wk)] = "empty"

    # Current streak ending at latest logged week (<= current week or latest filled)
    cur = _current_week_num()
    filled = [int(k) for k, v in week_summary.items() if v != "empty"]
    streak = 0
    if filled:
        start = cur if week_summary.get(str(cur)) != "empty" else max(filled)
        w = start
        while w >= 1 and week_summary.get(str(w)) != "empty":
            streak += 1
            w -= 1

    hit_rate = round(((done_total + 0.5 * part_total) / logged_total) * 100) if logged_total else 0
    return {
        "weeksLogged": len(filled),
        "streak": streak,
        "hitRate": hit_rate,
        "weekSummary": week_summary,
    }


def _live_tracker(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", token or ""):
        abort(404)
    tr = ResolutionTracker.query.filter_by(token=token).first()
    if not tr or tr.expires_at <= utcnow():
        return None
    return tr


def _tracker_url(token):
    from brand import request_base_url
    return f"{request_base_url()}/r/{token}"


def _payload(tr):
    items = tr.items
    checkins = tr.checkins
    cur_wk = _current_week_num()
    stats = _stats(items, checkins)
    url = _tracker_url(tr.token)
    entry = checkins.get(str(cur_wk)) or {}
    st_list = entry.get("statuses") or []
    d = sum(1 for x in st_list[:len(items)] if x == "done")
    who = f"{tr.nickname}'s " if tr.nickname else "My "
    share_text = f"{who}2027 Resolutions — Week {cur_wk}/52: {d}/{len(items)} nailed"
    if stats["streak"] > 1:
        share_text += f" ({stats['streak']}-week streak!)"
    share_text += f"\n{url}"
    return {
        "token": tr.token,
        "nickname": tr.nickname or "",
        "items": items,
        "checkins": checkins,
        "currentWeek": cur_wk,
        "stats": stats,
        "url": url,
        "checkinUrl": url_for("resolutions.save_checkin", token=tr.token),
        "icsUrl": url_for("resolutions.weekly_ics", token=tr.token),
        "deleteUrl": url_for("resolutions.delete_tracker", token=tr.token),
        "shareText": share_text,
    }


@bp.get("/resolutions")
def create_page():
    return render_template("resolutions_create.html", presets=PRESETS)


@bp.post("/api/resolutions")
@csrf.exempt  # zero-account, zero-PII public tracker; rate-limited below
@limiter.limit("20 per hour; 6 per minute")
def create_tracker():
    data = request.get_json(silent=True) or {}
    raw_items = data.get("items") or []
    if not isinstance(raw_items, list):
        return jsonify(error="Add 1 to 5 resolutions."), 400
    items = []
    for x in raw_items:
        txt = clean(x, 80)
        if txt:
            items.append(txt)
        if len(items) >= 5:
            break
    if not items:
        return jsonify(error="Add at least one resolution to get started."), 400

    nickname = clean(data.get("nickname"), 40) or None
    tr = ResolutionTracker(
        token=ResolutionTracker.new_token(),
        nickname=nickname,
        expires_at=utcnow() + timedelta(days=430),  # covers all of 2027 + Jan 2028
    )
    tr.set_items(items)
    tr.set_checkins({})
    db.session.add(tr)
    db.session.commit()
    return jsonify(_payload(tr)), 201


@bp.get("/r/<token>")
@limiter.limit("120 per minute")
def view_tracker(token):
    tr = _live_tracker(token)
    if not tr:
        return render_template("gone.html"), 410
    p = _payload(tr)
    return render_template("resolutions_view.html", tracker=tr, payload=p, og_url=p["url"])


@bp.post("/r/<token>/checkin")
@csrf.exempt  # capability-token endpoint; rate-limited below
@limiter.limit("60 per hour; 20 per minute")
def save_checkin(token):
    tr = _live_tracker(token)
    if not tr:
        return jsonify(error="This tracker has expired or been deleted."), 404
    data = request.get_json(silent=True) or {}
    try:
        week = int(data.get("week"))
    except (TypeError, ValueError):
        return jsonify(error="Invalid week number."), 400
    if not (1 <= week <= 52):
        return jsonify(error="Week must be between 1 and 52."), 400

    items = tr.items
    raw_statuses = data.get("statuses") or []
    cleaned = []
    for i in range(len(items)):
        val = str(raw_statuses[i] if i < len(raw_statuses) else "").strip().lower()
        cleaned.append(val if val in VALID_STATUSES else "")
    note = clean(data.get("note"), 200) or ""

    checkins = tr.checkins
    checkins[str(week)] = {
        "statuses": cleaned,
        "note": note,
        "updatedAt": utcnow().isoformat() + "Z",
    }
    tr.set_checkins(checkins)
    tr.updated_at = utcnow()
    db.session.commit()
    return jsonify(_payload(tr))


def _ics_escape(s):
    return str(s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


@bp.get("/r/<token>/reminder.ics")
@limiter.limit("30 per minute")
def weekly_ics(token):
    """Recurring Sunday 19:00 alert straight on the user's phone (zero PII stored on server)."""
    tr = _live_tracker(token)
    if not tr:
        abort(404)
    url = _tracker_url(tr.token)
    today = datetime.now(DUBLIN).date()
    # First Sunday >= today (6 = Sunday in weekday())
    days_to_sun = (6 - today.weekday()) % 7
    first_sun = today + timedelta(days=days_to_sun)
    start_local = datetime(first_sun.year, first_sun.month, first_sun.day, 19, 0, tzinfo=DUBLIN)
    end_local = start_local + timedelta(minutes=15)
    dt_start = start_local.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    dt_end = end_local.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    who = f"{tr.nickname}'s " if tr.nickname else "My "
    summary = _ics_escape(f"2027 Check-In: {who}Resolutions")
    goals_txt = " | ".join(tr.items)
    desc = _ics_escape(f"10-second weekly check-in!\nOpen your tracker: {url}\n\nGoals: {goals_txt}")

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Yule Love This//2027 Resolutions//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:ylt-res-{tr.token}@yulelovethis",
        f"DTSTAMP:{utcnow().strftime('%Y%m%dT%H%M%SZ')}",
        f"DTSTART:{dt_start}",
        f"DTEND:{dt_end}",
        "RRULE:FREQ=WEEKLY;BYDAY=SU;COUNT=52",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{desc}",
        f"URL:{url}",
        "BEGIN:VALARM",
        "TRIGGER:-PT0M",
        "ACTION:DISPLAY",
        f"DESCRIPTION:{summary}",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        "",
    ]
    return Response(
        "\r\n".join(lines),
        mimetype="text/calendar",
        headers={
            "Content-Disposition": 'attachment; filename="2027-resolutions-weekly.ics"',
            "Cache-Control": "no-store",
        },
    )


@bp.post("/r/<token>/delete")
@csrf.exempt
@limiter.limit("20 per hour; 6 per minute")
def delete_tracker(token):
    tr = _live_tracker(token)
    if not tr:
        return jsonify(ok=True)
    db.session.delete(tr)
    db.session.commit()
    return jsonify(ok=True, redirect=url_for("resolutions.create_page"))
