begin;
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

notify pgrst, 'reload schema';
commit;
