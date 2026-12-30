import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("athlete sends a timed motion packet and only the selected coach can reply", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "khelsetu-test-"));
  const path = join(dir, "test.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  process.env.DEMO_DB = path;
  process.env.KHELSETU_DEMO = "true";
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const { GET, POST } = await import("../app/api/route");
  function call(token: string, body?: unknown, compact = false) {
    const req = new Request("http://localhost/api", {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "X-KhelSetu-View": compact ? "summary" : "full",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return body ? POST(req) : GET(req);
  }
  assert.equal((await call("missing")).status, 401);
  const packet = Buffer.alloc(12 + 169 * 2);
  packet.write("ONOA");
  packet[4] = 1;
  packet[5] = 15;
  packet.writeUInt16LE(640, 6);
  packet.writeUInt16LE(480, 8);
  packet.writeUInt16LE(2, 10);
  packet.writeUInt32LE(67, 181);
  const submit = {
    id: "abc",
    type: "submit",
    coach: "neha",
    consent: true,
    distance: 161,
    packet: packet.toString("base64"),
  };
  const review = {
    type: "review",
    id: "abc",
    job: "abc",
    athlete: "asha",
    time: 67,
    note: "Show the landing",
    retry: false,
  };
  for (let i = 0; i < 2; i++)
    assert.equal((await (await call("asha", submit)).json()).credits, 2);
  assert.equal((await call("asha", { ...submit, distance: 179 })).status, 409);
  assert.equal((await (await call("kabir")).json()).jobs.length, 0);
  assert.equal((await call("kabir", review)).status, 409);
  assert.equal((await call("neha", { ...review, time: 68 })).status, 409);
  assert.equal((await call("neha", review)).status, 200);
  const mobile = await (await call("asha", undefined, true)).json();
  assert.equal(
    mobile.jobs.find((j: { id: string }) => j.id === "abc").attempts[0].packet,
    undefined,
  );
  const result = await (await call("asha")).json();
  assert.equal(
    result.jobs.find((j: { id: string }) => j.id === "abc").attempts[0].packet,
    submit.packet,
  );
  assert.equal(
    result.jobs.find((j: { id: string }) => j.id === "abc").attempts[0].review
      .note,
    review.note,
  );
});
