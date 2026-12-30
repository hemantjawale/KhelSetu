# KhelSetu

**One Nation, One Athlete** · A computer engineering pilot for remote athletics coaching.

An athlete logs a tape-measured standing broad jump, chooses a coach and can attach a compact motion replay. The coach reviews the attempt on the web, marks a point in the replay and sends feedback. A second attempt stays in the same job. One simulated credit covers both reviews, including requests for clearer recordings.

## Hosted database

KhelSetu uses Neon PostgreSQL through the Next.js API. Copy apps/web/.env.example to apps/web/.env.local, set DATABASE_URL to your Neon connection string and run `npm run db:setup` from apps/web after installing dependencies. Follow the [pilot guide](docs/pilot.md) to provision accounts. Android continues using Room for its offline queue.

## Try the local demo

Use Node.js 24 LTS or newer with npm. The API uses Node's built-in SQLite module. Run these commands from the repository root.

```sh
cd apps/web
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [the web dashboard](http://127.0.0.1:3000). With no `DATABASE_URL`, development mode uses fictional accounts and a local SQLite file. Keep the demo on loopback and use fictional data only. The demo profile switcher is intentionally unauthenticated.

1. Use **Asha Patil** to log a jump, select Arjun and agree to share the attempt. A tape reading alone is enough. Earlier demo jobs include clearly labelled illustrative motion.
2. Use the top-right account menu to switch to **Arjun Deshmukh**. Choose the new jump under Reviews. Leave feedback or request a clearer clip. With a motion file, scrub to an instant before sending.
3. Switch to Asha on the web or tap Refresh in the Android app. Open the review and add a follow-up. Review again as Arjun to complete the job.
4. Open **My passport** to inspect or print the self-reported history. Credits and displayed coach fees are illustrative. No payments occur.

To use a fresh local dataset, set DEMO_DB to a new SQLite file path before starting the server. For a production-mode build on your own machine, run npm run build and then set KHELSETU_DEMO=true for npm start -- --hostname 127.0.0.1. Never enable this flag on a public deployment.

## Run the Android athlete app

Open **apps/android** as the project in Android Studio. Install JDK 17, Android SDK Platform 36.1, the Android build tools and platform tools. Set ANDROID_HOME or use Android Studio's local.properties. Gradle downloads the pinned Google Pose Landmarker Lite model on the first build and checks its checksum. Internet is required for this initial setup.

```powershell
cd apps/android
.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest
.\gradlew.bat :app:installDebug
```

On Linux or macOS use ./gradlew. The default debug target is the host web server at http://10.0.2.2:3000 on an Android emulator. Tap **Try the demo as Asha**. For a USB-connected Android device, run adb reverse tcp:3000 tcp:3000 and build with the argument -PapiUrl=http://127.0.0.1:3000. A hosted server needs an HTTPS URL set with -PapiUrl=https://your-host.example. Release builds require a real server and accounts.

- Log a tape measurement. Optionally record a six-second side view or import a video under 80 MB. Only the first six seconds are processed. Keep one athlete, both feet and the relevant arm visible. The camera feature uses the rear camera.
- The app runs MediaPipe locally and samples at 15 frames/s. The current framing rule requires at least 8 frames and 65% coverage of one side's shoulder, wrist, ankle and toe. A failure prompts a clearer recording. It makes no judgement about talent or health.
- Only the packet travels with a submission. A temporary recording or import copy is removed after processing. Original imported media remains where it was. The first sign-in requires a connection. Afterwards Room queues jobs and WorkManager retries when connected. Keep the same account signed in or sign back in after token expiry. Tap Refresh for new coach notes.
- Wellbeing offers local mood and effort entries. Optional Health Connect access reads today's steps on demand when supported. Those values are excluded from coaching, ranking and server requests. Use only on personal test devices.

## Repository map

| Path | Responsibility |
| --- | --- |
| [apps/web](apps/web) | Next.js App Router, TypeScript, Tailwind CSS, Recharts, athlete and coach interfaces |
| [apps/web/app/api](apps/web/app/api) | Shared HTTP endpoint and persistence adapters |
| [apps/web/lib/domain.ts](apps/web/lib/domain.ts) | Review lifecycle, packet validation, permissions and credit rules |
| [apps/android](apps/android) | Kotlin, Compose, CameraX, MediaPipe, Room, WorkManager and Health Connect |
| [database/migrations](database/migrations) | Neon PostgreSQL tables for profiles, accounts, sessions and coaching records |
| [ml](ml/README.md) | Python packet codec, label template and grouped reliability experiment |
| [docs](docs) | Original proposal, archived research starter and pilot operations |

## Tests

On Windows, after installing npm and Python dependencies and stopping any server using the same build directory, run `./scripts/check.ps1` from PowerShell. To test the packaged MediaPipe runtime on a disposable emulator, use `./gradlew connectedDebugAndroidTest` in apps/android. That test passes a blank image through the real model and checks for zero poses. It does not establish accuracy on people.

```sh
cd apps/web
npm test
npm run typecheck
npm run build
cd ../../ml
python -m pip install -r requirements.txt
python motion_packet.py
python train_review.py --demo
```

The Python demo tests the training and export pipeline using synthetic examples. The Android app uses Google's pretrained model and an explicit visibility rule. A reliable custom classifier needs consented, independently labelled data, held-out evaluation and Android feature parity checks before deployment.

## Pilot scope

See [deployment and data handling](docs/pilot.md) for Neon setup and limits. This is a single-drill prototype. The passport is self-reported. Sponsorship funding, identity verification, automated technique coaching, voice messages and live payments remain future work. The [project proposal](docs/One-Nation-One-Athlete.pdf) describes the broader research plan.
