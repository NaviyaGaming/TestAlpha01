-- Workshop app (staff-app): walk-ins, key tags, inspections, approvals and mechanic skills.
-- Run once in the Supabase SQL Editor. Safe to run again. Changes no existing booking.
begin;

-- Everything the workshop records about a job that the booking itself has no column for.
alter table public.bookings add column if not exists workshop jsonb not null default '{}';
alter table public.mechanics add column if not exists skills text[] not null default '{}';
alter table public.mechanics add column if not exists active boolean not null default true;

-- Walk-ins are checked in at the counter, so they never use up an online slot.
alter table public.bookings drop constraint if exists bookings_booking_time_check;
alter table public.bookings add constraint bookings_booking_time_check check (booking_time in
  ('09:00 AM - 11:00 AM', '11:00 AM - 01:00 PM', '01:00 PM - 03:00 PM', '03:00 PM - 05:00 PM', 'Walk-in'));
drop index if exists public.bookings_one_per_slot;
create unique index bookings_one_per_slot on public.bookings (booking_date, booking_time)
  where status <> 'Cancelled' and booking_time <> 'Walk-in';

notify pgrst, 'reload schema';
commit;
