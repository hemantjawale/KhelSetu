import { createClient } from "@supabase/supabase-js";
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
const url = process.env.SUPABASE_URL,
  secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demo =
  !url &&
  !secret &&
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
    if (!demo && (!url || !secret))
      return error(
        "Configure Supabase or explicitly enable local demo mode.",
        503,
      );
    const db = !demo
      ? createClient(url!, secret!, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
    if (body?.type === "login" && !db)
      return error("Select a demo profile instead.", 400);
    if (body?.type === "login" && db) {
      const credentials = z
        .object({ email: z.string().email(), password: z.string().min(1) })
        .parse(body);
      const { data, error: e } = await db.auth.signInWithPassword(credentials);
      return e || !data.session
        ? error("Sign-in failed", 401)
        : response({ token: data.session.access_token });
    }
    if (!token) return response({ demo, people: demo ? people : [] }, 401);
    const input = req.method === "POST" ? action.parse(body) : undefined;
    const compact = req.headers.get("X-KhelSetu-View") === "summary";
    if (!db) return local(token, input, compact);
    const {
      data: { user },
    } = await db.auth.getUser(token);
    if (!user) return error("Sign in again", 401);
    const { data: profile } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single<Profile>();
    if (!profile)
      return error("Contact the pilot administrator for access", 403);
    const { data: coaches, error: ce } = await db
      .from("profiles")
      .select("*")
      .eq("role", "coach")
      .returns<Profile[]>();
    if (ce) return error("Directory unavailable", 503);
    const owner = input?.type === "review" ? input.athlete : profile.id;
    if (input && (input.type === "review") !== (profile.role === "coach"))
      return error("Action unavailable", 403);
    if (input || profile.role === "athlete") {
      const { data: row, error: re } = await db
        .from("books")
        .select("book,revision")
        .eq("owner", owner)
        .maybeSingle();
      if (re) return error("Record unavailable", 503);
      let book: RecordBook = row?.book ?? emptyBook();
      if (input) {
        const updated = change(book, profile, input, coaches);
        if (updated !== book) {
          const table = db.from("books");
          const query = row
            ? table
                .update({ book: updated, revision: row.revision + 1 })
                .eq("owner", owner)
                .eq("revision", row.revision)
            : table.insert({ owner, book: updated });
          const result = await query.select("owner").maybeSingle();
          if (!result.data)
            return error("Record changed. Refresh and retry.", 409);
          book = updated;
        }
      }
      if (profile.role === "athlete")
        return response(dashboard(profile, coaches, [book], compact));
    }
    const { data: rows, error: be } = await db
      .from("books")
      .select("book")
      .contains("book", { jobs: [{ coach: profile.id }] });
    return be
      ? error("Cannot load reviews", 503)
      : response(
          dashboard(
            profile,
            coaches,
            rows.map((r) => r.book),
          ),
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
