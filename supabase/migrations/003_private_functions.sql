-- Les fonctions utilisées par les règles d'accès sortent du schéma exposé par l'API
create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.is_admin() set schema private;
alter function public.note_statut(uuid) set schema private;
alter function public.lieu_masque(uuid) set schema private;
alter function public.photo_masquee(uuid) set schema private;
alter function public.handle_new_user() set schema private;
alter function public.check_vote() set schema private;

create or replace function private.lieu_masque(p_lieu uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    where n.lieu_id = p_lieu and n.cible = 'lieu' and n.motif <> 'correction'
      and private.note_statut(n.id) = 'validee'
  );
$$;

create or replace function private.photo_masquee(p_photo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    where n.photo_id = p_photo and n.cible = 'photo' and private.note_statut(n.id) = 'validee'
  );
$$;
