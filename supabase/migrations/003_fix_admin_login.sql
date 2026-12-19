-- Fix "can't log in to the admin app".
-- Run in Supabase: SQL Editor -> New query -> paste -> change the email below -> Run.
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

-- 2. Every new account is a customer, and the admin app refuses customers.
--    Promote your account (sign up first, email/password or Google).
update public.profiles
set role = 'admin'
where lower(email) = lower('you@example.com');   -- <-- your email here

-- 3. Check: your row should show role = admin.
select p.email, p.role, u.last_sign_in_at
from public.profiles p join auth.users u on u.id = p.id
order by p.role, p.email;
