-- Participation sans compte (identités anonymes Supabase) : garde-fous côté serveur

-- 1) Une identité doit avoir au moins 24 h pour donner un avis (sauf administrateurs)
create or replace function private.check_vote()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n public.notes%rowtype;
  cible_auteur uuid;
  cree_le timestamptz;
begin
  select * into n from public.notes where id = new.note_id;
  if n.auteur = new.user_id then
    raise exception 'Tu ne peux pas voter sur ta propre note';
  end if;
  if n.cible = 'photo' then
    select auteur into cible_auteur from public.photos where id = n.photo_id;
  else
    select auteur into cible_auteur from public.lieux where id = n.lieu_id;
  end if;
  if cible_auteur = new.user_id then
    raise exception 'Tu ne peux pas voter sur une note qui vise ton contenu';
  end if;
  if n.decision = 'annulee' then
    raise exception 'Cette note a été annulée';
  end if;
  if not exists (select 1 from public.admins where user_id = new.user_id) then
    select created_at into cree_le from auth.users where id = new.user_id;
    if cree_le > now() - interval '24 hours' then
      raise exception 'Tu pourras donner ton avis 24 h après ta première participation';
    end if;
  end if;
  return new;
end $$;

-- 2) Limites par identité sur 24 h glissantes (sauf administrateurs)
create or replace function private.limite_quotidienne()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  maxi int := tg_argv[0]::int;
  nb int;
begin
  if new.auteur is null or exists (select 1 from public.admins where user_id = new.auteur) then
    return new;
  end if;
  execute format('select count(*) from public.%I where auteur = $1 and cree > now() - interval ''24 hours''', tg_table_name)
    into nb using new.auteur;
  if nb >= maxi then
    raise exception 'Limite atteinte : % maximum par jour. Réessaie demain.', maxi;
  end if;
  return new;
end $$;
revoke execute on function private.limite_quotidienne() from public, anon, authenticated;

create trigger lieux_limite  before insert on public.lieux  for each row execute function private.limite_quotidienne('10');
create trigger photos_limite before insert on public.photos for each row execute function private.limite_quotidienne('20');
create trigger notes_limite  before insert on public.notes  for each row execute function private.limite_quotidienne('5');

-- 3) Messages de contact : 5 par jour pour une identité
create trigger messages_limite before insert on public.messages for each row execute function private.limite_quotidienne('5');
