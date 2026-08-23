# CHỌNAI — Local Run Guide

CHỌNAI is a Vietnamese family/AI-assistant app: a NestJS + PostgreSQL + Redis
backend, two Next.js frontends (User Web, Admin Web), and a Flutter mobile
app (Android/iOS/Web). This guide gets the full product running locally —
no Docker or cloud required.

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL 16 (a portable/standalone install is fine — see below)
- Redis (a portable Windows build is fine — see below)
- Flutter SDK (stable channel) — only needed for the mobile app
- For Android: Android Studio/SDK + an emulator or device
- For iOS: macOS + Xcode (not possible on Windows/Linux)

This project was developed and is documented against a **Windows machine
without Docker**, using standalone portable Postgres/Redis binaries rather
than OS services or containers. If your machine has a working Docker setup,
you can use `postgres:16-alpine` / `redis:7-alpine` on the default ports
instead — adjust `DATABASE_PORT`/`REDIS_PORT` in `apps/api/.env` accordingly.

## 1. Database and cache

Start Postgres 16 and Redis however your machine has them installed. This
project's own local setup uses:

- Postgres 16, portable install, data directory outside the repo, listening
  on **port 5433** (not the OS default 5432)
- Redis (portable Windows build), listening on the default **port 6379**

Create the database and app user once:

```sql
CREATE DATABASE chonai_dev;
CREATE USER chonai_app WITH PASSWORD 'your_own_password';
GRANT ALL PRIVILEGES ON DATABASE chonai_dev TO chonai_app;
```

## 2. Backend setup

```bash
cd apps/api
npm install
cp .env.example .env
```

Edit `.env`:
- Set `DATABASE_PASSWORD` to the password you created above.
- Set `DATABASE_PORT` to match your actual Postgres port.
- `OPENAI_API_KEY` is optional — without it the AI Gateway boots fine and
  every LLM call degrades gracefully to a 502 instead of crashing. With a
  real key (OpenAI or an OpenAI-compatible endpoint like DeepSeek via
  `OPENAI_BASE_URL`), the AI chat, memory extraction, and business advisor
  features work with a real model.

Run migrations, then seed demonstration data:

```bash
npm run migration:run
npm run seed
```

`npm run seed` is idempotent — safe to re-run. It creates a demo family
(Minh/Linh/Bin), tasks, a calendar event, a checklist, a shopping list, a
product catalog with price history, Deal Radar watchlist items (one already
past its target price, one still watching), a price alert, an AI
conversation, AI Memory entries across all categories, user preferences, a
notification, a demo business lead, and 3 admin accounts. It never seeds
`audit_logs` — that table only ever reflects genuinely real actions taken
through the product.

**To reset local demo data**: drop and recreate `chonai_dev`, run
`npm run migration:run` then `npm run seed` again.

Start the backend:

```bash
npm run start:dev
```

Or from the repo root: `npm run dev:api`. The API listens on **port 3000**.
Health check: `curl http://localhost:3000/health`.

The price-check pipeline (watchlist → price-check → alert → notification)
runs automatically once the backend is up — see
`apps/api/src/deal-radar/queue/price-check.scheduler.ts`. It ticks every
`PRICE_CHECK_INTERVAL_SECONDS` (default 60s in `.env.example`) and also runs
once immediately on boot, so a fresh seed's already-past-target watchlist
item will flip to `target_reached` and produce a real notification within
seconds of starting the backend.

## 3. User Web

```bash
cd apps/web
npm install
cp .env.example .env
npm run dev
```

Or `npm run dev:web` from the repo root. Runs on **port 3002** (the `-p
3002` flag is baked into the `dev`/`start` scripts — do not run this
alongside the API on the same port). Open http://localhost:3002.

## 4. Admin Web

```bash
cd apps/admin
npm install
cp .env.example .env
npm run dev
```

Or `npm run dev:admin` from the repo root. Runs on **port 3001**. Open
http://localhost:3001/login.

Seeded admin accounts (all password `chonai-dev-password`):
- `admin@chonai.dev` — PLATFORM_ADMIN
- `support@chonai.dev` — PLATFORM_SUPPORT
- `viewer@chonai.dev` — PLATFORM_VIEWER

(All three currently have identical read access to every Admin screen — the
three roles exist in the schema/JWT but no route in `admin.controller.ts`
requires more than `PLATFORM_VIEWER` yet.)

## 5. Logging in (User Web / Mobile)

Auth is phone + OTP, no passwords. Seeded demo users:

| Phone | Name | Role |
|---|---|---|
| `+84900000001` | Minh | Family Owner |
| `+84900000002` | Linh | Family Admin |
| `+84900000003` | Bin | Family Member |

There is no SMS gateway in local dev — the OTP code is written to Redis
under `auth:otp:<phone>` with a TTL. To read it locally:

```bash
redis-cli -p 6379 GET "auth:otp:+84900000001"
```

## 6. Mobile — Android

```bash
cd apps/mobile
flutter pub get
flutter doctor          # confirm the Android toolchain is green
flutter devices         # confirm an emulator/device is attached
```

The Android emulator's `localhost` refers to the emulator itself, not your
host machine, so the API base URL must be overridden:

```bash
flutter run -d <device-id> --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

(Physical device: use `--dart-define=API_BASE_URL=http://YOUR_HOST_LAN_IP:3000/api/v1`
instead — `10.0.2.2` only works for the emulator.) Cleartext HTTP to
`10.0.2.2`/`localhost`/`127.0.0.1` is explicitly allow-listed in
`android/app/src/main/res/xml/network_security_config.xml` for local dev
only; do not extend this allow-list for a real distribution build.

To build a release APK instead of running directly:

```bash
flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

**Known local-machine caveat (this development machine only):** on the
machine this project was built on, `flutter run`/`flutter build apk` fails
during the Gradle build with `IOException: Unable to establish loopback
connection` (`SocketException: Invalid argument: connect`), reproduced with
a standalone 4-line Java `Selector.open()` test completely independent of
Gradle/Flutter/this codebase. This is a host-level Windows Java networking
issue (Java's NIO implementation failing to open a local AF_UNIX loopback
socket — likely blocked by security software or a Group Policy), not a
CHỌNAI code or configuration problem. Everything short of the actual
build/run is verified clean on that machine: `flutter doctor` fully green,
`flutter analyze` (0 issues), `flutter test` (all pass), `flutter build web`
(compiles clean), Android SDK/emulator fully installed and recognized by
Flutter. If you hit the same error, check Windows Defender Firewall /
antivirus rules for `java.exe`, or try from an elevated terminal; otherwise
this should just work.

## 7. Mobile — iOS

Requires macOS + Xcode — not possible on Windows/Linux. The iOS platform
project (`apps/mobile/ios/`) is already scaffolded and statically correct
(local-network ATS exception configured, API base URL override supported
via the same `--dart-define` mechanism). On a Mac:

```bash
cd apps/mobile
flutter pub get
open ios/Runner.xcworkspace   # first-time Xcode signing setup, if needed
flutter run -d <ios-simulator-or-device-id> --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

The iOS Simulator can reach the host machine's `localhost` directly (no
`10.0.2.2`-style alias needed). A physical iOS device needs the same
`YOUR_HOST_LAN_IP` override as a physical Android device.

## 8. Mobile — Web (no emulator required)

The fastest way to see the mobile app without any device/emulator setup:

```bash
cd apps/mobile
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

## Regression checks

```bash
# Backend
cd apps/api && npm run lint && npx tsc --noEmit && npm test && npm run test:e2e

# User Web / Admin Web
cd apps/web && npm run lint && npm run build
cd apps/admin && npm run lint && npm run build

# Mobile
cd apps/mobile && flutter analyze && flutter test && flutter build web
```
