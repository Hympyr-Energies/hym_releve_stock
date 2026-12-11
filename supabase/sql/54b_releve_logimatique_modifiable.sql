-- Relevés de stock · lignes Logimatique modifiables (Valeur du stock), demande de Quentin du 11/12/2026
-- SQL Editor > Run, après 52 et 54a. Rejouable. Admins seulement, tout est tracé (valeur d'avant comprise).
begin;

alter table public.rs_logimatique add column if not exists m3_import numeric(14,3);
alter table public.rs_logimatique add column if not exists prix_import numeric(14,3);
alter table public.rs_logimatique add column if not exists origine text not null default 'import';
alter table public.rs_logimatique add column if not exists modifie_le timestamptz;
alter table public.rs_logimatique add column if not exists modifie_par_email text;

alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire',
  'frequence_modifiee', 'depot_cree', 'depot_modifie', 'depot_desactive', 'depot_reactive', 'depot_supprime',
  'reappro_modifie', 'camion_ajoute', 'camion_modifie', 'camion_supprime',
  'logimatique_importe', 'logimatique_supprime', 'logimatique_modifie', 'logimatique_retire'));

-- Modifie une ligne (quantité m³, prix €/m³), ou l'ajoute si elle n'existe pas. Valeur = m³ × prix.
create or replace function public.rs_logimatique_ligne(p_arrete date, p_depot text, p_produit text,
  p_designation text, p_m3 numeric, p_prix numeric)
returns void language plpgsql security definer set search_path = public as $f$
declare e text := lower(coalesce(auth.jwt() ->> 'email', '')); a rs_logimatique; d text := upper(btrim(p_depot));
  pr text := upper(btrim(p_produit));
begin
  if not public.rs_est_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  if d !~ '^[A-Z0-9]{1,6}$' or pr !~ '^[A-Z0-9]{1,20}$' then
    raise exception 'Dépôt ou code produit invalide.' using errcode = '22023'; end if;
  if p_m3 is null or p_prix is null or p_prix < 0 then
    raise exception 'Indiquez la quantité et un prix positif.' using errcode = '22023'; end if;
  select * into a from rs_logimatique where arrete_le = p_arrete and depot = d and produit = pr;
  if found then
    update rs_logimatique set m3 = p_m3, prix_m3 = p_prix, total_ht = round(p_m3 * p_prix, 2),
      designation = coalesce(nullif(btrim(p_designation), ''), designation),
      m3_import = coalesce(m3_import, a.m3), prix_import = coalesce(prix_import, a.prix_m3),
      modifie_le = now(), modifie_par_email = nullif(e, '')
    where arrete_le = p_arrete and depot = d and produit = pr;
  else
    insert into rs_logimatique (arrete_le, depot, produit, designation, m3, prix_m3, total_ht, origine,
      importe_par_email, modifie_le, modifie_par_email)
    values (p_arrete, d, pr, nullif(btrim(p_designation), ''), p_m3, p_prix, round(p_m3 * p_prix, 2), 'saisie',
      nullif(e, ''), now(), nullif(e, ''));
  end if;
  insert into rs_journal (par, par_email, action, detail) values (auth.uid(), nullif(e, ''), 'logimatique_modifie',
    jsonb_build_object('arrete_le', p_arrete, 'depot', d, 'produit', pr, 'm3', p_m3, 'prix_m3', p_prix,
      'm3_avant', a.m3, 'prix_avant', a.prix_m3, 'ajout', a.depot is null));
end $f$;

create or replace function public.rs_logimatique_retirer(p_arrete date, p_depot text, p_produit text)
returns void language plpgsql security definer set search_path = public as $f$
declare e text := lower(coalesce(auth.jwt() ->> 'email', '')); a rs_logimatique;
begin
  if not public.rs_est_admin() then raise exception 'Réservé aux administrateurs.' using errcode = '42501'; end if;
  delete from rs_logimatique where arrete_le = p_arrete and depot = upper(p_depot) and produit = upper(p_produit)
    returning * into a;
  if a.depot is null then return; end if;
  insert into rs_journal (par, par_email, action, detail) values (auth.uid(), nullif(e, ''), 'logimatique_retire',
    jsonb_build_object('arrete_le', p_arrete, 'depot', a.depot, 'produit', a.produit, 'copie', to_jsonb(a)));
end $f$;

revoke all on function public.rs_logimatique_ligne(date, text, text, text, numeric, numeric),
  public.rs_logimatique_retirer(date, text, text) from public, anon;
grant execute on function public.rs_logimatique_ligne(date, text, text, text, numeric, numeric),
  public.rs_logimatique_retirer(date, text, text) to authenticated;

commit;
