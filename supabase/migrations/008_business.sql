-- Business details (name, address, phone, email) shown on invoices and edited in Settings > Business details.
-- Run in the SQL Editor, for new and existing databases. Safe to run again.
-- Only the API (service role) reads or writes this table.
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

notify pgrst, 'reload schema';
