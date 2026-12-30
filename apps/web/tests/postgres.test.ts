import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  provision,
  login,
  identify,
  getCoaches,
  saveBook,
  getBook,
  assignedBooks,
} from "../lib/postgres";
import { change, emptyBook } from "../lib/domain";

test("Postgres migration, authentication, assignments, optimistic revisions and expiry", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(
    "../../database/migrations/001_pilot.sql",
    "utf8",
  );
  await db.exec(schema);
  await db.exec(schema);
  const password = "pilot-test-password";
  for (const role of ["athlete", "coach"] as const) {
    await provision(
      db,
      { role, name: role, location: "Pune", languages: "Marathi", fee: 0 },
      role + "@example.test",
      password,
    );
  }
  assert.equal(await login(db, "athlete@example.test", "wrong"), null);
  const token = await login(db, "Athlete@example.test", password);
  assert.ok(token);
  const athlete = await identify(db, token);
  assert.ok(athlete);
  const coaches = await getCoaches(db);
  assert.equal(coaches.length, 1);
  const book = change(
    emptyBook(),
    athlete,
    {
      id: "test",
      type: "submit",
      consent: true,
      coach: coaches[0].id,
      distance: 167,
    },
    coaches,
  );
  assert.ok(await saveBook(db, athlete.id, book));
  assert.equal(await saveBook(db, athlete.id, book), false);
  assert.deepEqual(await assignedBooks(db, coaches[0].id), [book]);
  assert.deepEqual(await assignedBooks(db, athlete.id), []);
  const row = await getBook(db, athlete.id);
  assert.ok(row);
  assert.ok(await saveBook(db, athlete.id, book, row.revision));
  assert.equal(await saveBook(db, athlete.id, book, row.revision), false);
  await db.exec(
    "update khelsetu.sessions set expires_at=now()-interval '1 day'",
  );
  assert.equal(await identify(db, token), undefined);
});
