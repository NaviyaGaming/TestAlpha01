-- TorquePoint schema for Supabase (Postgres).
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- Security model: RLS is ON for every table with NO policies, so the browser
-- (anon key) can read/write nothing directly. All data goes through the Node
-- API, which uses the service-role key. The browser only uses Supabase Auth.

create table public.mechanics (
  id bigint generated always as identity primary key,
  name text not null,
  is_available boolean not null default true
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null unique,
  name text,
  phone text,
  address text,
  role text not null default 'customer' check (role in ('customer', 'mechanic', 'staff', 'admin')),
  mechanic_id bigint references public.mechanics on delete set null,
  created_at timestamptz not null default now()
);

-- Create a profile row whenever someone signs up through Supabase Auth.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'), -- email signup or Google
          new.raw_user_meta_data ->> 'phone');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- model = null means the package is offered for every vehicle.
-- A model with its own packages shows only those.
create table public.service_packages (
  id bigint generated always as identity primary key,
  model text,
  service_name text not null,
  description text,
  price numeric(12, 2) not null check (price >= 0),
  est_time text not null
);

create table public.vehicles (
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
create index vehicles_user_idx on public.vehicles (user_id);

create table public.bookings (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  vehicle_id bigint references public.vehicles on delete set null,
  vehicle_details text not null,
  service_name text not null,          -- copied from the package so old invoices never change
  est_time text,
  price numeric(12, 2) not null check (price >= 0),
  status text not null default 'Booked' check (status in
    ('Booked', 'Vehicle Received', 'Awaiting Parts', 'In Progress', 'Ready for Pickup', 'Completed', 'Cancelled')),
  paid_at timestamptz,                 -- set by admin when the customer pays at the counter
  mechanic_ids bigint[] not null default '{}',
  assigned_mechanic_id bigint references public.mechanics on delete set null,
  vehicle_mileage integer not null default 0 check (vehicle_mileage >= 0),
  booking_date date not null,
  booking_time text not null check (booking_time in
    ('09:00 AM - 11:00 AM', '11:00 AM - 01:00 PM', '01:00 PM - 03:00 PM', '03:00 PM - 05:00 PM')),
  created_at timestamptz not null default now()
);

-- One active booking per time slot; the DB rejects double-booking races.
create unique index bookings_one_per_slot on public.bookings (booking_date, booking_time)
  where status <> 'Cancelled';
create index bookings_user_idx on public.bookings (user_id);

create table public.ratings (
  id bigint generated always as identity primary key,
  booking_id bigint not null unique references public.bookings on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  rating integer not null check (rating between 1 and 5),
  review text,
  created_at timestamptz not null default now()
);

create table public.blocked_dates (
  id bigint generated always as identity primary key,
  date date not null unique,
  reason text not null default 'Holiday/Closed'
);

create table public.chat_sessions (
  id bigint generated always as identity primary key,
  token text not null unique,
  first_name text not null,
  last_name text not null,
  email text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  user_last_seen timestamptz,
  last_activity timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  session_id bigint not null references public.chat_sessions on delete cascade,
  sender text not null check (sender in ('user', 'admin')),
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index chat_messages_session_idx on public.chat_messages (session_id, id);

-- Admin inbox: one row per conversation with unread count and last message.
-- security_invoker keeps RLS in force, so only the service role can read it.
create view public.chat_overview with (security_invoker = true) as
select s.id, s.first_name, s.last_name, s.email, s.status, s.last_activity,
       coalesce(s.user_last_seen > now() - interval '10 seconds', false) as online,
       (select count(*) from public.chat_messages m
         where m.session_id = s.id and m.sender = 'user' and not m.is_read) as unread,
       (select m2.message from public.chat_messages m2
         where m2.session_id = s.id order by m2.id desc limit 1) as last_message
from public.chat_sessions s;

alter table public.mechanics enable row level security;
alter table public.profiles enable row level security;
alter table public.service_packages enable row level security;
alter table public.vehicles enable row level security;
alter table public.bookings enable row level security;
alter table public.ratings enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

-- ===================== Seed data =====================

insert into public.mechanics (name) values ('Saman'), ('Kasun'), ('Nimal'), ('Sunil');

insert into public.service_packages (model, service_name, description, price, est_time) values
  (null, 'Tire Replacement (Set of 4)', 'Removal of old tires and installation of new tires, including balancing.', 35000, '2 Hours'),
  (null, 'Wheel Alignment & Balancing', 'Computerized wheel alignment and balancing.', 5500, '1.5 Hours'),
  (null, 'Oil & Filter Change', 'Standard engine oil and filter replacement.', 7500, '1 Hour'),
  (null, 'Brake Inspection & Service', 'Brake inspection, cleaning and maintenance.', 10000, '2 Hours'),
  (null, 'Full Diagnostic & Inspection', 'Complete vehicle health check and diagnostic scan.', 8000, '2 Hours'),
  (null, 'Battery & Electrical Check', 'Battery, alternator and electrical system inspection.', 4500, '1 Hour'),
  (null, 'Vehicle Paint & Body', 'Vehicle body repair and paint service.', 35000, '1-2 Days'),
  (null, 'Full Body Repaint', 'Complete exterior vehicle repainting service.', 85000, '3-5 Days'),
  ('Corolla', 'Oil Change', 'Engine oil and filter replacement.', 5000, '1 Hour'),
  ('Corolla', 'Brake Service', 'Complete brake inspection and service.', 8500, '2 Hours'),
  ('Corolla', 'AC Service', 'Air conditioning inspection and maintenance.', 7500, '2 Hours'),
  ('Corolla', 'Full Vehicle Service', 'Complete vehicle inspection and maintenance.', 25000, '3-4 Hours'),
  ('Prius', 'Hybrid System Service', 'Hybrid battery and hybrid system inspection.', 18000, '2 Hours'),
  ('Prius', 'Oil Change', 'Engine oil and filter replacement.', 5500, '1 Hour'),
  ('Prius', 'Brake Service', 'Brake inspection and maintenance.', 9000, '2 Hours'),
  ('Wingroad', 'Engine Diagnostic', 'Complete engine diagnostic inspection.', 6500, '1.5 Hours'),
  ('Wingroad', 'Oil Change', 'Engine oil and filter replacement.', 5500, '1 Hour'),
  ('Wingroad', 'Suspension Check', 'Suspension system inspection.', 9500, '2.5 Hours'),
  ('Civic', 'Oil Change', 'Engine oil replacement.', 5500, '1 Hour'),
  ('Civic', 'Brake Service', 'Brake inspection and maintenance.', 9000, '2 Hours'),
  ('Civic', 'Engine Service', 'Engine inspection and maintenance.', 15000, '3 Hours'),
  ('Defender', 'Full 4x4 Service', 'Complete off-road vehicle maintenance.', 45000, '5 Hours'),
  ('Defender', 'Suspension & Chassis Check', 'Heavy-duty suspension inspection.', 15000, '3 Hours'),
  ('Defender', 'Tire Rotation & Alignment', '4x4 wheel alignment and tire rotation.', 8500, '1.5 Hours'),
  ('Range Rover', 'Full Service', 'Complete luxury SUV maintenance.', 50000, '5 Hours'),
  ('Range Rover', 'Air Suspension Diagnostic', 'Air suspension system inspection.', 18500, '3 Hours'),
  ('Range Rover', 'AC Service', 'Climate control inspection and maintenance.', 12000, '2 Hours');

-- After you register your own account in the app, make it an admin:
--   update public.profiles set role = 'admin' where email = 'you@example.com';

-- Claim and release the whole team in the same transaction as the booking.
create function public.sync_job_team() returns trigger language plpgsql
set search_path = public as $$
declare
  previous bigint[] := '{}';
  candidate bigint;
begin
  if tg_op <> 'INSERT' then previous := old.mechanic_ids; end if;
  if tg_op = 'DELETE' then
    update mechanics set is_available = true where id = any(previous);
    return old;
  end if;
  if new.status in ('Ready for Pickup', 'Completed', 'Cancelled')
     or (new.status = 'Booked' and tg_op = 'UPDATE' and old.status <> 'Booked') then
    new.mechanic_ids := '{}';
  elsif new.status in ('Vehicle Received', 'Awaiting Parts', 'In Progress')
        and cardinality(new.mechanic_ids) = 0
        and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select id into candidate from mechanics where is_available order by id limit 1 for update skip locked;
    if candidate is null then raise exception 'All mechanics are busy.'; end if;
    new.mechanic_ids := array[candidate];
  end if;
  if cardinality(new.mechanic_ids) <> (select count(distinct id) from unnest(new.mechanic_ids) as ids(id)) then
    raise exception 'Invalid mechanic selection.';
  end if;
  foreach candidate in array new.mechanic_ids loop
    if not (candidate = any(previous)) then
      update mechanics set is_available = false where id = candidate and is_available;
      if not found then raise exception 'A selected mechanic is no longer available.'; end if;
    end if;
  end loop;
  update mechanics set is_available = true where id = any(previous) and not (id = any(new.mechanic_ids));
  new.assigned_mechanic_id := new.mechanic_ids[1];
  return new;
end;
$$;
create trigger booking_team before insert or update of status, mechanic_ids or delete on public.bookings
for each row execute function public.sync_job_team();
