-- TorquePoint | Existing Supabase project only | TestAlpha01 3107879
-- Run this entire file in SQL Editor as the project owner. Do not rerun schema.sql.
-- No role promotions, package inserts, or stock imports. Existing services stay in place.
begin;

-- Google sign-ups send 'full_name' instead of 'name'.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'),
          new.raw_user_meta_data ->> 'phone');
  return new;
end $$;

-- Restore missing signup profiles only.
insert into public.profiles (id, email, name, phone)
select u.id, u.email,
       coalesce(u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'full_name'),
       u.raw_user_meta_data ->> 'phone'
from auth.users u
where u.email is not null
  and not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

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

-- Front-desk "staff" role: bookings, status, payments, calendar and chat in the admin app,
-- but no services, staff management or revenue figures.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('customer', 'mechanic', 'staff', 'admin'));

-- Convert single assignments once. Preserve manually unavailable mechanics and existing teams.
do $upgrade$
begin
  if not exists (select from information_schema.columns where table_schema='public'
    and table_name='bookings' and column_name='mechanic_ids') then
    alter table public.bookings add column mechanic_ids bigint[] not null default '{}';
    update public.bookings set mechanic_ids = array[assigned_mechanic_id]
      where assigned_mechanic_id is not null and status not in ('Ready for Pickup','Completed','Cancelled');
    update public.mechanics m set is_available=false
      where exists (select from public.bookings b where m.id=any(b.mechanic_ids));
  end if;
end $upgrade$;

-- Claim and release the whole team in the same transaction as the booking.
create or replace function public.sync_job_team() returns trigger language plpgsql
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
drop trigger if exists booking_team on public.bookings;
create trigger booking_team before insert or update of status, mechanic_ids or delete on public.bookings
for each row execute function public.sync_job_team();

-- Parts inventory in Supabase. Run in the SQL Editor (new installs too: schema.sql does not include it).
-- Safe to run again: it keeps existing data and brings tables and functions up to date.
-- Only the API (service role) reads or writes these tables; every stock change goes through inventory_save
-- so the check and the write happen in one transaction.


create table if not exists public.parts (
  id bigint generated always as identity primary key,
  sku text not null,
  name text not null,
  category text not null,
  supplier text not null default '',
  location text not null default '',
  cost integer not null check (cost >= 0),      -- cents
  price integer not null check (price >= 0),    -- cents
  minimum integer not null check (minimum >= 0),
  stock integer not null check (stock >= 0),
  version integer not null default 1,
  archived boolean not null default false
);
create unique index if not exists parts_sku on public.parts (upper(sku));

create table if not exists public.part_movements (
  id bigint generated always as identity primary key,
  part bigint not null references public.parts(id),
  sku text not null,
  name text not null,
  kind text not null,
  delta integer not null,
  balance integer not null,
  job bigint,
  note text not null,
  actor text not null,
  created timestamptz not null default now()
);
create index if not exists part_movements_part on public.part_movements (part, id);
create index if not exists part_movements_job on public.part_movements (job, id);

-- Parts billed to a job at that day's selling price; returns lower quantity. Paying freezes the invoice in bookings.
create table if not exists public.job_parts (
  issue bigint primary key references public.part_movements(id),
  job bigint not null references public.bookings(id) on delete cascade,
  part bigint not null references public.parts(id),
  quantity integer not null check (quantity >= 0),
  unit_price integer not null check (unit_price >= 0)   -- cents
);
create index if not exists job_parts_lookup on public.job_parts (job, part);

alter table public.parts enable row level security;
alter table public.part_movements enable row level security;
alter table public.job_parts enable row level security;

-- Errors with code IV400 / IV409 reach the admin as messages with that HTTP status.
create or replace function public.inventory_text(v jsonb, label text, lim int, optional boolean default false)
returns text language plpgsql immutable as $$
declare s text := case when jsonb_typeof(v) = 'string' then btrim(v #>> '{}') else '' end;
begin
  if (not optional and s = '') or length(s) > lim then
    raise exception using message = 'Check ' || label || '.', errcode = 'IV400';
  end if;
  return s;
end $$;

create or replace function public.inventory_count(v jsonb, lo int default 0)
returns int language plpgsql immutable as $$
declare s text := case when jsonb_typeof(v) in ('number', 'string') then v #>> '{}' end;
begin
  if s is null or s !~ '^\d{1,7}$' or s::int < lo then
    raise exception using message = format('Enter a whole quantity between %s and 9,999,999.', lo), errcode = 'IV400';
  end if;
  return s::int;
end $$;

create or replace function public.inventory_cents(v jsonb)
returns int language plpgsql immutable as $$
declare s text := case when jsonb_typeof(v) in ('number', 'string') then v #>> '{}' end;
begin
  -- 7 digits keeps cents inside an integer column (max Rs 21,474,836.47).
  if s is null or s !~ '^\d{1,7}(\.\d{1,2})?$' then
    raise exception using message = 'Enter a price from 0 to 9,999,999.99 with up to two decimal places.', errcode = 'IV400';
  end if;
  return round(s::numeric * 100)::int;
end $$;

create or replace function public.inventory_save(p_input jsonb, p_actor text)
returns public.parts language plpgsql set search_path = public as $$
declare
  v_kind text := p_input->>'kind';
  v_note text := inventory_text(p_input->'note', 'note', 240, true);
  v_old parts;
  v_part parts;
  v_delta int := 0;
  v_qty int;
  v_job bigint;
  v_used int;
  v_issue bigint;
  v_left int;
  v_line job_parts;
  v_move bigint;
begin
  if v_kind is distinct from 'create' then
    select * into v_old from parts
    where id = substring(p_input->>'id' from '^\d{1,18}$')::bigint for update;
    if v_old.id is null or v_old.version is distinct from substring(p_input->>'version' from '^\d{1,9}$')::int then
      raise exception using message = 'This part changed. Close this window and reopen it to try again.', errcode = 'IV409';
    end if;
    if v_old.archived and v_kind not in ('restore', 'return') then
      raise exception using message = 'Restore this part first.', errcode = 'IV400';
    end if;
  end if;

  if v_kind in ('create', 'edit') then
    if v_kind = 'create' then
      insert into parts (sku, name, category, supplier, location, cost, price, minimum, stock)
      values (upper(inventory_text(p_input->'sku', 'part number', 48)), inventory_text(p_input->'name', 'part name', 100),
        inventory_text(p_input->'category', 'category', 60), inventory_text(p_input->'supplier', 'supplier', 100, true),
        inventory_text(p_input->'location', 'shelf', 50, true), inventory_cents(p_input->'cost'),
        inventory_cents(p_input->'price'), inventory_count(p_input->'minimum'), inventory_count(p_input->'stock'))
      returning * into v_part;
      v_delta := v_part.stock;
    else
      update parts set sku = upper(inventory_text(p_input->'sku', 'part number', 48)),
        name = inventory_text(p_input->'name', 'part name', 100),
        category = inventory_text(p_input->'category', 'category', 60),
        supplier = inventory_text(p_input->'supplier', 'supplier', 100, true),
        location = inventory_text(p_input->'location', 'shelf', 50, true),
        cost = inventory_cents(p_input->'cost'), price = inventory_cents(p_input->'price'),
        minimum = inventory_count(p_input->'minimum')
      where id = v_old.id;
    end if;
  elsif v_kind in ('archive', 'restore') then
    if v_old.stock > 0 then
      raise exception using message = 'Only empty stock can be archived.', errcode = 'IV400';
    end if;
    update parts set archived = (v_kind = 'archive') where id = v_old.id;
  else
    if v_kind is null or v_kind not in ('receive', 'issue', 'return', 'count') then
      raise exception using message = 'Unknown stock action.', errcode = 'IV400';
    end if;
    v_qty := inventory_count(p_input->'quantity', case when v_kind = 'count' then 0 else 1 end);
    v_delta := case v_kind when 'count' then v_qty - v_old.stock when 'issue' then -v_qty else v_qty end;
    if v_delta = 0 then
      raise exception using message = 'Stock already matches this count.', errcode = 'IV400';
    end if;
    if v_old.stock + v_delta < 0 then
      raise exception using message = 'Not enough stock.', errcode = 'IV409';
    end if;
    if v_old.stock + v_delta > 9999999 then
      raise exception using message = 'Enter a whole quantity between 0 and 9,999,999.', errcode = 'IV400';
    end if;
    if v_kind in ('issue', 'return') and coalesce(p_input->>'job', '') <> ''
       and p_input->'job' not in ('0'::jsonb, 'false'::jsonb) then
      v_job := substring(p_input->>'job' from '^[1-9]\d{0,17}$')::bigint;
      if v_job is null then
        raise exception using message = 'Invalid job number.', errcode = 'IV400';
      end if;
      if v_kind = 'return' then
        select -sum(m.delta) into v_used from part_movements m where m.part = v_old.id and m.job = v_job;
        if v_qty > coalesce(v_used, 0) then
          raise exception using message = 'Cannot return more than this job used.', errcode = 'IV400';
        end if;
        -- Job Cards picks one invoice line; other returns credit the newest issues first, then unbilled older stock.
        v_issue := substring(p_input->>'issue' from '^\d{1,18}$')::bigint;
        if p_input->>'issue' is not null and v_issue is null then
          raise exception using message = 'Invalid invoice line.', errcode = 'IV400';
        end if;
        v_left := v_qty;
        for v_line in select * from job_parts j where j.job = v_job and j.part = v_old.id and j.quantity > 0
            and (v_issue is null or j.issue = v_issue) order by j.issue desc for update loop
          update job_parts set quantity = quantity - least(v_left, v_line.quantity) where issue = v_line.issue;
          v_left := v_left - least(v_left, v_line.quantity);
          exit when v_left = 0;
        end loop;
        if v_left > 0 and v_issue is not null then
          raise exception using message = 'That quantity is no longer on the invoice.', errcode = 'IV409';
        end if;
        update parts set archived = false where id = v_old.id;
      end if;
    elsif v_kind = 'return' or (v_kind <> 'receive' and v_note = '') then
      raise exception using errcode = 'IV400', message =
        case when v_kind = 'return' then 'Enter a job number.' else 'Add a reason for this stock change.' end;
    end if;
    update parts set stock = stock + v_delta where id = v_old.id;
  end if;

  if v_old.id is not null then
    update parts set version = version + 1 where id = v_old.id returning * into v_part;
  end if;
  insert into part_movements (part, sku, name, kind, delta, balance, job, note, actor)
  values (v_part.id, v_part.sku, v_part.name, v_kind, v_delta, v_part.stock, v_job, v_note, p_actor)
  returning id into v_move;
  if v_kind = 'issue' and v_job is not null then
    -- bookings.price is numeric(12,2): keep services + parts under 10,000,000,000.00.
    if (select round(price * 100) from bookings where id = v_job)
       + (select coalesce(sum(quantity::bigint * unit_price), 0) from job_parts where job = v_job)
       + v_qty::bigint * v_part.price >= 1e12 then
      raise exception using message = 'Invoice exceeds the maximum amount.', errcode = 'IV400';
    end if;
    insert into job_parts (issue, job, part, quantity, unit_price) values (v_move, v_job, v_part.id, v_qty, v_part.price);
  end if;
  return v_part;
exception when unique_violation then
  raise exception using message = 'That part number already exists. Check archived parts too.', errcode = 'IV409';
end $$;

-- Load a parts list: new SKUs are added, existing ones updated and their stock set by a logged count.
-- All rows or none: any bad row cancels the whole import and lists every problem.
create or replace function public.inventory_import(p_rows jsonb, p_actor text)
returns jsonb language plpgsql set search_path = public as $$
declare
  r jsonb;
  n int := 1;
  v_old parts;
  v_part parts;
  added int := 0;
  updated int := 0;
  problems text[] := '{}';
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    begin
      select * into v_old from parts where upper(sku) = upper(btrim(r->>'sku'));
      if v_old.id is null then
        perform inventory_save(r || '{"kind": "create", "note": "Imported"}', p_actor);
        added := added + 1;
      else
        v_part := inventory_save(r || jsonb_build_object('kind', 'edit', 'id', v_old.id, 'version', v_old.version), p_actor);
        if v_part.stock <> inventory_count(r->'stock') then
          perform inventory_save(jsonb_build_object('kind', 'count', 'id', v_part.id, 'version', v_part.version,
            'quantity', r->'stock', 'note', 'Imported stock count'), p_actor);
        end if;
        updated := updated + 1;
      end if;
    exception when others then
      problems := problems || format('Row %s (%s): %s', n, coalesce(nullif(r->>'sku', ''), 'no SKU'), sqlerrm);
    end;
  end loop;
  if cardinality(problems) > 0 then
    raise exception using message = 'Nothing imported. ' || array_to_string(problems, E'\n'), errcode = 'IV400';
  end if;
  return jsonb_build_object('added', added, 'updated', updated);
end $$;

revoke all on function public.inventory_text, public.inventory_count, public.inventory_cents,
  public.inventory_save, public.inventory_import from public, anon, authenticated;
grant execute on function public.inventory_text, public.inventory_count, public.inventory_cents,
  public.inventory_save, public.inventory_import to service_role;

-- 007: workshop updates sent to the customer about a job (My Service History + email). API only.
create table if not exists public.job_updates (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings on delete cascade,
  message text not null check (length(message) between 1 and 1000),
  author text not null,
  created_at timestamptz not null default now()
);
create index if not exists job_updates_booking_idx on public.job_updates (booking_id, id);
alter table public.job_updates enable row level security;

-- 008: business details shown on invoices (Settings > Business details). API only.
create table if not exists public.business (
  id int primary key default 1 check (id = 1),
  name text not null default 'TorquePoint Service Center',
  address text not null default '124 Galle Road, Colombo',
  phone text not null default '+94 11 234 5678',
  email text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.business (id) values (1) on conflict do nothing;
alter table public.business enable row level security;
grant select, insert, update on public.business to service_role;

-- 009: HR (employees, attendance, leave) and PR (announcements, review replies). API only.

-- HR: people who work at the workshop, whether or not they have a login.
create table if not exists public.employees (
  id bigint generated always as identity primary key,
  name text not null,
  job_title text not null,
  phone text,
  email text,
  nic text,
  address text,
  join_date date not null default current_date,
  basic_salary numeric(12, 2) not null default 0 check (basic_salary >= 0),
  emergency_contact text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  employee_id bigint not null references public.employees on delete cascade,
  date date not null,
  status text not null check (status in ('present', 'half-day', 'absent', 'leave')),
  check_in time,
  check_out time,
  primary key (employee_id, date)
);

create table if not exists public.leave_requests (
  id bigint generated always as identity primary key,
  employee_id bigint not null references public.employees on delete cascade,
  type text not null check (type in ('annual', 'casual', 'sick', 'unpaid')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  days integer not null check (days > 0),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists leave_requests_start_idx on public.leave_requests (start_date);

-- PR: announcements and promotions shown on the customer site.
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  kind text not null default 'announcement' check (kind in ('announcement', 'promotion')),
  title text not null check (length(title) between 1 and 120),
  body text,
  starts_on date not null default current_date,
  ends_on date check (ends_on is null or ends_on >= starts_on),
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- PR: the workshop's public reply to a customer review.
alter table public.ratings add column if not exists reply text;
alter table public.ratings add column if not exists replied_at timestamptz;

alter table public.employees enable row level security;
alter table public.attendance enable row level security;
alter table public.leave_requests enable row level security;
alter table public.announcements enable row level security;
grant select, insert, update, delete on public.employees, public.attendance, public.leave_requests, public.announcements to service_role;

-- Workshop app (staff-app): migration 010.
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

-- Let the API embed job_parts and job_updates in bookings queries straight away.
notify pgrst, 'reload schema';

grant select, insert, update on public.parts, public.part_movements, public.job_parts to service_role;
grant select, insert on public.job_updates to service_role;
commit;

select exists(select from pg_trigger where tgrelid='public.bookings'::regclass
  and tgname='booking_team' and tgenabled <> 'D') as team_trigger_enabled,
  (select count(mechanic_ids) from public.bookings) as bookings_with_team_field,
  (select count(*) from public.service_packages) as services,
  (select count(*) from public.parts) as inventory_items,
  (select count(*) from public.job_parts) as job_part_lines,
  (select count(*) from public.job_updates) as job_updates,
  (select name from public.business where id = 1) as business_name,
  (select count(*) from public.employees) as employees,
  (select count(*) from public.announcements) as announcements;
