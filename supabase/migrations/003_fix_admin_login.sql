-- Restore missing profiles without changing account roles.
-- Safe to run more than once.

-- 1. Accounts created before the signup trigger existed have no profile row,
--    so the API answers "Profile not found." Create the missing rows.
insert into public.profiles (id, email, name, phone)
select u.id, u.email,
       coalesce(u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'full_name'),
       u.raw_user_meta_data ->> 'phone'
from auth.users u
where u.email is not null
  and not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
