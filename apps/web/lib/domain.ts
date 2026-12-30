import { z } from "zod";

export type Profile = {
  id: string;
  name: string;
  role: "athlete" | "coach";
  location: string;
  languages: string;
  fee: number;
};
export type Attempt = {
  id: string;
  created: string;
  distance: number;
  packet?: string;
  sample?: boolean;
  review?: { note: string; time: number; retry: boolean; created: string };
};
export type Job = {
  id: string;
  coach: string;
  athlete: string;
  name: string;
  attempts: Attempt[];
};
export type RecordBook = { jobs: Job[]; credits: number };
export type Dashboard = {
  profile: Profile;
  coaches: Profile[];
  jobs: Job[];
  credits: number;
  demo: boolean;
};
export const emptyBook = (): RecordBook => ({ jobs: [], credits: 3 });
export const latest = (job: Job) => job.attempts[job.attempts.length - 1];
export function status(job: Job) {
  if (!latest(job).review) return "In review";
  if (latest(job).review?.retry) return "Retake";
  return job.attempts.filter((a) => a.review && !a.review.retry).length >= 2
    ? "Complete"
    : "Follow-up";
}

const key = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const action = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("submit"),
    id: key,
    coach: key,
    job: key.optional(),
    distance: z.number().int().min(1).max(500),
    packet: z.string().max(90000).optional(),
    consent: z.literal(true),
  }),
  z.object({
    type: z.literal("review"),
    athlete: key,
    job: key,
    id: key,
    note: z.string().trim().min(3).max(1200),
    retry: z.boolean(),
    time: z.number().int().min(0).max(15000),
  }),
]);
export type Action = z.infer<typeof action>;
export function validatePacket(encoded: string) {
  const bytes = Buffer.from(encoded, "base64");
  if (
    bytes.length < 181 ||
    bytes.toString("base64") !== encoded ||
    bytes.toString("latin1", 0, 4) !== "ONOA" ||
    bytes[4] !== 1 ||
    !bytes[5] ||
    !bytes.readUInt16LE(6) ||
    !bytes.readUInt16LE(8) ||
    bytes.readUInt16LE(10) * 169 + 12 !== bytes.length
  )
    throw new Error("Invalid motion file");
  let last = -1;
  for (let offset = 12; offset < bytes.length; offset += 169) {
    const t = bytes.readUInt32LE(offset);
    if (t <= last || t > 15000) throw new Error("Invalid frame times");
    last = t;
  }
  return last;
}
export function change(
  book: RecordBook,
  actor: Profile,
  input: Action,
  coaches: Profile[],
) {
  const next = structuredClone(book);
  const job = next.jobs.find((j) => j.id === input.job);
  if (input.type === "submit") {
    if (actor.role !== "athlete" || !coaches.some((c) => c.id === input.coach))
      throw new Error("Select an approved coach");
    const existing = next.jobs.find((j) =>
      j.attempts.some((a) => a.id === input.id),
    );
    if (existing) {
      const attempt = existing.attempts.find((a) => a.id === input.id)!;
      if (
        existing.id !== (input.job ?? input.id) ||
        existing.coach !== input.coach ||
        attempt.distance !== input.distance ||
        attempt.packet !== input.packet
      )
        throw new Error("Attempt already exists with different data");
      return book;
    }
    if (!input.job && next.jobs.some((j) => j.id === input.id))
      throw new Error("Attempt already exists");
    if (input.packet !== undefined) validatePacket(input.packet);
    const attempt = {
      id: input.id,
      created: new Date().toISOString(),
      distance: input.distance,
      ...(input.packet ? { packet: input.packet } : {}),
    };
    if (input.job) {
      if (
        !job ||
        job.coach !== input.coach ||
        job.athlete !== actor.id ||
        !["Follow-up", "Retake"].includes(status(job))
      )
        throw new Error("This review is no longer awaiting a jump");
      job.attempts.push(attempt);
    } else {
      if (!next.credits) throw new Error("No credits remaining");
      next.credits--;
      next.jobs.unshift({
        id: input.id,
        athlete: actor.id,
        name: actor.name,
        coach: input.coach,
        attempts: [attempt],
      });
    }
  } else {
    if (
      actor.role !== "coach" ||
      !job ||
      job.coach !== actor.id ||
      job.athlete !== input.athlete
    )
      throw new Error("Review unavailable");
    const last = latest(job);
    if (last.id !== input.id || last.review)
      throw new Error("Attempt already reviewed or replaced");
    if (
      input.time >
      (last.packet ? validatePacket(last.packet) : last.sample ? 6000 : 0)
    )
      throw new Error("Timestamp outside replay");
    last.review = {
      note: input.note,
      retry: input.retry,
      time: input.time,
      created: new Date().toISOString(),
    };
  }
  return next;
}
