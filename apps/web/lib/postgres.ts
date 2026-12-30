import { Pool } from "pg";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import type { Profile, RecordBook } from "./domain";

type Database = {
  query(
    sql: string,
    args?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
};
let pool: Pool | undefined;
export function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw Error("Set DATABASE_URL in apps/web/.env.local");
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 15000,
      enableChannelBinding: true,
    });
    pool.on("error", () => console.error("Idle PostgreSQL connection closed"));
  }
  return pool;
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
export async function provision(
  db: Database,
  profile: Omit<Profile, "id">,
  email: string,
  password: string,
) {
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt);
  await db.query(
    `with p as (
    insert into khelsetu.profiles (role,name,location,languages,fee) values ($1,$2,$3,$4,$5)
    returning id
  ) insert into khelsetu.accounts(user_id,email,salt,password_hash)
    select id,$6,$7,$8 from p`,
    [
      profile.role,
      profile.name,
      profile.location,
      profile.languages,
      profile.fee,
      email.trim().toLowerCase(),
      salt,
      hash.toString("hex"),
    ],
  );
}
export async function login(db: Database, email: string, password: string) {
  const {
    rows: [account],
  } = await db.query(
    "select user_id,salt,password_hash from khelsetu.accounts where email=$1",
    [email.trim().toLowerCase()],
  );
  const actual = await derive(
    password,
    String(account?.salt ?? "0".repeat(32)),
  );
  if (
    !account ||
    !timingSafeEqual(actual, Buffer.from(String(account.password_hash), "hex"))
  )
    return null;
  const token = randomBytes(32).toString("hex");
  await db.query("delete from khelsetu.sessions where expires_at <= now()");
  await db.query(
    "insert into khelsetu.sessions (token_hash,user_id) values ($1,$2)",
    [digest(token), account.user_id],
  );
  return token;
}
export async function identify(db: Database, token: string) {
  const { rows } = await db.query(
    `select p.* from khelsetu.profiles p join khelsetu.sessions s
    on s.user_id=p.id where s.token_hash=$1 and s.expires_at>now()`,
    [digest(token)],
  );
  return rows[0] as Profile | undefined;
}
export async function getCoaches(db: Database) {
  const result = await db.query(
    "select * from khelsetu.profiles where role='coach' order by name,id",
  );
  return result.rows as Profile[];
}
export async function getBook(db: Database, id: string) {
  const result = await db.query(
    "select book, revision from khelsetu.books where owner=$1",
    [id],
  );
  return result.rows[0] as
    { book: RecordBook; revision: string | number } | undefined;
}
export async function saveBook(
  db: Database,
  id: string,
  book: RecordBook,
  revision?: string | number,
) {
  const value = JSON.stringify(book);
  const result =
    revision === undefined
      ? await db.query(
          "insert into khelsetu.books(owner,book) values($1,$2) on conflict do nothing returning owner",
          [id, value],
        )
      : await db.query(
          "update khelsetu.books set book=$2,revision=revision+1 where owner=$1 and revision=$3 returning owner",
          [id, value, revision],
        );
  return result.rows.length === 1;
}
export async function assignedBooks(db: Database, id: string) {
  const result = await db.query(
    "select book from khelsetu.books where book @> $1::jsonb",
    [JSON.stringify({ jobs: [{ coach: id }] })],
  );
  return result.rows.map((row) => row.book as RecordBook);
}
