import test from "node:test";
import assert from "node:assert/strict";
import {
  change,
  emptyBook,
  status,
  validatePacket,
  action,
} from "../lib/domain";
import { people } from "../lib/demo";
const [athlete, coach, other] = people;
const send = action.parse({
  type: "submit",
  coach: coach.id,
  distance: 156,
  id: "first",
  consent: true,
});
const review = {
  type: "review" as const,
  job: "first",
  id: "first",
  athlete: athlete.id,
  time: 0,
  retry: false,
  note: "Good follow-through",
};
test("offline retries and two reviews use one credit", () => {
  let b = change(emptyBook(), athlete, send, people);
  assert.equal(change(b, athlete, send, people), b);
  assert.throws(() => change(b, other, review, people));
  assert.throws(() => change(b, athlete, review, people));
  b = change(b, coach, { ...review, retry: true }, people);
  assert.equal(status(b.jobs[0]), "Retake");
  for (const id of ["second", "third"]) {
    b = change(b, athlete, action.parse({ ...send, id, job: "first" }), people);
    b = change(b, coach, { ...review, id }, people);
  }
  assert.equal(status(b.jobs[0]), "Complete");
  assert.equal(b.credits, 2);
  assert.throws(() =>
    change(
      b,
      athlete,
      action.parse({ ...send, id: "fourth", job: "first" }),
      people,
    ),
  );
});
test("rejects missing consent and bad packets", () => {
  assert.throws(() => action.parse({ ...send, consent: false }));
  assert.throws(() => validatePacket("QUFB"));
});
