import {
  database,
  login,
  identify,
  getCoaches,
  getBook,
  saveBook,
  assignedBooks,
} from "../../lib/postgres";
import { DatabaseSync } from "node:sqlite";
import {
  action,
  change,
  emptyBook,
  type Profile,
  type RecordBook,
  type Dashboard,
} from "../../lib/domain";
import { people, seed } from "../../lib/demo";
import { z } from "zod";

export const runtime = "nodejs";
const url = process.env.DATABASE_URL;
const demo =
  !url &&
  (process.env.NODE_ENV !== "production" ||
    process.env.KHELSETU_DEMO === "true");
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const error = (message: string, status = 400) =>
  response({ error: message }, status);
function dashboard(
  profile: Profile,
  coaches: Profile[],
  books: RecordBook[],
  compact = false,
): Dashboard {
  return {
    profile,
    coaches,
    demo,
    credits: profile.role === "athlete" ? books[0].credits : 0,
    jobs: books
      .flatMap((b) => b.jobs)
      .filter((j) =>
        profile.role === "coach"
          ? j.coach === profile.id
          : j.athlete === profile.id,
      )
      .map((j) =>
        compact
          ? { ...j, attempts: j.attempts.map(({ packet, ...rest }) => rest) }
          : j,
      )
      .sort((a, b) =>
        b.attempts.at(-1)!.created.localeCompare(a.attempts.at(-1)!.created),
      ),
  };
}
function local(
  token: string,
  input: z.infer<typeof action> | undefined,
  compact: boolean,
) {
  const profile = people.find((p) => p.id === token);
  if (!profile) return error("Choose a demo profile", 401);
  const coaches = people.filter((p) => p.role === "coach");
  const db = new DatabaseSync(process.env.DEMO_DB || "khelsetu.sqlite");
  try {
    db.exec(
      "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS demo(id integer primary key, book text); BEGIN IMMEDIATE",
    );
    const row = db.prepare("select book from demo where id=1").get();
    let book: RecordBook = row ? JSON.parse(String(row.book)) : seed();
    if (input) book = change(book, profile, input, coaches);
    if (input || !row)
      db.prepare("insert or replace into demo values(1,?)").run(
        JSON.stringify(book),
      );
    db.exec("COMMIT");
    return response(dashboard(profile, coaches, [book], compact));
  } finally {
    db.close();
  }
}
async function handle(req: Request) {
  try {
    const token =
      req.headers.get("authorization")?.replace(/^Bearer /, "") || "";
    const body = req.method === "POST" ? await req.json() : null;
    if (!demo && !url)
      return error(
        "Configure Neon DATABASE_URL or explicitly enable local demo mode.",
        503,
      );
    const db = demo ? null : database();
    if (body?.type === "login" && !db)
      return error("Select a demo profile instead.", 400);
    if (body?.type === "login" && db) {
      const creds = z
        .object({
          email: z.string().trim().email(),
          password: z.string().min(1).max(256),
        })
        .parse(body);
      const session = await login(db, creds.email, creds.password);
      return session
        ? response({ token: session })
        : error("Sign-in failed", 401);
    }
    if (!token) return response({ demo, people: demo ? people : [] }, 401);
    const input = req.method === "POST" ? action.parse(body) : undefined;
    const compact = req.headers.get("X-KhelSetu-View") === "summary";
    if (!db) return local(token, input, compact);
    const profile = await identify(db, token);
    if (!profile) return error("Sign in again", 401);
    const coaches = await getCoaches(db);
    const owner =
      input?.type === "review"
        ? z.string().uuid().parse(input.athlete)
        : profile.id;
    if (input && (input.type === "review") !== (profile.role === "coach"))
      return error("Action unavailable", 403);
    if (input || profile.role === "athlete") {
      const row = await getBook(db, owner);
      let book: RecordBook = row?.book ?? emptyBook();
      if (input) {
        const updated = change(book, profile, input, coaches);
        if (updated !== book) {
          if (!(await saveBook(db, owner, updated, row?.revision)))
            return error("Record changed. Refresh and retry.", 409);
          book = updated;
        }
      }
      if (profile.role === "athlete")
        return response(dashboard(profile, coaches, [book], compact));
    }
    return response(
      dashboard(profile, coaches, await assignedBooks(db, profile.id)),
    );
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return error("Check your submission");
    const message = e instanceof Error ? e.message : "";
    if (
      /^(Invalid |Select |No credits|This review|Review unavailable|Attempt already|Timestamp outside)/.test(
        message,
      )
    )
      return error(message, 409);
    return error("Service unavailable", 503);
  }
}
export const GET = handle;
export const POST = handle;
