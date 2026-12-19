-- "My Garage": customers save the vehicles they own, with the details the
-- workshop needs and notes about service done elsewhere.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.vehicles (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  type text not null,
  make text not null,
  model text not null,
  year integer not null check (year between 1950 and 2100),
  plate_no text not null,
  vin text,
  color text,
  fuel text,
  transmission text,
  mileage integer not null default 0 check (mileage >= 0),
  notes text,                          -- other/outside services, known issues, parts fitted
  created_at timestamptz not null default now()
);
create index if not exists vehicles_user_idx on public.vehicles (user_id);
alter table public.vehicles enable row level security;

-- Which saved vehicle a booking is for (null for older bookings / typed-in vehicles).
alter table public.bookings add column if not exists vehicle_id bigint references public.vehicles on delete set null;
