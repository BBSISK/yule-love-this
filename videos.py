"""Safe video handling: check it really is an MP4/MOV, enforce the length limit, strip ALL metadata
(GPS, device, creation time) and rewrite it for streaming. No re-encoding, so quality is untouched."""
import os
import re
import subprocess
import tempfile

import imageio_ffmpeg


class BadVideo(Exception):
    pass


_DURATION = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")


def _ffmpeg():
    return imageio_ffmpeg.get_ffmpeg_exe()


def _probe(path):
    """Return (duration_seconds, has_video, has_audio) by reading ffmpeg's report."""
    r = subprocess.run([_ffmpeg(), "-nostdin", "-hide_banner", "-i", path],
                       capture_output=True, text=True, timeout=30)
    text = r.stderr
    m = _DURATION.search(text)
    if not m:
        raise BadVideo("That file doesn't look like a video we can read.")
    h, mi, s = int(m.group(1)), int(m.group(2)), float(m.group(3))
    return h * 3600 + mi * 60 + s, " Video:" in text, " Audio:" in text


def process_video(file_bytes, max_seconds=30):
    """Return (clean_mp4_bytes, duration_seconds). Raises BadVideo with a friendly message."""
    head = file_bytes[:12]
    if len(head) < 12 or head[4:8] != b"ftyp":
        raise BadVideo("Please use an MP4 or MOV video (the kind your phone camera makes).")
    with tempfile.TemporaryDirectory(prefix="ylt-vid-") as tmp:
        src, dst = os.path.join(tmp, "in.bin"), os.path.join(tmp, "out.mp4")
        with open(src, "wb") as f:
            f.write(file_bytes)
        try:
            duration, has_v, has_a = _probe(src)
        except subprocess.TimeoutExpired:
            raise BadVideo("That video couldn't be read. Please try another.")
        if not has_v:
            raise BadVideo("That file doesn't contain a video.")
        if duration > max_seconds + 0.5:
            raise BadVideo(f"Videos can be up to {max_seconds} seconds. Yours is about {round(duration)}. "
                           "Trim it in your Photos app and try again.")
        cmd = [_ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-i", src,
               "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy",
               "-map_metadata", "-1", "-map_metadata:s:v", "-1", "-map_metadata:s:a", "-1", "-map_chapters", "-1",
               "-movflags", "+faststart", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact",
               "-f", "mp4", dst]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=60)
        except subprocess.TimeoutExpired:
            raise BadVideo("That video took too long to process. Please try a shorter one.")
        if r.returncode != 0 or not os.path.exists(dst):
            raise BadVideo("We couldn't use that video. Please try another one.")
        with open(dst, "rb") as f:
            return f.read(), duration


# ---- Recordings made in the browser (MediaRecorder) -------------------------------------------
# Chrome/Firefox/Android produce WebM or Ogg, Safari produces MP4. We never trust the container:
# sniff the first bytes, force that input format (so ffmpeg can't be tricked into following playlists or
# local file paths), and re-encode to a plain MP4 (H.264 + AAC) or an audio-only M4A (AAC).

def _sniff(head):
    if head[4:8] == b"ftyp":
        return "mp4"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "matroska,webm"
    if head[:4] == b"OggS":
        return "ogg"
    return None


def process_recording(file_bytes, kind, max_seconds=30):
    """kind is 'video' or 'audio'. Return (mp4_bytes, duration_seconds). Raises BadVideo."""
    if kind not in ("video", "audio"):
        raise BadVideo("Unknown recording type.")
    fmt = _sniff(file_bytes[:12])
    if not fmt:
        raise BadVideo("That recording couldn't be read. Please try again.")
    with tempfile.TemporaryDirectory(prefix="ylt-rec-") as tmp:
        src, dst = os.path.join(tmp, "in.bin"), os.path.join(tmp, "out.mp4")
        with open(src, "wb") as f:
            f.write(file_bytes)
        base = [_ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file",
                "-f", fmt, "-i", src, "-t", str(max_seconds + 1)]
        if kind == "video":
            codec = ["-map", "0:v:0", "-map", "0:a:0?",
                     "-vf", "scale='min(1280,iw)':-2,fps=30,format=yuv420p",
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-profile:v", "main",
                     "-c:a", "aac", "-b:a", "96k", "-ac", "2"]
        else:
            codec = ["-map", "0:a:0", "-vn", "-c:a", "aac", "-b:a", "96k", "-ac", "1"]
        cmd = base + codec + ["-map_metadata", "-1", "-map_chapters", "-1", "-movflags", "+faststart",
                              "-fflags", "+bitexact", "-flags:a", "+bitexact", "-f", "mp4", dst]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=90)
        except subprocess.TimeoutExpired:
            raise BadVideo("That recording took too long to process. Please try a shorter one.")
        if r.returncode != 0 or not os.path.exists(dst) or os.path.getsize(dst) < 100:
            raise BadVideo("We couldn't use that recording. Please try again.")
        try:
            duration, has_v, has_a = _probe(dst)
        except Exception:
            raise BadVideo("We couldn't use that recording. Please try again.")
        if duration < 0.3:
            raise BadVideo("That recording was empty. Please try again.")
        if duration > max_seconds + 0.5:
            raise BadVideo(f"Recordings can be up to {max_seconds} seconds.")
        if kind == "video" and not has_v:
            raise BadVideo("No picture was recorded. Please try again.")
        if not has_a and kind == "audio":
            raise BadVideo("No sound was recorded. Please check your microphone and try again.")
        with open(dst, "rb") as f:
            return f.read(), duration
