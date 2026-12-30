"""One Nation, One Athlete | offline motion transport experiment.

Run with Python 3.10+ using 'python motion_packet.py'. No packages required.
The built-in example is synthetic. This is a codec, not a trained model.

To connect a MediaPipe recording, pass encode() an iterable of
(milliseconds_from_start, [(x, y, visibility), ...]) pairs. Keep 33 slots in
MediaPipe order, using None for a missing joint. Supply image dimensions
after orientation correction. Use a single person and a fixed view.
"""

import math
import struct


HEADER = struct.Struct("<4sBBHHH")  # magic, version, nominal fps, width, height, frame count
STAMP = struct.Struct("<I")  # milliseconds since start
JOINT = struct.Struct("<HHB")  # normalized x and y, visibility; zero means unavailable
N = 33
FRAME_BYTES = STAMP.size + N * JOINT.size


def encode(frames, *, fps, width, height):
    """Pack a short pose trace. Missing or off-frame points stay unavailable."""
    if not (1 <= fps <= 255 and 1 <= width <= 65535 and 1 <= height <= 65535):
        raise ValueError("Invalid frame rate or dimensions")
    body = bytearray()
    previous = -1
    count = 0
    for stamp, points in frames:
        if not isinstance(stamp, int) or not previous < stamp <= 0xffffffff:
            raise ValueError("Expected increasing nonnegative integer millisecond timestamps")
        if len(points) != N or count >= 65535:
            raise ValueError("Expected 33 points per frame and at most 65535 frames")
        body.extend(STAMP.pack(stamp))
        for point in points:
            if point is None:
                body.extend(JOINT.pack(0, 0, 0))
                continue
            x, y, visibility = point
            if not (0 <= x <= 1 and 0 <= y <= 1 and 0 < visibility <= 1):
                body.extend(JOINT.pack(0, 0, 0))
                continue
            body.extend(JOINT.pack(round(x * 65535), round(y * 65535),
                                   max(1, round(visibility * 255))))
        count += 1
        previous = stamp
    if not count:
        raise ValueError("Empty trace")
    return HEADER.pack(b"ONOA", 1, fps, width, height, count) + body


def decode(packet):
    """Return metadata and a list of (timestamp_ms, points) pairs."""
    if len(packet) < HEADER.size:
        raise ValueError("Truncated header")
    magic, version, fps, width, height, count = HEADER.unpack_from(packet)
    if magic != b"ONOA" or version != 1 or not all((fps, width, height, count)):
        raise ValueError("Invalid header")
    if len(packet) != HEADER.size + count * FRAME_BYTES:
        raise ValueError("Length does not match frame count")
    pos = HEADER.size
    frames = []
    for _ in range(count):
        stamp, = STAMP.unpack_from(packet, pos)
        if frames and stamp <= frames[-1][0]:
            raise ValueError("Timestamps must increase")
        pos += STAMP.size
        points = []
        for _ in range(N):
            x, y, v = JOINT.unpack_from(packet, pos)
            points.append((x / 65535, y / 65535, v / 255) if v else None)
            pos += JOINT.size
        frames.append((stamp, points))
    return {"fps": fps, "width": width, "height": height}, frames


def demo():
    print("Synthetic 6-second traces. Packet bytes exclude network overhead.")
    for fps in (15, 30):
        # Moving test points for checking precision, not a jump or human recording.
        frames = [(round(1000 * i / fps),
                   [(0.3 + 0.2 * math.sin(i / fps + j), (j + 1) / 34, 0.95)
                    for j in range(N)]) for i in range(6 * fps)]
        frames[0][1][15] = None
        frames[1][1][15] = (1.2, 0.5, 1.0)
        packet = encode(frames, fps=fps, width=1280, height=720)
        info, decoded = decode(packet)
        assert info == dict(fps=fps, width=1280, height=720)
        assert decoded[0][1][15] is None and decoded[1][1][15] is None
        assert len(packet) == {15: 15222, 30: 30432}[fps]
        for (t, src), (t2, dst) in zip(frames, decoded, strict=True):
            assert t == t2
            for j, (a, b) in enumerate(zip(src, dst, strict=True)):
                if j == 15 and t <= frames[1][0]:
                    continue
                assert abs(a[0] - b[0]) <= 0.5 / 65535 + 1e-12
                assert abs(a[1] - b[1]) <= 0.5 / 65535 + 1e-12
                assert abs(a[2] - b[2]) <= 0.5 / 255 + 1e-12
        for broken in (packet[:8], packet[:-1], b"BAD!" + packet[4:]):
            try:
                decode(broken)
            except ValueError:
                continue
            raise AssertionError("Invalid packet accepted")
        print(f"{fps} fps | {len(decoded)} frames | {len(packet):,} bytes | round trip passed")


if __name__ == "__main__":
    demo()
