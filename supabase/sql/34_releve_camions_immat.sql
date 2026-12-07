-- =====================================================================
-- Relevés de stock · liste des immatriculations des camions (liste déroulante de la partie Camions)
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS les scripts 20 à 33. Tout ou rien ; rejouable.
--
-- Ce que fait le script :
--   1. table rs_camions : une immatriculation par camion, lue par tous ceux qui ont accès à l'outil ;
--   2. les 28 immatriculations de départ (non réinsérées si déjà présentes, jamais écrasées) ;
--   3. rs_camion_ajouter / rs_camion_modifier / rs_camion_supprimer : réservés aux administrateurs
--      de l'outil, tracés dans rs_journal (onglet Historique).
-- La liste ne sert qu'à la saisie : un relevé garde le texte de l'immatriculation saisie. Modifier ou
-- supprimer une immatriculation ne change donc aucun relevé enregistré. « Personnaliser » reste possible.
-- =====================================================================
begin;

-- ---------- 1. table ----------
create table if not exists public.rs_camions (
  immat         text primary key check (immat ~ '^[A-Z0-9]([A-Z0-9 -]{0,18}[A-Z0-9])?$'),
  cree_le       timestamptz not null default now(),
  cree_par_email text
);
alter table public.rs_camions enable row level security;
drop policy if exists rs_camions_lecture on public.rs_camions;
create policy rs_camions_lecture on public.rs_camions for select to authenticated using (public.rs_peut_lire());
revoke all on public.rs_camions from anon, authenticated;
grant select on public.rs_camions to authenticated;

-- ---------- 2. immatriculations de départ ----------
insert into public.rs_camions (immat) values
  ('EJ-664-PX'), ('FE-336-ST'), ('EH-491-FP'), ('EH-171-FJ'), ('FV-901-WB'), ('EH-954-GK'), ('GP-777-FV'),
  ('GT-151-NZ'), ('EJ-545-RQ'), ('EH-038-CX'), ('EV-863-MT'), ('BB-054-PG'), ('GV-539-CS'), ('FV-266-XP'),
  ('CN-519-MJ'), ('DT-010-WH'), ('BM-959-HR'), ('BF-584-SW'), ('ES-975-ZP'), ('CG-943-LD'), ('CS-426-MW'),
  ('GT-088-ZL'), ('GB-039-WA'), ('ER-787-ZJ'), ('HB-669-YN'), ('HB-786-YD'), ('CL-222-JD'), ('GT-664-ZK')
on conflict (immat) do nothing;

-- ---------- 3. gestion par les administrateurs ----------
alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire',
  'frequence_modifiee', 'depot_cree', 'depot_modifie', 'depot_desactive', 'depot_reactive', 'depot_supprime',
  'reappro_modifie', 'camion_ajoute', 'camion_modifie', 'camion_supprime'));

-- Mise en forme commune : majuscules, espaces réduits, tirets « - » ; contrôle du format.
create or replace function public.rs_immat(p text)
returns text language plpgsql immutable set search_path = public as $$
declare v text := upper(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[‐‑‒–—_]', '-', 'g'), '\s+', ' ', 'g')));
begin
  if v = '' then raise exception 'Indiquez l''immatriculation.' using errcode = '22023'; end if;
  if v !~ '^[A-Z0-9]([A-Z0-9 -]{0,18}[A-Z0-9])?$' then
    raise exception 'Immatriculation « % » invalide : lettres, chiffres, tirets et espaces, 20 caractères au plus.', v using errcode = '22023';
  end if;
  return v;
end $$;

create or replace function public.rs_camion_ajouter(p_immat text)
returns text language plpgsql security definer set search_path = public as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v text;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les immatriculations.' using errcode = '42501';
  end if;
  v := public.rs_immat(p_immat);
  if exists (select 1 from rs_camions where immat = v) then
    raise exception 'L''immatriculation % est déjà dans la liste.', v using errcode = '23505';
  end if;
  insert into rs_camions (immat, cree_par_email) values (v, nullif(v_email, ''));
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'camion_ajoute', jsonb_build_object('immat', v));
  return v;
end $$;

create or replace function public.rs_camion_modifier(p_avant text, p_immat text)
returns text language plpgsql security definer set search_path = public as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v text; a text := upper(btrim(coalesce(p_avant, '')));
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les immatriculations.' using errcode = '42501';
  end if;
  v := public.rs_immat(p_immat);
  if not exists (select 1 from rs_camions where immat = a) then
    raise exception 'L''immatriculation % n''est plus dans la liste (supprimée entre-temps ?).', a using errcode = 'P0002';
  end if;
  if v = a then return v; end if;
  if exists (select 1 from rs_camions where immat = v) then
    raise exception 'L''immatriculation % est déjà dans la liste.', v using errcode = '23505';
  end if;
  update rs_camions set immat = v where immat = a;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'camion_modifie', jsonb_build_object('avant', a, 'immat', v));
  return v;
end $$;

create or replace function public.rs_camion_supprimer(p_immat text)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); a text := upper(btrim(coalesce(p_immat, '')));
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les immatriculations.' using errcode = '42501';
  end if;
  delete from rs_camions where immat = a;
  if not found then return; end if;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'camion_supprime', jsonb_build_object('immat', a));
end $$;

revoke all on function public.rs_immat(text), public.rs_camion_ajouter(text), public.rs_camion_modifier(text, text),
  public.rs_camion_supprimer(text) from public, anon;
grant execute on function public.rs_immat(text), public.rs_camion_ajouter(text), public.rs_camion_modifier(text, text),
  public.rs_camion_supprimer(text) to authenticated;

commit;

-- Vérification (lecture seule) : 28 immatriculations (ou votre liste actuelle).
select count(*) as camions, min(immat) as premiere, max(immat) as derniere from public.rs_camions;
