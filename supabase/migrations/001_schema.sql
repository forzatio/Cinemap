-- Cinemap : schéma, sécurité (RLS) et modération participative côté serveur

-- ---------- Profils ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  pseudo text not null check (char_length(pseudo) between 2 and 40),
  cree timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, pseudo)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'pseudo'), ''), split_part(new.email, '@', 1))
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Administrateurs ----------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- ---------- Lieux ----------
create table public.lieux (
  id uuid primary key default gen_random_uuid(),
  film text not null check (char_length(film) between 1 and 120),
  annee int check (annee between 1880 and 2100),
  realisateur text check (char_length(realisateur) <= 80),
  lieu text not null check (char_length(lieu) between 1 and 120),
  ville text check (char_length(ville) <= 80),
  pays text check (char_length(pays) <= 60),
  scene text check (char_length(scene) <= 600),
  lat double precision not null check (lat between -85 and 85),
  lng double precision not null check (lng between -180 and 180),
  auteur uuid references public.profiles (id) on delete set null default auth.uid(),
  cree timestamptz not null default now()
);

-- ---------- Photos ----------
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references public.lieux (id) on delete cascade,
  type text not null check (type in ('film', 'aujourdhui')),
  chemin text not null,            -- chemin dans le bucket « photos »
  auteur uuid references public.profiles (id) on delete set null default auth.uid(),
  cree timestamptz not null default now()
);
create index on public.photos (lieu_id);

-- ---------- Notes de la communauté ----------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  lieu_id uuid not null references public.lieux (id) on delete cascade,
  cible text not null check (cible in ('lieu', 'photo')),
  photo_id uuid references public.photos (id) on delete cascade,
  motif text not null check (motif in ('correction', 'faux', 'doublon', 'inapproprie', 'droits', 'mauvaise')),
  texte text not null check (char_length(texte) between 15 and 500),
  auteur uuid references public.profiles (id) on delete set null default auth.uid(),
  decision text check (decision in ('annulee')),
  cree timestamptz not null default now(),
  check ((cible = 'photo') = (photo_id is not null)),
  check (
    (cible = 'lieu'  and motif in ('correction', 'faux', 'doublon', 'inapproprie')) or
    (cible = 'photo' and motif in ('inapproprie', 'droits', 'mauvaise'))
  )
);
create index on public.notes (lieu_id);
create index on public.notes (photo_id);

create table public.note_votes (
  note_id uuid not null references public.notes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  valeur smallint not null check (valeur in (1, -1)),
  cree timestamptz not null default now(),
  primary key (note_id, user_id)
);
create index on public.note_votes (user_id);

-- Statut d'une note : 3 avis minimum, 70 % d'avis utiles pour valider, 70 % de négatifs pour rejeter
create or replace function public.note_statut(p_note uuid)
returns text language sql stable security definer set search_path = '' as $$
  with n as (select decision from public.notes where id = p_note),
       v as (
         select count(*) filter (where valeur = 1)::numeric as up, count(*)::numeric as total
         from public.note_votes where note_id = p_note
       )
  select case
    when (select decision from n) = 'annulee' then 'annulee'
    when v.total >= 3 and v.up / v.total >= 0.7 then 'validee'
    when v.total >= 3 and v.up / v.total <= 0.3 then 'rejetee'
    else 'en_attente'
  end from v;
$$;

-- Un contenu est masqué dès qu'une demande de retrait le visant est validée
create or replace function public.lieu_masque(p_lieu uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    where n.lieu_id = p_lieu and n.cible = 'lieu' and n.motif <> 'correction'
      and public.note_statut(n.id) = 'validee'
  );
$$;

create or replace function public.photo_masquee(p_photo uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    where n.photo_id = p_photo and n.cible = 'photo' and public.note_statut(n.id) = 'validee'
  );
$$;

-- Ni l'auteur de la note ni l'auteur du contenu visé ne peuvent voter
create or replace function public.check_vote()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n public.notes%rowtype;
  cible_auteur uuid;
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
  return new;
end $$;

create trigger note_votes_check
  before insert or update on public.note_votes
  for each row execute function public.check_vote();

-- Vue des notes avec leur décompte et leur statut
create view public.notes_v with (security_invoker = true) as
select n.*,
  coalesce(v.up, 0)::int as up,
  coalesce(v.down, 0)::int as down,
  public.note_statut(n.id) as statut
from public.notes n
left join (
  select note_id,
    count(*) filter (where valeur = 1) as up,
    count(*) filter (where valeur = -1) as down
  from public.note_votes group by note_id
) v on v.note_id = n.id;

-- ---------- Messages de contact ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  auteur uuid references public.profiles (id) on delete set null default auth.uid(),
  sujet text not null check (char_length(sujet) <= 60),
  texte text not null check (char_length(texte) between 5 and 2000),
  email text check (email is null or email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  lu boolean not null default false,
  cree timestamptz not null default now()
);
create index on public.messages (auteur);

-- ---------- Sécurité ----------
alter table public.profiles   enable row level security;
alter table public.admins     enable row level security;
alter table public.lieux      enable row level security;
alter table public.photos     enable row level security;
alter table public.notes      enable row level security;
alter table public.note_votes enable row level security;
alter table public.messages   enable row level security;

-- Profils : pseudos publics, chacun modifie le sien
create policy "profils lisibles" on public.profiles for select using (true);
create policy "modifier son profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Admins : chacun peut seulement savoir s'il en fait partie
create policy "voir son statut admin" on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

-- Lieux
create policy "lire les lieux visibles" on public.lieux for select
  using (not public.lieu_masque(id) or public.is_admin());
create policy "ajouter un lieu" on public.lieux for insert to authenticated
  with check (auteur = (select auth.uid()));
create policy "modifier son lieu" on public.lieux for update to authenticated
  using (auteur = (select auth.uid()) or public.is_admin())
  with check (auteur = (select auth.uid()) or public.is_admin());
create policy "supprimer son lieu" on public.lieux for delete to authenticated
  using (auteur = (select auth.uid()) or public.is_admin());

-- Photos
create policy "lire les photos visibles" on public.photos for select
  using ((not public.photo_masquee(id) and not public.lieu_masque(lieu_id)) or public.is_admin());
create policy "ajouter une photo" on public.photos for insert to authenticated
  with check (auteur = (select auth.uid()) and chemin like ((select auth.uid())::text || '/%'));
create policy "supprimer sa photo" on public.photos for delete to authenticated
  using (auteur = (select auth.uid()) or public.is_admin());

-- Notes : lisibles par tous, proposées par les membres, annulées par les admins
create policy "lire les notes" on public.notes for select using (true);
create policy "proposer une note" on public.notes for insert to authenticated
  with check (auteur = (select auth.uid()) and decision is null);
create policy "annuler une note (admin)" on public.notes for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "retirer sa note sans avis" on public.notes for delete to authenticated
  using (
    public.is_admin() or
    (auteur = (select auth.uid()) and not exists (select 1 from public.note_votes v where v.note_id = id))
  );

-- Votes : lisibles par tous, chacun gère le sien
create policy "lire les votes" on public.note_votes for select using (true);
create policy "voter" on public.note_votes for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "changer son vote" on public.note_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "retirer son vote" on public.note_votes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Messages : l'auteur voit les siens, les admins voient tout
create policy "envoyer un message" on public.messages for insert to authenticated
  with check (auteur = (select auth.uid()) and lu = false);
create policy "lire ses messages" on public.messages for select to authenticated
  using (auteur = (select auth.uid()) or public.is_admin());
create policy "marquer lu (admin)" on public.messages for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "supprimer un message (admin)" on public.messages for delete to authenticated
  using (public.is_admin());

-- Les fonctions internes ne sont pas appelables directement depuis l'API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.check_vote() from public, anon, authenticated;

-- ---------- Stockage des photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "supprimer ses fichiers ou admin" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
