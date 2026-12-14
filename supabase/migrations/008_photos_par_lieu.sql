-- Plusieurs photos par lieu : chaque visiteur peut ajouter les siennes,
-- dans la limite de 10 photos par personne et par lieu (en plus de la limite de 20 par jour).
create or replace function private.limite_photos_par_lieu()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.auteur is null or exists (select 1 from public.admins where user_id = new.auteur) then
    return new;
  end if;
  if (select count(*) from public.photos where auteur = new.auteur and lieu_id = new.lieu_id) >= 10 then
    raise exception 'Limite atteinte : 10 photos maximum par personne pour un même lieu.';
  end if;
  return new;
end $$;
revoke execute on function private.limite_photos_par_lieu() from public, anon, authenticated;

create trigger photos_par_lieu before insert on public.photos
  for each row execute function private.limite_photos_par_lieu();
