-- Front-desk "staff" role: bookings, status, payments, calendar and chat in the admin app,
-- but no services, staff management or revenue figures.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('customer', 'mechanic', 'staff', 'admin'));
