"use client";
import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { Attempt } from "../lib/domain";
type Point = [number, number] | null;
const lines = [
  [7, 11],
  [8, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 32],
];
function decode(s: string) {
  const raw = Uint8Array.from(atob(s), (v) => v.charCodeAt(0)),
    d = new DataView(raw.buffer);
  const u = (i: number) => d.getUint16(i, true);
  const aspect = u(6) / u(8),
    w = Math.min(480, 240 * aspect),
    h = w / aspect;
  return Array.from({ length: u(10) }, (_, i) => {
    const start = 12 + 169 * i;
    return {
      time: d.getUint32(start, true),
      points: Array.from({ length: 33 }, (_, k): Point => {
        const j = start + 4 + 5 * k;
        return raw[j + 4] < 128
          ? null
          : [
              (480 - w) / 2 + (w * u(j)) / 65535,
              (240 - h) / 2 + (h * u(j + 2)) / 65535,
            ];
      }),
    };
  });
}
function illustration(ms: number) {
  const phase = Math.min(1, Math.max(0, (ms - 2400) / 620));
  const bend =
    Math.max(0, 1 - Math.abs(ms - 2080) / 320) +
    Math.max(0, 1 - Math.abs(ms - 3100) / 460);
  const x = 130 + 215 * phase,
    y = 202 - 78 * Math.sin(Math.PI * phase);
  const a =
    Math.min(1, Math.max(0, (ms - 2070) / 320)) *
    Math.min(1, Math.max(0, (3450 - ms) / 500));
  const p: Point[] = Array(33).fill(null);
  for (const k of [0, 1]) {
    const off = k * 9;
    p[7 + k] = [x + off + 15, y - 132 + 43 * bend];
    p[11 + k] = [x + off + 8, y - 110 + 38 * bend];
    p[13 + k] = [x + off + 9 - 23 * bend + 27 * a, y - 80 + 34 * bend - 40 * a];
    p[15 + k] = [x + off + 10 - 50 * bend + 46 * a, y - 52 + 5 * bend - 88 * a];
    p[23 + k] = [x + off - 14 * bend, y - 61 + 25 * bend];
    p[25 + k] = [x + off + 15 * bend + 16 * Math.sin(Math.PI * phase), y - 32];
    p[27 + k] = [x + off, y];
    p[31 + k] = [x + off + 14, y + 3];
  }
  return p;
}
export function Replay({
  attempt,
  time,
  setTime,
}: {
  attempt: Attempt;
  time: number;
  setTime: (t: number) => void;
}) {
  const frames = useMemo(
    () => (attempt.packet ? decode(attempt.packet) : []),
    [attempt.packet],
  );
  const end = frames.at(-1)?.time ?? 6000;
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => {
      if (time >= end) setPlay(false);
      else setTime(Math.min(end, time + 50));
    }, 50);
    return () => clearTimeout(id);
  }, [time, play, end, setTime]);
  const points = frames.length
    ? (frames.find((f) => f.time >= time) ?? frames[frames.length - 1]).points
    : illustration(time);
  if (!attempt.packet && !attempt.sample)
    return <p>Tape measurement only. No replay attached.</p>;
  return (
    <div className="player">
      <small>
        {attempt.sample
          ? "Illustrative motion · Demo"
          : "Motion replay · " + frames.length + " frames"}
      </small>
      <svg viewBox="0 0 480 240" aria-label="Pose replay">
        <path d="M20 209H460" stroke="#537973" />
        {lines.map(([a, b]) => {
          const p = points[a],
            q = points[b];
          return p && q ? (
            <line
              key={a + "-" + b}
              x1={p[0]}
              y1={p[1]}
              x2={q[0]}
              y2={q[1]}
              stroke={b % 2 ? "#d3f986" : "#6ac3ad"}
              strokeWidth={5}
              strokeLinecap="round"
            />
          ) : null;
        })}
        {points.map((p, i) =>
          p && i >= 7 ? (
            <circle key={i} cx={p[0]} cy={p[1]} r={3} fill="white" />
          ) : null,
        )}
      </svg>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={play ? "Pause" : "Play"}
          onClick={() => {
            if (time >= end) setTime(0);
            setPlay(!play);
          }}
        >
          {play ? <Pause /> : <Play />}
        </button>
        <input
          type="range"
          aria-label="Review timestamp"
          min="0"
          max={end}
          value={time}
          onChange={(e) => {
            setPlay(false);
            setTime(+e.target.value);
          }}
        />
        {(time / 1000).toFixed(2)}s
      </div>
    </div>
  );
}
