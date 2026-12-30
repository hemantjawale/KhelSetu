# Pilot operations

## Configure Neon PostgreSQL

1. Use a fresh Neon database or branch. Copy its pooled PostgreSQL URL from the [Neon Connect dialog](https://neon.com/docs/connect/connect-from-any-app). Keep the TLS options that Neon supplies.
2. In apps/web, run `npm ci` and copy [.env.example](../apps/web/.env.example) to .env.local. Set DATABASE_URL there. Keep this credential on the server, out of Git, Android and browser code. Leave KHELSETU_DEMO disabled. A configured URL always takes precedence.
3. From apps/web run `npm run db:setup` to apply [001_pilot.sql](../database/migrations/001_pilot.sql). It creates the khelsetu schema and can be rerun. Use the same database role for setup and the pilot server, or grant the server role schema usage and appropriate table permissions.
4. Create pilot accounts in PowerShell using the commands below. Enter a different 12–256 character password per account. The setup script inserts a profile and login together. Reusing an email fails without overwriting data. Use PowerShell 7 for masked input.

```powershell
try {
  $env:PILOT_PASSWORD = Read-Host "Athlete password" -MaskInput
  npm run db:setup -- athlete athlete@example.org "Asha Patil" Satara "Marathi, Hindi"
  $env:PILOT_PASSWORD = Read-Host "Coach password" -MaskInput
  npm run db:setup -- coach coach@example.org "Arjun Deshmukh" Pune "Marathi, Hindi" 350
} finally {
  Remove-Item Env:PILOT_PASSWORD -ErrorAction SilentlyContinue
}
```

5. Restart the web server and sign in with the new accounts. Local fictional records stay separate. Sessions last 24 hours. Sign in again after expiry. Sign-out clears the local credential. Administrators can revoke sessions by deleting the relevant rows in khelsetu.sessions. Delete the profile to cascade removal to credentials, sessions and the athlete's book.

The web tests run the SQL against in-memory PostgreSQL via PGlite. They never use your live database. Before exposing this pilot publicly, add login rate limiting, session revocation on sign-out and an account recovery process.

## Data path

GET /api returns the signed-in profile, coach directory, credits and allowed jobs. POST /api accepts login, submit and review. See [the schemas](../apps/web/lib/domain.ts) for request fields. The API verifies passwords with scrypt, issues random bearer tokens, stores only their SHA-256 digests and reads roles from PostgreSQL profiles. Demo and hosted records are separate.

The pilot stores a versioned JSONB book per athlete. The book contains three starting credits and each job links a coach, the athlete and attempts. A conditional revision update prevents simultaneous writes from overwriting a newer review. Replaying the same submission ID and values is idempotent. A conflicting update returns HTTP 409. Refresh before trying again.

Motion packets are little-endian ONOA version 1, represented as base64 in JSON. They use a 12-byte header and 169 bytes per frame. Each frame includes a timestamp and 33 sets of x, y and visibility. A 90-frame packet is 15,222 bytes before base64 and HTTP overhead. The web player hides low-visibility landmarks. No original videos are uploaded. Android requests a summary with the X-KhelSetu-View header to avoid downloading previous packets. The web dashboard retrieves full jobs. Before scaling, split attempts and packets into separate records and load private packets on demand. Measure actual traffic before claiming bandwidth savings.

## Before collecting participant data

- Use only fictional test data in the unauthenticated demo. Arrange consent for capture, coach access and research separately. The in-app checkbox only covers sharing an attempt with a coach.
- Treat movement records as sensitive. Document retention, withdrawal and a named contact. Access to a phone or browser session can expose cached records. Do not use shared devices for this pilot. Add device-backed session protection, automatic expiry handling, server-side rate limits and review access logging before public deployment.
- Local check-ins remain on the device until cleared. An administrator can remove an athlete's hosted book by owner ID. Profile deletion cascades to that athlete's book. Remove local app data separately when retiring a device. Coach feedback already delivered to athlete books needs a separate retention decision.
- Never add real data, credentials or trained private model outputs to Git. Use a separate private folder for recordings, reviews and experimental exports.
- Distance comes from the human measurement. The app does not decide eligibility, diagnose health conditions or certify any distance.
