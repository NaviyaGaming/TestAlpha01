# TorquePoint — Vehicle Service Center Management System

Three React (Vite) apps + one Node (Express) API + Supabase (Postgres + Auth).

**New here? Start with [QUICKSTART.md](QUICKSTART.md).** `npm run demo` opens all three apps on made-up data, with nothing to set up.

- **Customers (client-app):** register/login with email or Google, pick vehicle + service, book a date & time slot, track status, download PDF invoices, cancel, rate completed jobs, live chat.
- **Mechanics (admin-app):** see assigned jobs, update status.
- **Admin (admin-app):** dashboard (stats, charts, search/filter, CSV export, dark mode), change job status (auto-assigns a free mechanic), mark bookings **paid at the counter** (emails the paid invoice), manage service packages, mechanics, holidays/blocked dates, and customer chat.

There is **no online payment**. A booking is confirmed when the customer picks a slot; the invoice shows *Unpaid* until an admin clicks **Mark Paid**.

## Layout

```
client-app/  Customer site (React + Vite, port 5173): home, register/login (email or Google), booking, history, invoices, chat.
admin-app/   Staff site (React + Vite, port 5174): admin dashboard + mechanic portal. Staff log in here; customers are refused.
staff-app/   Workshop board for the front desk and mechanics (React + Vite, port 5175). See "New staff app" below.
ui/          Components, colours and motion shared by client-app, admin-app and staff-app. Change a button or popup here and all three change.
server/      Shared Express API (port 4100). Uses the Supabase secret key. PDF invoices (pdfkit), email (nodemailer).
start.mjs    Starts the API and all three apps together (`npm start`, `npm run demo`).
supabase/    schema.sql (tables, auth trigger, RLS, seed) + migrations/.
```

The frontends are separate projects (own package.json, .env, build, deploy) that share the API and database. Build each one from the full repository, because they all import `ui/`.

## Setup

1. **Supabase project**
   - In SQL Editor, for a new database run [schema.sql](supabase/schema.sql), then these in order: [006_inventory.sql](supabase/migrations/006_inventory.sql), [007_job_updates.sql](supabase/migrations/007_job_updates.sql), [008_business.sql](supabase/migrations/008_business.sql), [009_hr_pr.sql](supabase/migrations/009_hr_pr.sql), [010_workshop.sql](supabase/migrations/010_workshop.sql). The apps need all of them. For an existing TorquePoint database, run [TorquePoint_update.sql](supabase/updates/TorquePoint_update.sql) or apply the individual migrations in numerical order, including both 005 files.
   - Optional sample inventory: run [007_opening_stock.sql](supabase/migrations/optional/007_opening_stock.sql) after inventory setup. This is the same snapshot as TorquePoint_stock.sql. It skips existing SKUs and imports opening quantities without past transactions.
   - Authentication -> URL Configuration: Site URL `http://localhost:5173`; Redirect URLs add `http://localhost:5173/**`.
2. **Env files** (copy each `.env.example` to `.env`)
   - `server/.env`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret!), SMTP settings.
   - `client-app/.env`, `admin-app/.env` and `staff-app/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key).
3. **Install & run** (Node 22.13+ (24 recommended)): `npm start` checks the env files, installs what is missing and starts everything in one terminal. To run the parts separately, each in its own terminal:
   ```
   npm run install:all
   npm run dev:server     # API    http://localhost:4100
   npm run dev:client     # customers http://localhost:5173
   npm run dev:admin      # admin     http://localhost:5174
   npm run dev:staff      # staff     http://localhost:5175
   ```
4. **Make yourself admin**: register on the customer site, then in SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   Still can't get in? Run `supabase/migrations/003_fix_admin_login.sql` to restore missing profiles, then repeat the admin command above with your email.
   Mechanics register on the customer site; an admin links them on *Admin -> Mechanics*; they then log in to the admin app.

## Google login (customer site)

1. Google Cloud Console -> APIs & Services -> Credentials -> Create OAuth client ID (Web application).
   Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`.
2. Supabase -> Authentication -> Sign In / Providers -> Google: enable, paste Client ID and Client Secret.

## Production

`npm run build` builds `client-app/dist`, `admin-app/dist` and `staff-app/dist`; host each as a static site (any SPA host).
Run the API with `npm --prefix server start`. In `server/.env` set `APP_URL` (customer site URL, used in emails) and
`CORS_ORIGINS` (every site's origin). Add the customer site's `/**` address to Supabase's Redirect URLs, or sign-in and password reset links won't come back to it. In each app's `.env` set `VITE_API_URL` to the API origin.

## Tests

`npm test` — business rules, plus the booking endpoints running against a small in-memory stand-in for Supabase (`server/fake-supabase.js`), and the vehicle expert system (`server/vehicle-expert.test.js`). It never touches the real database.

## Booking statuses

`Booked → Vehicle Received → Awaiting Parts → In Progress → Ready for Pickup → Completed` (or `Cancelled`).

- **Cancelling** is only possible while a job is `Booked`. After check-in the vehicle stays on the staff board until it is handed back.
- **Online limits:** a customer can have 3 upcoming bookings, up to 60 days ahead (`MAX_UPCOMING` and `MAX_DAYS_AHEAD` in `server/logic.js`). The front desk can book past the limit of 3.
- **For a customer who calls:** in the staff app, choose **Book a visit**, or open a booking to **Move** or **Cancel** it. Once the appointment time has started, **Cancel booking** also offers **Customer didn't come**.

## Front-desk staff

Run [005_staff_role.sql](supabase/migrations/005_staff_role.sql) once on an existing database (new installs get it from schema.sql). The new staff member registers a normal account; an admin then adds them under Staff > Front-desk Staff. Staff sign in at the staff site and can use the dashboard (no revenue), job cards, payments, calendar and messages. Services, staff management and CSV export stay admin-only.

## Staff job cards

Open **Job Cards** to search jobs, filter by status pills, change status or manage payments. Each job is a colour-coded card; click it to open the job popup with three tabs: **Overview** (customer, vehicle, mechanics, invoice), **Parts** (admins add or return spare parts) and **Customer updates** (write a message or pick a quick template; it appears in My Service History and the app reports whether the SMTP server accepted the email). The box and bell icons on a card open those tabs directly. Customer updates need [007_job_updates.sql](supabase/migrations/007_job_updates.sql): run it once in the Supabase SQL Editor (safe to run again), or My Service History will fail to load.

The blocked-dates **Calendar** now lives under **Settings** in the sidebar. Use **Export CSV** under **Most Popular Services** on the Dashboard to download all bookings except cancelled ones. Completed cards have a green stripe. **Services** lists packages alphabetically with model, search and price controls.

For an existing database with migrations 001-004 already covered, run [005_job_teams.sql](supabase/migrations/005_job_teams.sql) once in the Supabase SQL Editor. New installations already include this in schema.sql. Refresh Job Cards after upgrading.

Use **Assign** or **Edit** to reserve one or more mechanics immediately, including on a booked job. Uncheck names to release them. Each assigned mechanic can see and update the job. Entering Vehicle Received, Awaiting Parts or In Progress with no team automatically assigns a free mechanic. Returning to Booked, marking Ready for Pickup, completing or cancelling releases the team.

## Service catalogue

After the base schema, run `node --env-file=server/.env server/import-services.js` from the repository root to preview the extra packages. Add `--apply` to insert missing general services with sample rupee prices. This skips existing names and restores deleted starter services if run again. Review prices in Staff > Services. No schema changes are needed.

The customer list combines general services with matching model packages. Model prices take precedence. Category and vehicle filters for starter services are keyed by name in `server/catalogue.js`. Custom services appear under Other services.

## Editing, booking and rescheduling

- In Staff > Services, choose Edit to change the model, name, price, estimated time or description. Renaming a starter service changes its name-based category and vehicle filters.
- Customers can combine services in one booking. The API checks the displayed prices, names and estimates against current packages before saving. Each booking uses one appointment slot and one shared job status.
- In My Service History, Reschedule is available only for Booked appointments. The API checks the owner, current status and previous slot during the update. Moving the appointment preserves its invoice number and line prices.
- Existing bookings need no migration. For multiple services, the bookings.est_time text field holds a versioned snapshot of line items. Use bookingItems() for raw database rows and presentBooking() for API responses. Single-service estimates remain plain text.

## Parts inventory

Admins can open **Management > Inventory**. Use **Add part** to record a unique SKU, shelf, supplier, unit cost, selling price, opening quantity and reorder threshold. Quantities are whole units. Each package size should have its own SKU. The low-stock count excludes zero balances, which appear under Out of stock.

Use **Receive** for deliveries or **Issue** to deduct stock. From Job Cards, choose **Add parts** or **Manage parts** to search by name, SKU or category. Enter a quantity, review the charge and select **Add to job**. The row menu also includes **Inventory for job** for stock history. Issuing to a completed or cancelled job is blocked. Choose **Return from job** to put unused parts back. Issuing parts with a job ID deducts stock and adds the selling price to the invoice in one database transaction. Issues without a job ID do not bill a customer. Job Cards credits the selected issue at its original price. Returns from Inventory reverse the newest issues first. Existing stock movements from before this feature are not billed retroactively.

Unpaid parts are stored in the `job_parts` table. Marking a job paid stores the combined total and a frozen invoice snapshot in Supabase, using the versioned bookings.est_time format. Paid jobs cannot change parts. Return all issued parts before cancelling a job. Completing a job does not deduct stock again. Use **Correct count** with a reason for physical discrepancies. Empty parts can be archived and restored.

Stock, its movement log and unpaid job parts live in Supabase (`parts`, `part_movements` and `job_parts`). Run [006_inventory.sql](supabase/migrations/006_inventory.sql) in the SQL Editor, for new and existing databases. It is safe to run again after updates. Only the API can read or write these tables. Every stock change runs through the `inventory_save` database function, so checks and writes happen in one transaction. CSV export covers the part list, including archived items, and does not contain movement history.

To load a parts list, save it as a CSV with the export's columns (`SKU, Name, Category, Supplier, Shelf, In stock, Minimum, Cost (Rs), Selling price (Rs)`; Status is ignored), then from `server/` run `node --env-file=.env import-parts.js parts.csv`. New SKUs are added. Existing SKUs get their details updated, and their stock is set to **In stock** as a logged count. If any row is invalid, nothing is imported and every bad row is listed.

## New staff app

`staff-app/` is the rebuilt staff side. It works on the same live bookings, customers, vehicles, services and mechanics as the other apps, through the same API.

1. Run [010_workshop.sql](supabase/migrations/010_workshop.sql) in the Supabase SQL Editor (also part of TorquePoint_update.sql). Until then the app shows jobs but refuses changes.
2. Copy `staff-app/.env.example` to `staff-app/.env` and fill in the same two values as `admin-app/.env`.
3. Run `npm --prefix staff-app install`, start the API, then `npm run dev:staff` and open http://localhost:5175. Sign in with an admin, front-desk or mechanic account.

The workshop rules live in `server/workshop-rules.js` and are shared by the API and the app (so deploy the app from the full repository). Test them with `npm --prefix server test`.

- **Two roles, email and password, no Google.** The admin adds each mechanic on **Mechanics**: name, email, phone, password and skills. Mechanics get a phone-sized screen showing only their own vehicles.
- **One flow from drop-off to handover:** Booked → Inspection → Approval → In work → Quality check → Ready → Delivered. Each job card shows the next step as a single button.
- **Little typing.** Check-in takes 4 steps: find the plate, choose Service or Repair, record the condition (odometer, fuel, belongings, damage and faults), then pick a mechanic. Damage is marked on drawings grouped as Outside, Power, Underneath and Inside, and the drawings are the ones that vehicle needs (see [Vehicle expert system](#vehicle-expert-system)). The best skill match is pre-selected. Mechanics rate each inspection point Good, Soon or Urgent (the points also follow the vehicle), and a flagged point offers its repair in one tap.
- **Prices come from the service list** in Supabase (edit it under Services in the admin app). A booked service keeps the price the customer was quoted, and stock parts issued in the admin app are added to the bill.
- **One job per mechanic at a time.** The database enforces this, so a busy mechanic can't be picked. They are free again once the job is Ready.
- Screens refresh every 10 seconds. Use a private window to be the admin and a mechanic side by side.

## Vehicle expert system

It is a set of plain if-then rules, not AI, so every answer comes with its reason and runs offline. All of it is in `server/vehicle-expert.js`, shared by the API and the staff app.

- **What the vehicle has** (`PROFILE`): from the make, model, year, type and fuel it works out the engine (inline 3 to V12, flat, rotary or electric motor), which wheels are driven, the gearbox position, suspension, brakes, frame and seat rows. These are the usual fit for that model. Staff can correct the engine and driven wheels at check-in, and the correction is remembered for that vehicle's next visit.
- **What to draw:** `server/vehicle-drawings.js` draws each section as SVG from those facts, and `server/vehicle-parts.js` picks the sections and what can be wrong with each part.
- **What to inspect** (`CHECKS`): a diesel gets glow plugs, an electric car gets its battery and charging port and no engine oil, and so on.
- **What is probably wrong** (`FAULTS`): the customer's complaint, the marked parts and the inspection results each add weight to a fault. The result says why, how to confirm it and which service fixes it. The mechanic decides.

To teach it something, add a line to one of those lists and run `npm --prefix server test`. The weights and the model lists were written from general workshop knowledge, so have an experienced mechanic review them.

## Customer email

The API sends booking confirmations, reschedules, cancellations, workshop status changes, staff messages and payment receipts. Receipts include the paid PDF invoice. Supabase Auth handles sign-up verification separately.

1. Configure the ignored `server/.env`. For Gmail use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER` set to the sending account and `SMTP_PASS` set to a new app password for that account. Keep credentials out of Git. Leave `MAIL_FROM` blank to use the sending address.
2. Set `APP_URL` to the public customer site origin when deploying. Localhost links are omitted from email.
3. From the repository root, run `npm --prefix server run mail:check` to verify SMTP sign-in without sending mail. Restart the API after changing its environment.

Email is best effort. Delivery failures do not undo saved changes, and there is no automatic retry. SMTP acceptance does not guarantee inbox delivery. Leave `SMTP_PASS` blank to disable sending during local development.
