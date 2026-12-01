-- Les visiteurs sans compte peuvent écrire, à condition de laisser une adresse e-mail
create policy "message d'un visiteur" on public.messages for insert to anon
  with check (auteur is null and email is not null and lu = false);
grant insert on public.messages to anon;
