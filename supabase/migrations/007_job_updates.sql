-- Workshop updates sent to the customer about a job (shown in My Service History and emailed).
-- Run in the SQL Editor, for new and existing databases. Safe to run again.
-- Only the API (service role) reads or writes this table.
create table if not exists public.job_updates (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings on delete cascade,
  message text not null check (length(message) between 1 and 1000),
  author text not null,
  created_at timestamptz not null default now()
);
create index if not exists job_updates_booking_idx on public.job_updates (booking_id, id);
alter table public.job_updates enable row level security;

notify pgrst, 'reload schema';
