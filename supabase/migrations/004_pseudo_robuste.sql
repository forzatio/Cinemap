-- Un pseudo trop court ou trop long ne doit jamais bloquer l'inscription
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'pseudo'), ''), split_part(new.email, '@', 1)), 40);
begin
  if p is null or char_length(p) < 2 then
    p := 'membre-' || left(new.id::text, 6);
  end if;
  insert into public.profiles (id, pseudo) values (new.id, p);
  return new;
end $$;
