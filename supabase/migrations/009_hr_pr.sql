-- HR (employee records, attendance, leave) and PR (announcements, review replies).
-- Run in the SQL Editor, for new and existing databases. Safe to run again.
-- Only the API (service role) reads or writes these tables.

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

notify pgrst, 'reload schema';
