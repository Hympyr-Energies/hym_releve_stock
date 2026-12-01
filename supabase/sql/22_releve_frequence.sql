-- =====================================================================
-- Relevés de stock · rythme de relevé réglable (hebdomadaire ou mensuel)
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS le script 20. Tout ou rien ; rejouable.
--
-- Ce que fait le script :
--   1. Crée rs_parametres (réglages partagés de l'outil) avec le rythme « mensuel » par défaut
--      (relevé de fin de mois, pratique actuelle). Un rythme déjà choisi n'est pas écrasé.
--   2. rs_definir_frequence(p_frequence) : seul un administrateur de l'outil change le rythme ;
--      chaque changement est tracé dans rs_journal (action « frequence_modifiee », avant / après).
--   3. Lecture du réglage pour les trois rôles de l'outil, aucune écriture directe.
-- La page fonctionne aussi sans ce script (rythme mensuel par défaut), mais le choix ne s'enregistre pas.
-- =====================================================================
begin;

-- ---------- 1. réglages ----------
create table if not exists public.rs_parametres (
  cle text primary key,
  valeur text not null,
  maj_le timestamptz not null default now(),
  maj_par_email text
);
comment on table public.rs_parametres is 'Relevés de stock : réglages partagés (rythme de relevé). Écrit uniquement par rs_definir_frequence.';
insert into public.rs_parametres (cle, valeur) values ('frequence', 'mensuel') on conflict (cle) do nothing;

alter table public.rs_parametres drop constraint if exists rs_parametres_frequence_check;
alter table public.rs_parametres add constraint rs_parametres_frequence_check
  check (cle <> 'frequence' or valeur in ('hebdomadaire', 'mensuel'));

-- ---------- 2. historique : nouvelle action ----------
alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire', 'frequence_modifiee'));

-- ---------- 3. changement de rythme (administrateur) ----------
create or replace function public.rs_definir_frequence(p_frequence text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_avant text;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent changer le rythme de relevé.' using errcode = '42501';
  end if;
  if p_frequence is null or p_frequence not in ('hebdomadaire', 'mensuel') then
    raise exception 'Rythme inconnu : choisissez hebdomadaire ou mensuel.' using errcode = '22023';
  end if;
  select valeur into v_avant from rs_parametres where cle = 'frequence' for update;
  if v_avant is not distinct from p_frequence then return p_frequence; end if;
  insert into rs_parametres (cle, valeur, maj_le, maj_par_email) values ('frequence', p_frequence, now(), nullif(v_email, ''))
  on conflict (cle) do update set valeur = excluded.valeur, maj_le = excluded.maj_le, maj_par_email = excluded.maj_par_email;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'frequence_modifiee', jsonb_build_object('avant', v_avant, 'apres', p_frequence));
  return p_frequence;
end $$;
revoke all on function public.rs_definir_frequence(text) from public, anon;
grant execute on function public.rs_definir_frequence(text) to authenticated;

-- ---------- 4. RLS ----------
alter table public.rs_parametres enable row level security;
revoke all on public.rs_parametres from anon, authenticated;
grant select on public.rs_parametres to authenticated;
drop policy if exists rs_parametres_lecture on public.rs_parametres;
create policy rs_parametres_lecture on public.rs_parametres for select to authenticated using (public.rs_peut_lire());

commit;

-- Vérification (lecture seule) : une ligne « frequence / mensuel ».
select cle, valeur, maj_le, maj_par_email from public.rs_parametres;
