# معك · Ma'ak

Formerly called طوارئ بوضوح (Tawari Bi Wodouh). The folder, database and package keep that older name internally.

A smart emergency department communication platform by team 3asfourrr, built for ASUnite 2026.

> **Demonstration prototype.** Use fictional data only. It is not a medical device, it does not triage or diagnose, and it is not ready for production.

## What works today

- Staff sign-in with separate nurse and administrator roles
- Creating fictional visits with a public number (`ER-107`) and a private QR code
- Patient portal: the visit journey first, with stage, place, next step and call state; unread notifications; and the "My condition has changed" report
- Nurse dashboard: search, filters, reports, calling, stages, rooms, priority, history, QR renewal
- Simple screen for patients: one tap gives large text, pictures, high contrast and a voice
- Voice guidance in Arabic and English for status, reports and calls
- Waiting-room display (`/display`) with bilingual audio announcements
- Support for patients without phones: staff are told who has not opened the portal, and can call aloud from their device
- Arabic (default, right to left) and English
- Patient rating after a completed visit: 1 to 5, optional topic, no written comments
- Hospital map with written and spoken directions between 12 fictional places. It does not track anyone's location
- Connection status for patients: connected, reconnecting or offline, with the last successful update and a retry button
- Administrative assistant with fixed Arabic and English answers. It is not AI, runs on the phone, and sends medical questions to staff
- Management analytics and demo reset for administrators

**Not built yet:** the full landing page.

## Set up

You need Node.js 22 or newer and Docker Desktop (running).

```powershell
npm install
npm run setup
npm run db:up
npm run db:migrate
npm run db:seed
```

`npm run setup` creates `.env` with random passwords. **The demo usernames and passwords are at the bottom of `.env`.**

**Without Docker:** install PostgreSQL, create a database, put its address in `DATABASE_URL`, and skip `db:up`. Tests also need `TEST_DATABASE_URL`, with a user allowed to create databases.

## Run

For the demo, and for testing with phones (one address: port 3000):

```powershell
npm run build
npm run start
```

While coding (reloads automatically, port 5173):

```powershell
npm run dev
```

| Page | Address |
|---|---|
| Nurse dashboard | `/nurse` |
| Waiting-room display | `/display` |
| Administration | `/admin` |
| Patient portal | open by scanning a QR code |

## Using phones

1. Connect the laptop and phones to the same network. A phone hotspot is the safest choice at a venue.
2. Start the app. It prints the address used in QR codes.
3. Create a visit and scan the code.

If a phone cannot open the page:

- Open the printed address in the phone's browser. If that fails too, the network is blocking devices from each other, so use a hotspot.
- Allow Node.js through Windows Firewall when asked, for the network type you are on (public or private).
- If the wrong address is printed, set `APP_BASE_URL` in `.env`, for example `http://192.168.1.20:3000`, and restart.
- After changing networks, create a **new code** for open visits. Old codes contain the old address.

## Staff reminder time

A report that nobody has acknowledged is flagged to the nurse, and the patient is told to go to the nearest staff member, after `REPORT_REMINDER_SECONDS` in `.env` (default 120, allowed 10 to 3600). Restart the app after changing it.

This is a **demonstration setting that each hospital must review and approve**. It is not a clinical deadline or a safe waiting time, and it never changes a patient's priority or stage.

## Waiting-room display and voice

1. Open `/display` on the TV or monitor, or press **شاشة الانتظار** on the nurse dashboard.
2. Press **تفعيل النداء الصوتي** once. Browsers block sound until someone does. Repeat this after every page reload.
3. Press the full-screen button and turn off the computer's sleep and screen saver.

Voices come from each device. On Windows, add Arabic under Settings > Time & language > Speech. If a device has no Arabic voice, the display plays a chime only, and phones show a message asking the patient to go to staff. Your own recordings play first on phones when they exist: see `public/audio/README.md`, then run `npm run build`.

## Management analytics

`/admin` shows totals for **every visit in the database**, from the first registration until now. There is no date filter. The server calculates everything, and the page refreshes every 3 seconds. All of it is synthetic demonstration data and proves nothing about real hospitals.

| Number | How it is calculated |
|---|---|
| Total visits | All visits, at any stage |
| Waiting now | Visits whose current stage is "waiting" |
| Reports not acknowledged | Reports still in "submitted" |
| Average observed wait | Average of (call time − start of waiting), for visits that have both. Patients still waiting are not included. After "no response to call", the visit is left out until the next call, then counts from the original start |
| Average acknowledgment time | Average of (acknowledged − submitted), for acknowledged reports only |
| Average satisfaction | Average of all ratings from 1 to 5, shown with the number of responses |
| Visits by hour | Visits grouped by the hour they were registered, added up over all days, in the time zone of the computer running the server |
| Visits by stage, reports by status | Current stage or status of every visit and report |

An average with nothing to measure shows "No data", not 0.

Resetting the demo adds 60 fictional completed visits from the past week (ER-041 to ER-100) and ratings for some of them. They appear in the nurse table only under "all" or "completed", and never on the public display.

## Commands

| Command | What it does |
|---|---|
| `npm run test` | API tests against separate test databases |
| `npm run typecheck` | TypeScript checks |
| `npm run db:generate` | Creates a migration after editing `shared/schema.ts` |
| `npm run db:seed` | **Erases all visits** and restores the fictional data and staff accounts |
| `npm run db:down` | Stops the database and keeps its data |

## Demo checklist

1. Sign in as administrator, reset the demo, then sign out.
2. Open the waiting display on a second screen and switch on audio.
3. Sign in as nurse and create a visit.
4. Scan the QR code with a phone. Check the visit number and waiting area.
5. On the phone, press **شاشة أكبر وأسهل مع صوت**. It reads the current status aloud.
6. On the phone, press **حالتي تغيّرت** and confirm.
7. On the dashboard, acknowledge the report. The phone shows it within about 3 seconds.
8. Start the review, then mark it reviewed.
9. Call the patient to room 3. The phone and the display both show and announce it.
10. On the phone, press **الطريق إلى غرفة الفحص 3** and listen to the directions.
11. On the phone, open **المساعد** and tap a question, for example **أين وصلت في زيارتي؟**
12. Complete the visit.
13. On the phone, send a rating.
14. Sign in as administrator. The totals include the new visit, report and rating.

## Known limitations

- A QR code is shown only once, because only a hash of its token is stored. Create a new code to show one again.
- Notifications appear only while the portal is open. There are no background push notifications.
- The system needs its server. When the connection drops, an open patient page shows the last information, marked as possibly outdated, and only the map and fixed answers keep working. Reloading the page then fails.
- The assistant recognises common wording only. Everything else goes to staff.
- Voice needs the page open and the screen on. Phones on silent may stay silent.
- One browser can follow one visit at a time.
- The local demo uses plain HTTP. Any real deployment needs HTTPS and `COOKIE_SECURE=true`.
- The map shows a fictional building and starts from the area staff assigned. The patient can change it.
- Rate limits are kept in memory, so they reset when the server restarts.
