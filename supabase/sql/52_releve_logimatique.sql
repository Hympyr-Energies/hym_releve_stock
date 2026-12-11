-- Relevés de stock · stock Logimatique valorisé (onglet Données › Valeur du stock)
-- SQL Editor > Run, après les scripts 20 à 34. Tout ou rien ; rejouable.
-- Une ligne par arrêté, dépôt, produit. Import et suppression : admins, tracés.
begin;

create table if not exists public.rs_logimatique (
  arrete_le date not null,
  depot text not null check (depot ~ '^[A-Z0-9]{1,6}$'),
  produit text not null check (length(produit) between 1 and 20),
  designation text,
  mouvement_le date,
  m3 numeric(14,3) not null,
  prix_m3 numeric(14,3),
  total_ht numeric(16,2),
  importe_le timestamptz not null default now(),
  importe_par_email text,
  primary key (arrete_le, depot, produit)
);
alter table public.rs_logimatique enable row level security;
drop policy if exists rs_logimatique_lecture on public.rs_logimatique;
create policy rs_logimatique_lecture on public.rs_logimatique for select to authenticated using (public.rs_peut_lire());
revoke all on public.rs_logimatique from anon, authenticated;
grant select on public.rs_logimatique to authenticated;

alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire',
  'frequence_modifiee', 'depot_cree', 'depot_modifie', 'depot_desactive', 'depot_reactive', 'depot_supprime',
  'reappro_modifie', 'camion_ajoute', 'camion_modifie', 'camion_supprime',
  'logimatique_importe', 'logimatique_supprime'));

create or replace function public.rs_logimatique_importer(p_arrete date, p_lignes jsonb)
returns int language plpgsql security definer set search_path = public as $f$
declare e text := lower(coalesce(auth.jwt() ->> 'email', '')); n int; d text[];
begin
  if not public.rs_est_admin() then
    raise exception 'Réservé aux administrateurs.' using errcode = '42501';
  end if;
  if p_arrete is null then raise exception 'Indiquez la date d''arrêté.' using errcode = '22023'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'Aucune ligne à importer.' using errcode = '22023';
  end if;
  select array_agg(distinct upper(x ->> 'depot')) into d from jsonb_array_elements(p_lignes) x;
  delete from rs_logimatique where arrete_le = p_arrete and depot = any(d);
  insert into rs_logimatique (arrete_le, depot, produit, designation, mouvement_le, m3, prix_m3, total_ht, importe_par_email)
  select p_arrete, upper(x ->> 'depot'), upper(x ->> 'produit'), nullif(x ->> 'designation', ''),
    nullif(x ->> 'mouvement_le', '')::date, (x ->> 'm3')::numeric, nullif(x ->> 'prix_m3', '')::numeric,
    nullif(x ->> 'total_ht', '')::numeric, nullif(e, '')
  from jsonb_array_elements(p_lignes) x;
  get diagnostics n = row_count;
  insert into rs_journal (par, par_email, action, detail) values (auth.uid(), nullif(e, ''), 'logimatique_importe',
    jsonb_build_object('arrete_le', p_arrete, 'depots', to_jsonb(d), 'lignes', n));
  return n;
end $f$;

create or replace function public.rs_logimatique_supprimer(p_arrete date)
returns void language plpgsql security definer set search_path = public as $f$
declare e text := lower(coalesce(auth.jwt() ->> 'email', '')); n int;
begin
  if not public.rs_est_admin() then
    raise exception 'Réservé aux administrateurs.' using errcode = '42501';
  end if;
  delete from rs_logimatique where arrete_le = p_arrete;
  get diagnostics n = row_count;
  if n > 0 then
    insert into rs_journal (par, par_email, action, detail) values (auth.uid(), nullif(e, ''), 'logimatique_supprime',
      jsonb_build_object('arrete_le', p_arrete, 'lignes', n));
  end if;
end $f$;

revoke all on function public.rs_logimatique_importer(date, jsonb), public.rs_logimatique_supprimer(date) from public, anon;
grant execute on function public.rs_logimatique_importer(date, jsonb), public.rs_logimatique_supprimer(date) to authenticated;

commit;

select count(*) as lignes_logimatique from public.rs_logimatique;
