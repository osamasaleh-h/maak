# معك · Ma'ak

Formerly called طوارئ بوضوح (Tawari Bi Wodouh). The folder, database and package keep that older name internally.

A smart emergency department communication platform by team 3asfourrr, built for ASUnite 2026.

> **Demonstration prototype.** Use fictional data only. It is not a medical device, it does not triage or diagnose, and it is not ready for production.

## What works today

- Staff sign-in with separate nurse and administrator roles
- Creating fictional visits with a public number (`ER-107`) and a private QR code
- Reason for visit: what the patient says, written by the nurse. Only nurses of the same hospital see it. It is not a diagnosis and never affects priority
- Report button permission: the nurse decides for each visit whether the patient can use "My condition has changed". When it is off, the phone tells the patient to speak to the nearest staff member. The system never suggests this setting
- Patient portal: the visit journey first, with stage, place, next step and call state; unread notifications; and the "My condition has changed" report
- Nurse dashboard: search, filters, reports, calling, stages, rooms, priority, history, QR renewal
- Simple screen for patients: one tap gives large text, pictures, high contrast and a voice
- Voice guidance in Arabic and English for status, reports and calls
- Report alert for nurses: a full-screen message and a repeating alarm until someone acknowledges the report or mutes the sound
- The nurse dashboard works on a phone
- Waiting-room display (`/display`) with bilingual audio announcements
- Support for patients without phones: staff are told who has not opened the portal, and can call aloud from their device
- Arabic (default, right to left) and English
- Patient rating after a completed visit: 1 to 5, optional topic, no written comments
- Hospital map with written and spoken directions between 12 fictional places. It does not track anyone's location
- Connection status for patients: connected, reconnecting or offline, with the last successful update and a retry button
- Administrative assistant with fixed Arabic and English answers. It is not AI, runs on the phone, and sends medical questions to staff
- Management analytics and demo reset for administrators, each for their own hospital only
- Several hospitals in one system, fully separate: Al Hayat and Al Noor, both fictional, each with its own staff, visits, rooms, map, display and analytics
- Hospital settings: rename, add and close rooms and waiting areas, and edit the staff contact text
- Super administrator page: register a hospital and change its status, with totals only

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

`npm run setup` creates `.env` with random passwords, or adds only the missing variables to an existing one. **The demo usernames and passwords are at the bottom of `.env`.**

**Without Docker:** install PostgreSQL, create a database, put its address in `MULTI_DATABASE_URL`, and skip `db:up`. Tests also need `MULTI_TEST_DATABASE_URL`, with a user allowed to create databases.

## Two versions, two databases

| Version | Git | Database variable | Database |
|---|---|---|---|
| One hospital, tested earlier | tag `stable-demo` | `DATABASE_URL` | `tawari` |
| Several hospitals | branch `feature/multi-hospital` | `MULTI_DATABASE_URL` | `tawari_multi` |

Each version reads only its own variable, so **`.env` never changes when you switch**. The multi-hospital version refuses to start if both variables name the same database. Never run `db:migrate` from this branch with `MULTI_DATABASE_URL` pointing at `tawari`.

Stop the app (Ctrl+C) and commit your work first. Then, to go to the stable version:

```powershell
git switch --detach stable-demo
npm run build
npm run start
```

To come back:

```powershell
git switch feature/multi-hospital
npm run build
npm run start
```

Visits, sign-ins and QR codes belong to one database and do not appear in the other version. Sign in again after switching.

An existing `tawari_multi` made from an older backup gets the second hospital and the super administrator from `npm run db:add-hospitals`. It erases nothing and can be repeated.

## Hospitals

- Every request takes its hospital from the staff account or the patient's visit, never from the address or the request. A record of another hospital answers "not found".
- **Rename a room:** everyone sees the new name within about 3 seconds, also for a call in progress. Messages already sent and the visit history keep the old name.
- **Add a room:** it works for calling at once. It has no place on the drawn map, so patients are told to ask staff for the way.
- **Close a room or area:** refused while an open visit uses it.
- **Recordings:** a recording plays only when its words match the screen. Renamed rooms use the device voice.
- **Hospital status:** an inactive hospital cannot register new visits. Everything already open continues.
- **Demo reset:** affects only the administrator's own hospital, restores its original names, and closes added rooms.
- **New hospital:** at `/super-admin`. It gets default rooms, one administrator and one nurse. There is no page to change those passwords later, so save them. There is also no page to delete a hospital.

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
| Waiting-room display | `/display` (Al Hayat), `/display/noor`, `/display/<code>` |
| Administration and hospital settings | `/admin` |
| Super administrator | `/super-admin` |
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

## Report alert on the nurse page

The nurse page checks for reports every 3 seconds. A new one covers the whole screen, on a phone or laptop.

1. After signing in, look for **صوت التنبيهات مفعّل**. If the page says the sound is blocked, press **تفعيل التنبيهات**. Do this again after reloading the page.
2. Turn the volume up. On an iPhone, also switch off silent mode. iPhones do not vibrate for web pages.
3. **Keep the page open and the screen on.** There are no push notifications: a closed page, a locked phone or another app in front can miss or delay the alert. Turn off automatic screen lock during the demo.

**Mute sound** never acknowledges a report, and a later report sounds again. The alert means "a new report arrived". It says nothing about severity and never changes priority or stage.

## Waiting-room display and voice

1. Open `/display` on the TV or monitor, or press **شاشة الانتظار** on the nurse dashboard.
2. Press **تفعيل النداء الصوتي** once. Browsers block sound until someone does. Repeat this after every page reload.
3. Press the full-screen button and turn off the computer's sleep and screen saver.

Voices come from each device. On Windows, add Arabic under Settings > Time & language > Speech. If a device has no Arabic voice, the display plays a chime only, and phones show a message asking the patient to go to staff. Your own recordings play first on phones when they exist: see `public/audio/README.md`, then run `npm run build`.

## Management analytics

`/admin` shows totals for **every visit of the administrator's hospital**, from the first registration until now. There is no date filter. The server calculates everything, and the page refreshes every 3 seconds. All of it is synthetic demonstration data and proves nothing about real hospitals.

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

Resetting the demo adds fictional completed visits from the past week (60 for Al Hayat, ER-041 to ER-100; 35 for other hospitals) and ratings for some of them. They appear in the nurse table only under "all" or "completed", and never on the public display.

## Commands

| Command | What it does |
|---|---|
| `npm run test` | API tests against separate test databases |
| `npm run typecheck` | TypeScript checks |
| `npm run db:generate` | Creates a migration after editing `shared/schema.ts` |
| `npm run db:seed` | **Erases the visits of every hospital** and restores the fictional data and staff accounts |
| `npm run db:add-hospitals` | Adds the second hospital and super administrator if missing. Erases nothing |
| `npm run db:down` | Stops the database and keeps its data |

## Demo checklist

1. Sign in as administrator, reset the demo, then sign out.
2. Open the waiting display on a second screen and switch on audio.
3. Sign in as nurse and create a visit. Choose or write a fictional reason.
4. Scan the QR code with a phone. Check the visit number and waiting area.
5. On the phone, press **شاشة أكبر وأسهل مع صوت**. It reads the current status aloud.
6. On the phone, press **حالتي تغيّرت** and confirm.
7. The nurse page shows the red alert and sounds the alarm. Press **تأكيد الاستلام**. The phone shows it within about 3 seconds.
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
- The map drawings are fixed in the code. The map shows a fictional building and starts from the area staff assigned. The patient can change it.
- Rate limits are kept in memory, so they reset when the server restarts.
