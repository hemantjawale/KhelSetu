import { readFile } from "node:fs/promises";
import { z } from "zod";
import { database, provision } from "../lib/postgres";

async function setup() {
  const db = database();
  try {
    await db.query(
      await readFile("../../database/migrations/001_pilot.sql", "utf8"),
    );
    console.log("KhelSetu schema ready.");
    if (process.argv.length > 2) {
      const [role, email, name, location = "", languages = "", fee = "0"] =
        process.argv.slice(2);
      const profile = z
        .object({
          role: z.enum(["athlete", "coach"]),
          name: z.string().trim().min(1),
          location: z.string(),
          languages: z.string(),
          fee: z.coerce.number().int().nonnegative(),
        })
        .parse({ role, name, location, languages, fee });
      const secret = process.env.PILOT_PASSWORD;
      if (!secret || secret.length < 12 || secret.length > 256)
        throw Error("Invalid password length");
      await provision(db, profile, z.string().email().parse(email), secret);
      console.log("Pilot account created.");
    }
  } finally {
    await db.end();
  }
}
setup().catch(() => {
  console.error(
    "Setup failed. Check DATABASE_URL, schema permissions and any account details. Use a unique email and a 12–256 character PILOT_PASSWORD.",
  );
  process.exitCode = 1;
});
