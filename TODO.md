# TorquePoint — finalize checklist

**Goal:** a deployed, demo-ready build where a customer can book → admin moves the job through every status → mark paid → customer rates it, with no errors. Deadline: ____ (fill in)

**Where we are (2026-12-16):** tests pass (6/6), both frontends build. The core flow is written; what's left is gaps, a few bugs and deploy.
Owners: **T** = Thenura, **N** = Navindu. Swap freely — just put your initial on it before starting so we don't both touch the same file.

## P0 — must fix before calling it done

- [x] **T** Commit the admin-app "Continue with Google" change (`admin-app/src/pages/Login.jsx`, `styles.css`). Still to do by hand: add `http://localhost:5174/**` to Supabase → Auth → Redirect URLs, or staff Google login bounces.
- [x] **N** Status changes have no rules (`server/index.js`, `PATCH /api/bookings/:id/status`). An admin can move a `Completed` job back to `Booked`, and the emails go out again. Fix: once a job is `Completed`, refuse any further status change.
- [x] **N** Mark Paid race returns a 500 (`POST /api/admin/bookings/:id/paid`): `.single()` throws if a second click got there first. Use `.maybeSingle()` and return 400 "Already marked as paid".
- [x] **T** Granting mechanic access (`POST /api/admin/mechanics/grant`) always says "granted", even when nothing changed. It also lets two logins share one mechanic profile. Check that the update hit a row, and refuse a mechanic_id that's already linked.
- [ ] **T+N** Full manual run-through on a clean Supabase DB (run `supabase/schema.sql`): register, book, cancel, admin status flow, mechanic portal, mark paid and check the emailed PDF, rating, chat both ways. Write down anything that breaks here.

## P1 — missing features an examiner/user will notice

- [x] **N** There's no way to remove a mechanic or take away mechanic access. Only add/grant exist.
- [x] **T** Public chat (`POST /api/chat`) has no rate limit, so anyone can flood the admin inbox. A simple per-IP limit is enough. Done: 3 new chats / 30 messages per IP per 10 min; set `TRUST_PROXY=1` when hosted.
- [x] **N** Dashboard "last 7 days" revenue uses the server's timezone. Pin it to the shop's timezone, or it'll be off once deployed. Done for all server dates via `SHOP_TZ` (default Asia/Colombo).

## P2 — deploy

- [ ] **T** Host the API (Render/Railway/etc.) and set `APP_URL`, `CORS_ORIGINS` and SMTP in its env.
- [ ] **N** Host `client-app/dist` and `admin-app/dist` (Vercel/Netlify), with `VITE_API_URL` set in each.
- [ ] **T** Supabase: Site URL and Redirect URLs for both production domains, plus Google OAuth redirect.
- [ ] **T+N** Repeat the run-through on the live URLs.

## Nice to have (only if time)

- [ ] Bundle is >500 kB (build warning): lazy-load the admin chart page.
- [x] Customer can reschedule a Booked appointment instead of cancelling and rebooking.
- [ ] Screenshots + demo accounts in README.
