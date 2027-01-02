# Quick start

You need [Node.js](https://nodejs.org) 22.13 or newer. Open a terminal in this folder.

## 1. Look around (about 2 minutes, nothing to set up)

```
npm run demo
```

The first run installs the packages. Then open:

| App | Address | Sign in as |
|---|---|---|
| Customer site | http://localhost:5173 | `amal@demo.test` |
| Admin | http://localhost:5174 | `owner@demo.test` |
| Staff and mechanics | http://localhost:5175 | `desk@demo.test` (front desk) or `kasun@demo.test` (mechanic) |

Any password works. The customers are made up, nothing is saved, and the demo never touches your real database. Press Ctrl+C in the terminal to stop it.

**Follow one car through the workshop.** Use a private window for the mechanic, so both stay signed in.

1. **Front desk:** open the Corolla under *Booked* and choose **Check in**. In step 2, pick **Overheating** as the customer's complaint. In step 3, mark the radiator as leaking on the drawing. *Likely faults* now explains what to look for.
2. Keep Janaka, the suggested mechanic, and finish the check-in.
3. **Mechanic:** sign in as `janaka@demo.test`, open the job, rate each inspection point, recommend a repair and send it for approval.
4. **Front desk:** approve the work. The mechanic does it, the front desk checks the quality, then hands the car back.

To see how the drawings change, check in the Leaf (electric), the Hilux (diesel pickup) or the Forester (flat engine) and open the **Power** and **Underneath** tabs.

## 2. Run it with your own data

1. **Create the database.** Make a free project at [supabase.com](https://supabase.com). In its SQL Editor, run these files one at a time, in this order:
   1. `supabase/schema.sql`
   2. `supabase/migrations/006_inventory.sql`
   3. `supabase/migrations/007_job_updates.sql`
   4. `supabase/migrations/008_business.sql`
   5. `supabase/migrations/009_hr_pr.sql`
   6. `supabase/migrations/010_workshop.sql`

   Already have a TorquePoint database? Run only `supabase/updates/TorquePoint_update.sql`.
2. **Allow sign-in links.** In Supabase, open *Authentication*, then *URL Configuration*. Set the Site URL to `http://localhost:5173` and add `http://localhost:5173/**` to the Redirect URLs.
3. **Add your keys.** In `server`, `client-app`, `admin-app` and `staff-app`, copy `.env.example` to `.env`. Fill them in from *Project Settings*, then *API*, in Supabase:

   | File | Fill in |
   |---|---|
   | `server/.env` | `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. This key is secret: never put it in the other three files. |
   | The other three `.env` files | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public key) |

4. **Start everything.**

   ```
   npm start
   ```

   It tells you if a key is missing. The addresses are the same as in the demo.
5. **Make yourself the owner.** Register on the customer site, then run this in the SQL Editor with your own email:

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

6. **Set up the workshop.** Sign in to the admin app. Fill in *Business details* (in the account menu), then check *Services* and its prices. Add your mechanics in the staff app under *Mechanics*.

Email is optional: see *Customer email* in the [README](README.md#customer-email).

## If something goes wrong

| You see | Do this |
|---|---|
| "Port ... is already in use" | TorquePoint is running in another terminal. Close that one first. |
| "Not set up yet" | Fill in the `.env` values it lists. |
| You can't get in to the admin app | Repeat step 5 with the exact email you registered, then sign out and in. |
| The staff app shows jobs but refuses changes | Run `010_workshop.sql`. |

Going live, Google sign-in, parts stock and the rest are in the [README](README.md).
