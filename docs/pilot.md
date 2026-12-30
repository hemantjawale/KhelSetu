# Pilot operations

## Configure a private Supabase project

1. Apply [001_pilot.sql](../supabase/migrations/001_pilot.sql) once to an empty Supabase project. The API runs on a trusted Next.js server. Row-level security is enabled with no direct client access to the tables.
2. Create confirmed email/password users through Supabase Auth. Create matching profiles as an administrator. Use each user's actual UUID in place of the example identifiers below.
3. Copy [the environment template](../apps/web/.env.example) to apps/web/.env.local. Supply the project URL and service role key to the server only. Leave demo mode disabled. Restart the server. The web and Android sign-in forms both use the same accounts. The mobile client accepts athletes only.
4. Test with separate athlete and coach accounts. Verify that a second coach cannot view or change another coach's jobs. Test sign-out, token expiry and deletion before any field use.

```sql
insert into public.profiles (id, role, name, location, languages, fee)
values
('11111111-1111-1111-1111-111111111111','athlete','Demo Athlete','Satara','Marathi',0),
('22222222-2222-2222-2222-222222222222','coach','Demo Coach','Pune','Marathi, English',350);
```

## Data path

GET /api returns the signed-in profile, coach directory, credits and allowed jobs. POST /api accepts login, submit and review. See [the schemas](../apps/web/lib/domain.ts) for request fields. The API verifies Supabase tokens and reads role assignments from profiles. Only the server holds the service key. Demo and hosted records are separate.

The pilot stores a versioned JSONB book per athlete. The book contains three starting credits and each job links a coach, the athlete and attempts. A conditional revision update prevents simultaneous writes from overwriting a newer review. Replaying the same submission ID and values is idempotent. A conflicting update returns HTTP 409. Refresh before trying again.

Motion packets are little-endian ONOA version 1, represented as base64 in JSON. They use a 12-byte header and 169 bytes per frame. Each frame includes a timestamp and 33 sets of x, y and visibility. A 90-frame packet is 15,222 bytes before base64 and HTTP overhead. The web player hides low-visibility landmarks. No original videos are uploaded. Android requests a summary with the X-KhelSetu-View header to avoid downloading previous packets. The web dashboard retrieves full jobs. Before scaling, split attempts and packets into separate records and load private packets on demand. Measure actual traffic before claiming bandwidth savings.

## Before collecting participant data

- Use only fictional test data in the unauthenticated demo. Arrange consent for capture, coach access and research separately. The in-app checkbox only covers sharing an attempt with a coach.
- Treat movement records as sensitive. Document retention, withdrawal and a named contact. Access to a phone or browser session can expose cached records. Do not use shared devices for this pilot. Add device-backed session protection, automatic expiry handling, server-side rate limits and review access logging before public deployment.
- Local check-ins remain on the device until cleared. An administrator can remove an athlete's hosted book by owner ID. Account deletion cascades to that athlete's book. Remove local app data separately when retiring a device. Coach feedback already delivered to athlete books needs a separate retention decision.
- Never add real data, credentials or trained private model outputs to Git. Use a separate private folder for recordings, reviews and experimental exports.
- Distance comes from the human measurement. The app does not decide eligibility, diagnose health conditions or certify any distance.
