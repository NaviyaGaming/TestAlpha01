-- Run once in SQL Editor if you created the DB before Google login was added.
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
