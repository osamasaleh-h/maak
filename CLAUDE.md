# معك (Ma'ak)

Emergency department communication platform: patients follow their visit on a phone, staff manage visits and reports. Hackathon prototype (ASUnite 2026), fictional data only. The folder, database, cookies and headers keep the earlier name `tawari`. Setup and commands are in README.md.

## Safety rules (never break these)

- No diagnosis, treatment advice, symptom scoring, severity rating or automatic triage. AI never judges a report.
- A condition report never changes priority or stage. Only staff do.
- A report unacknowledged for `REPORT_REMINDER_SECONDS` (environment, default 120) is flagged as `overdue` by the server, by elapsed time only (`server/utils/reminder.ts`). It is a demonstration setting, not a clinical deadline. Never word it as severity, and never decide it in the client.
- `reviewed` is set only by a signed-in staff member.
- The map never implies that it knows where the patient is.
- Analytics show "No data" instead of 0 for an average without records, and stay labelled as synthetic.
- Never suggest that waiting is safe, that a report equals an assessment, or that a call time is known.
- Show success only after the server confirms it. Mark old data as old.
- Priority, reports and staff names never reach the patient portal or public display. `getPatientVisit` lists allowed fields by hand; do the same for every public endpoint.
- Every flow must also work for patients without a phone.
- No real patient data and no names, IDs or medical details, including in feedback.

## Stack

React 19, Vite, Tailwind 4, React Router, TanStack Query · Express 5, Zod, Drizzle, PostgreSQL · Vitest, Supertest. One `package.json`, one server. Node runs TypeScript through `tsx`.

TypeScript stays on version 6 and `esbuild` is overridden to one copy: newer or nested binaries fail when the project folder path is very long on Windows.

## Layout

- `shared/`: `constants.ts` (enums, limits), `validation.ts` (Zod), `types.ts` (API contracts), `schema.ts` (database, server only)
- `server/routes/` parse input and call `server/services/`, which hold all rules and queries
- `client/src/pages/`, `components/<area>/`, `hooks/`, `services/api.ts`, `translations/`

## API contract

Success is `{ data }`; failure is `{ error: { code, message } }`. Codes are in `shared/types.ts`, and the client translates them in `translations/common.ts`.

- `/api/auth`: login, logout, me
- `/api/nurse/visits`: list, create, `:id`, `:id/history`, `:id/status|priority|location` (PATCH), `:id/call|no-response|complete|regenerate-token|revoke-token` (POST)
- `/api/nurse/alerts`: list, then `:id/acknowledge` → `:id/review` → `:id/resolve` (strict order)
- `/api/patient`: `access` (swap token for cookie), `visit`, `journey`, `alerts`, `notifications`, `notifications/read` (the seen list, never an active call), `notifications/:id/read`, `feedback` (one per completed visit, no free text)
- `/api/public/calls`: no sign-in, so visit number, room and call time only
- `/api/admin`: `analytics` (totals only, defined in README.md), `demo-reset`

Changing requests need the `x-tawari-request` header and a matching Origin. `services/api.ts` handles this.

The hospital map has no endpoint. Places, corridors, shortest path and directions are in `shared/hospital.ts`, so routes also work while the connection is down. The `hospital_locations`, `hospital_edges` and `faq` tables are still unused.

The administrative assistant has no endpoint either, so questions never leave the phone. `services/assistant.ts` matches typed text with word lists; `translations/assistant.ts` holds the fixed answers. It is labelled as not AI. Anything medical or unmatched goes to staff, and the medical check runs first. Never send, store or log a question, and do not add voice typing: browsers send the audio to an outside service.

## Conventions

- Import with the `.ts` / `.tsx` extension.
- Multi-table changes run in one transaction, lock the visit with `lockVisit`, and write an `audit` entry.
- In Drizzle ``sql`...` `` subqueries, write table names out. Column references lose their prefix and can match the wrong `id`.
- All interface text is `{ ar, en }` in `translations/`, shown with `tr()`. Never hardcode text in components.
- Use logical classes (`ps-`, `me-`, `start-`), never left/right. Wrap visit numbers in `<VisitNumber>`.
- Pages poll with `usePoll`. Staff pages show `<ConnectionBanner>`; the patient portal shows `<ConnectionStatus>`. Both use `services/connection.ts`, which trusts server answers and never `navigator.onLine`.
- No service worker, and no visit data in browser storage. Never say the system works offline.
- Phones use plain HTTP, so `crypto.randomUUID`, clipboard and similar secure-only browser features are missing. Use `randomUuid()`.

## Voice and accessibility

- All speech goes through `client/src/services/speech.ts`. Use `<SpeakButton>` or `useSpeech()` in pages.
- Every spoken message is also on screen. Never read Arabic with an English voice.
- Essential messages have a `clip` name for optional recordings, which play before the device voice. A recording must say exactly the text on screen; `tests/recordings.test.ts` checks the scripts in `public/audio/README.md`. When no recording matches, pass no `clip`.
- `pendingAnnouncements` decides what the display reads. Keep it pure and tested, so polling never repeats a call.
- `useDisplaySettings` applies text size and contrast through `data-` attributes on `<html>`, on patient pages only. Size text in `rem` and use colour tokens, or it will not respond.
- New patient features need a version in `SimpleHome`, and the immediate-help reminder stays visible in both screens.

## Design

Logo files are `public/logo.svg` (light backgrounds), `logo-light.svg` (navy) and `icon.svg` (browser tab). Use `<Brand>` and do not recolour them.

Tokens are in `client/src/styles/index.css`. Navy `#102A43`, teal `#0D9488` (use `teal-deep` for text and buttons, for contrast), blue `#2563EB`. Red means alerts, amber pending, green done, always with an icon or text too. IBM Plex Sans Arabic for both languages. Touch targets are at least 44px on patient pages. No gradients or decorative badges.

## Testing

Before finishing: `npm run typecheck`, `npm run test`, `npm run build`, then try the flow in a browser in Arabic at phone width. Every new endpoint needs tests for success, wrong role and invalid input. Never say something was verified unless it was.

## Module ownership

1. Backend, database, `shared/` (only this member edits `shared/`)
2. Patient portal and QR
3. Nurse dashboard and reports
4. Analytics, public display, calling
5. Accessibility, voice, map, assistant

One branch per module, and one translation file per module to avoid conflicts.

## Status

Phases 1 and 2 done. Phase 3: feedback, analytics and map done. The assistant (local FAQ, no AI) and landing page wait for the team's approval.
