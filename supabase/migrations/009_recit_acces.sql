-- Contenu éditorial des fiches : un récit libre (histoire du lieu, ce qu'on y voit aujourd'hui, anecdotes)
-- et des infos pratiques (accès, horaires, lieu privé…). Modifiables par l'auteur du lieu ou un admin.
alter table public.lieux
  add column if not exists recit text check (char_length(recit) <= 3000),
  add column if not exists acces text check (char_length(acces) <= 600),
  add column if not exists modifie timestamptz;
