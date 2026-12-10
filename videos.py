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
