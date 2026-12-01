-- Qui peut supprimer un fichier photo : son auteur, l'auteur du lieu auquel il est rattaché, ou un admin
create or replace function private.peut_supprimer_fichier(p_nom text)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    split_part(p_nom, '/', 1) = (select auth.uid())::text
    or private.is_admin()
    or exists (
      select 1 from public.photos p join public.lieux l on l.id = p.lieu_id
      where p.chemin = p_nom and l.auteur = (select auth.uid())
    );
$$;

drop policy if exists "supprimer ses fichiers ou admin" on storage.objects;
create policy "supprimer un fichier autorisé" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and private.peut_supprimer_fichier(name));

-- Fichiers du bucket qui ne sont plus rattachés à aucune photo (plus de 1 h, pour ignorer les envois en cours).
-- Fonction exposée volontairement : elle refuse tout appelant qui n'est pas administrateur.
create or replace function public.fichiers_orphelins()
returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'photos'
      and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.photos p where p.chemin = o.name);
end $$;

revoke execute on function public.fichiers_orphelins() from public, anon;
grant execute on function public.fichiers_orphelins() to authenticated;
