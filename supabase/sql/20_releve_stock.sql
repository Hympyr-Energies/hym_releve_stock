-- =====================================================================
-- Portail Hympyr · nouvel outil « Relevés de stock » (dépôts Hympyr Energies)
--
-- À coller dans Supabase > SQL Editor, puis Run. Tout ou rien : en cas d'erreur, rien n'est appliqué.
-- Rejouable : relancer le script ne supprime ni les relevés, ni l'historique, ni les fiches des dépôts
-- (une fiche existante est conservée telle qu'elle a été modifiée dans l'onglet Dépôts).
--
-- Ce que fait le script :
--   1. Déclare l'outil dans le portail (tuile, renommage, tickets) avec trois rôles :
--        lecteur  consulte les relevés, les données et les archives ;
--        saisie   enregistre un nouveau relevé ;
--        admin    enregistre, modifie et supprime un relevé.
--   2. Donne l'accès administrateur à quentin.d@hympyr.fr.
--   3. Crée les tables de l'outil :
--        rs_fiches    les lignes de la fiche de chaque dépôt (cuves, capacités, camions, conso interne) ;
--        rs_releves   chaque relevé, avec une copie de la fiche du jour : l'archive se relit à l'identique
--                     même si la fiche du dépôt change plus tard ;
--        rs_journal   historique horodaté de chaque action (relevé enregistré, modifié, supprimé, accès).
--   4. Les contrôles sont faits par la base (rs_normaliser) : nombre positif, deux décimales au plus,
--      pas plus que la capacité de la cuve, un seul relevé par dépôt et par date.
--   5. Droits : lecture pour les trois rôles ; écriture uniquement par les fonctions rs_enregistrer_releve
--      (saisie, admin), rs_modifier_releve et rs_supprimer_releve (admin), toutes tracées dans rs_journal.
-- =====================================================================
begin;

-- ---------- 1. l'outil dans le portail ----------
insert into public.portail_outils (slug, nom, description, url, marque, pole, roles_possibles, statut, ordre)
values ('releve_stock', 'Relevés de stock',
        'Saisie, archivage et suivi des relevés de stock des dépôts Hympyr Energies.',
        'https://hympyr-energies.github.io/hym_releve_stock/', 'energies', 'logistique',
        '{lecteur,saisie,admin}', 'actif', 70)
on conflict (slug) do update set url = excluded.url, roles_possibles = excluded.roles_possibles;
-- (le nom et la description ne sont pas écrasés : ils se changent dans Administration > Outils)

-- ---------- 2. tables ----------
create table if not exists public.rs_fiches (
  code int primary key check (code between 1 and 99),
  nom text not null,
  court text not null,
  jauge boolean not null default false,          -- colonne « Relevé jauge » (Saint-Paul-Cap-de-Joux)
  lignes jsonb not null check (jsonb_typeof(lignes) = 'array'),
  ordre int not null default 0,
  maj_le timestamptz not null default now()
);
comment on table public.rs_fiches is 'Relevés de stock : fiche de chaque dépôt (lignes, produits, capacités en m³).';

create table if not exists public.rs_releves (
  id bigint generated always as identity primary key,
  depot_code int not null references public.rs_fiches(code),
  date_stock date not null,
  releve_par text,
  commentaire text,
  jauge boolean not null default false,
  lignes jsonb not null,                         -- copie de la fiche du dépôt au moment du relevé
  valeurs jsonb not null,                        -- { id_ligne: { litres, prix, jauge, obs, immat, FOD, GO, GNR } }
  totaux jsonb not null,                         -- litres par produit (cuves + camions)
  cree_le timestamptz not null default now(),
  cree_par uuid,
  cree_par_email text not null,
  modifie_le timestamptz,
  modifie_par_email text,
  unique (depot_code, date_stock)
);
comment on table public.rs_releves is 'Relevés de stock : un relevé par dépôt et par date, avec la fiche du jour.';
create index if not exists rs_releves_date on public.rs_releves (date_stock desc);

create table if not exists public.rs_journal (
  id bigint generated always as identity primary key,
  le timestamptz not null default now(),
  par uuid,
  par_email text,
  action text not null check (action in ('releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire')),
  detail jsonb not null default '{}'::jsonb
);
comment on table public.rs_journal is 'Relevés de stock : historique horodaté. Écrit uniquement par la base (fonctions et triggers).';
create index if not exists rs_journal_le on public.rs_journal (le desc);

-- ---------- 3. fiches des dépôts (validées le 01/12/2026) ----------
-- Généré depuis js/config.js (tests/sql.test.mjs vérifie que les deux sont identiques).
insert into public.rs_fiches (code, nom, court, jauge, lignes, ordre) values
  (1, 'Labastide-Saint-Sernin', 'Labastide', false, '[{"id":"1-GO1","section":"Gazole","type":"cuve","produit":"GO","capacite":70,"cuve":"Cuve 1","alx":"106"},{"id":"1-HVO2","section":"Gazole","type":"cuve","produit":"HVO","capacite":35,"cuve":"Cuve 2","alx":"107"},{"id":"1-GO3","section":"Gazole","type":"cuve","produit":"GO","capacite":35,"cuve":"Cuve 3","alx":"108"},{"id":"1-GO4","section":"Gazole","type":"cuve","produit":"GO","capacite":70,"cuve":"Cuve 4","alx":"109"},{"id":"1-XTL","section":"GNR","type":"cuve","produit":"GNRXTL","capacite":120,"alx":"102"},{"id":"1-GNR4","section":"GNR","type":"cuve","produit":"GNR","capacite":120,"cuve":"Cuve 4","alx":"104"},{"id":"1-GNR5","section":"GNR","type":"cuve","produit":"GNR","capacite":120,"cuve":"Cuve 5","alx":"105"},{"id":"1-F4S1","section":"Fioul","type":"cuve","produit":"FOD4S","capacite":60,"cuve":"Cuve 1","alx":"101"},{"id":"1-FOD3","section":"Fioul","type":"cuve","produit":"FOD","capacite":60,"cuve":"Cuve 3","alx":"103"},{"id":"1-CAM1","section":"Camions","type":"camion"},{"id":"1-CAM2","section":"Camions","type":"camion"},{"id":"1-CAM3","section":"Camions","type":"camion"},{"id":"1-CONSO","section":"Consommation interne et divers","type":"divers","libelle":"Cuve consommation","capacite":15},{"id":"1-CI","section":"Consommation interne et divers","type":"divers","libelle":"Conso interne Labastide","prix":true},{"id":"1-ADD","section":"Consommation interne et divers","type":"divers","libelle":"Additif"}]'::jsonb, 10),
  (2, 'Saint-Sulpice', 'Saint-Sulpice', false, '[{"id":"2-FOD","section":"Fioul","type":"cuve","produit":"FOD","capacite":40,"alx":"8101"},{"id":"2-F4S","section":"Fioul","type":"cuve","produit":"FOD4S","capacite":40},{"id":"2-GO","section":"Gazole","type":"cuve","produit":"GO","capacite":40,"alx":"8103"},{"id":"2-GOA","section":"Gazole","type":"cuve","produit":"GO","capacite":50,"cuve":"Cuve aérienne"},{"id":"2-GNR","section":"GNR","type":"jumelles","produit":"GNR","capacites":[60,60],"alx":"8102"},{"id":"2-CAM1","section":"Camions","type":"camion"},{"id":"2-CAM2","section":"Camions","type":"camion"},{"id":"2-CAM3","section":"Camions","type":"camion"},{"id":"2-CONSO","section":"Consommation interne et divers","type":"divers","libelle":"Cuve conso","capacite":20},{"id":"2-CIH","section":"Consommation interne et divers","type":"divers","libelle":"Conso interne Hympyr","prix":true},{"id":"2-CIA","section":"Consommation interne et divers","type":"divers","libelle":"Conso interne Assainissement","prix":true},{"id":"2-ADD","section":"Consommation interne et divers","type":"divers","libelle":"Additif"}]'::jsonb, 20),
  (3, 'Villemur-sur-Tarn', 'Villemur', false, '[{"id":"3-FOD","section":"Fioul","type":"cuve","produit":"FOD","capacite":60},{"id":"3-F4S","section":"Fioul","type":"cuve","produit":"FOD4S","capacite":60},{"id":"3-GNR40","section":"GNR","type":"cuve","produit":"GNR","capacite":40},{"id":"3-GNR20","section":"GNR","type":"cuve","produit":"GNR","capacite":20},{"id":"3-CONSO","section":"Consommation interne et divers","type":"divers","libelle":"Cuve conso","capacite":1},{"id":"3-CI","section":"Consommation interne et divers","type":"divers","libelle":"Conso interne"},{"id":"3-ADD","section":"Consommation interne et divers","type":"divers","libelle":"Additif"}]'::jsonb, 30),
  (4, 'Montréjeau', 'Montréjeau', false, '[{"id":"4-GOE","section":"Gazole","type":"cuve","produit":"GOEFF","capacite":15,"alx":"6512"},{"id":"4-GNR","section":"GNR","type":"cuve","produit":"GNR","capacite":40,"alx":"6511"},{"id":"4-FOD","section":"Fioul","type":"cuve","produit":"FOD","capacite":25,"alx":"6513"},{"id":"4-ADD","section":"Divers","type":"divers","libelle":"Additif"}]'::jsonb, 40),
  (5, 'Lannemezan', 'Lannemezan', false, '[{"id":"5-FOD","section":"Fioul","type":"cuve","produit":"FOD","capacite":80,"alx":"6502"},{"id":"5-GNR","section":"GNR","type":"cuve","produit":"GNR","capacite":40,"alx":"6501"},{"id":"5-GOE","section":"Gazole","type":"cuve","produit":"GOEFF","capacite":40,"alx":"6503"},{"id":"5-ADD","section":"Divers","type":"divers","libelle":"Additif"}]'::jsonb, 50),
  (7, 'Saint-Paul-Cap-de-Joux', 'Saint-Paul', true, '[{"id":"7-GO","section":"Gazole","type":"cuve","produit":"GO","capacite":40,"alx":"20","note":"Relevé manuel"},{"id":"7-FOD","section":"Fioul","type":"cuve","produit":"FOD","capacite":60,"alx":"21"},{"id":"7-GNR","section":"GNR","type":"cuve","produit":"GNR","capacite":60,"alx":"22"},{"id":"7-CAM1","section":"Camions","type":"camion"},{"id":"7-CAM2","section":"Camions","type":"camion"},{"id":"7-CAM3","section":"Camions","type":"camion"},{"id":"7-CI","section":"Consommation interne et divers","type":"divers","libelle":"Conso interne gazole"},{"id":"7-ADD","section":"Consommation interne et divers","type":"divers","libelle":"Additif"}]'::jsonb, 60)
on conflict (code) do nothing;
-- Depuis le script 27 (04/12/2026), les dépôts se gèrent dans l'outil (onglet Dépôts) : une fiche existante
-- n'est plus jamais écrasée par ce script.

-- ---------- 4. droits dans l'outil ----------
create or replace function public.rs_role()
returns text language sql stable security definer set search_path = public as $$
  select public.portail_role('releve_stock');
$$;
create or replace function public.rs_peut_lire()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rs_role() in ('lecteur', 'saisie', 'admin'), false);
$$;
create or replace function public.rs_peut_saisir()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rs_role() in ('saisie', 'admin'), false);
$$;
create or replace function public.rs_est_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rs_role() = 'admin', false);
$$;
revoke all on function public.rs_role(), public.rs_peut_lire(), public.rs_peut_saisir(), public.rs_est_admin() from public, anon;
grant execute on function public.rs_role(), public.rs_peut_lire(), public.rs_peut_saisir(), public.rs_est_admin() to authenticated;

-- ---------- 5. contrôle d'une saisie (même règle que normaliser() dans js/config.js) ----------
-- Lit un nombre saisi : nombre JSON, ou texte « 12 018 », « 2166,90 ». Vide -> null. Invalide -> erreur.
-- Litres : deux décimales au plus ; prix moyen : quatre (prix au litre).
drop function if exists public.rs_nombre(jsonb, text);
create or replace function public.rs_nombre(p_v jsonb, p_libelle text, p_dec int default 2)
returns numeric language plpgsql immutable set search_path = public as $$
declare s text; n numeric;
begin
  if p_v is null or jsonb_typeof(p_v) = 'null' then return null; end if;
  if jsonb_typeof(p_v) = 'number' then n := (p_v #>> '{}')::numeric;
  elsif jsonb_typeof(p_v) = 'string' then
    s := replace(regexp_replace(p_v #>> '{}', '[\s  ]', '', 'g'), ',', '.');
    if s = '' then return null; end if;
    if s !~ '^-?\d+(\.\d+)?$' then raise exception '% : nombre attendu.', p_libelle using errcode = '22023'; end if;
    n := s::numeric;
  else raise exception '% : nombre attendu.', p_libelle using errcode = '22023';
  end if;
  if n < 0 then raise exception '% : valeur négative.', p_libelle using errcode = '22023'; end if;
  if n <> round(n, p_dec) then raise exception '% : % décimales au maximum.', p_libelle, p_dec using errcode = '22023'; end if;
  return n;
end $$;

create or replace function public.rs_texte(p_v jsonb, p_max int)
returns text language sql immutable set search_path = public as $$
  select nullif(left(btrim(regexp_replace(coalesce(p_v #>> '{}', ''), '\s+', ' ', 'g')), p_max), '');
$$;

create or replace function public.rs_libelle(l jsonb)
returns text language sql immutable set search_path = public as $$
  select case l ->> 'type'
    when 'camion' then 'Camion'
    when 'divers' then l ->> 'libelle'
    else coalesce(case l ->> 'produit'
      when 'FOD' then 'Fioul domestique ordinaire' when 'FOD4S' then 'ESSO Fioul 4 saisons plus'
      when 'GO' then 'Gazole' when 'GOXTL' then 'Gazole XTL' when 'GOEFF' then 'Gazole Efficient' when 'HVO' then 'HVO'
      when 'GNR' then 'GNR' when 'GNRXTL' then 'GNR XTL' when 'ADBLUE' then 'AdBlue' else l ->> 'produit' end, '')
      || coalesce(' · ' || (l ->> 'cuve'), '') end;
$$;

-- Renvoie les valeurs nettoyées : seuls les champs prévus par la ligne, nombres contrôlés, textes coupés.
create or replace function public.rs_normaliser(p_lignes jsonb, p_valeurs jsonb, p_jauge boolean)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  l jsonb; s jsonb; v jsonb; n numeric; cap numeric; lib text; t text; p text; immat text;
  out jsonb := '{}'::jsonb;
begin
  if p_valeurs is null or jsonb_typeof(p_valeurs) <> 'object' then
    raise exception 'Saisie illisible.' using errcode = '22023';
  end if;
  for l in select value from jsonb_array_elements(p_lignes) loop
    s := coalesce(p_valeurs -> (l ->> 'id'), '{}'::jsonb);
    if jsonb_typeof(s) <> 'object' then s := '{}'::jsonb; end if;
    v := '{}'::jsonb;
    lib := public.rs_libelle(l);
    if l ->> 'type' = 'camion' then
      immat := upper(public.rs_texte(s -> 'immat', 20));
      if immat is not null then v := v || jsonb_build_object('immat', immat); end if;
      foreach p in array array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE'] loop
        n := public.rs_nombre(s -> p, btrim(format('Camion %s %s', coalesce(immat, ''),
               case p when 'FOD' then 'Fioul' when 'FOD4S' then 'Fioul 4S' when 'GO' then 'Gasoil' when 'GOXTL' then 'GO XTL' when 'GNRXTL' then 'GNR XTL' when 'ADBLUE' then 'AdBlue' else 'GNR' end)));
        if n is not null then v := v || jsonb_build_object(p, n); end if;
      end loop;
    else
      cap := case when l ->> 'type' = 'jumelles'
                  then (select sum(c::numeric) from jsonb_array_elements_text(l -> 'capacites') c) * 1000
                  when jsonb_typeof(l -> 'capacite') = 'number' then (l ->> 'capacite')::numeric * 1000 end;
      n := public.rs_nombre(s -> 'litres', lib);
      if n is not null and cap is not null and n > cap then
        raise exception '% : % L dépasse la capacité (% L).', lib, n, cap using errcode = '22023';
      end if;
      if n is not null then v := v || jsonb_build_object('litres', n); end if;
      if coalesce((l ->> 'prix')::boolean, false) then
        n := public.rs_nombre(s -> 'prix', lib || ' · prix moyen', 4);
        if n is not null then v := v || jsonb_build_object('prix', n); end if;
      end if;
      if p_jauge and l ->> 'type' <> 'divers' then
        t := public.rs_texte(s -> 'jauge', 20);
        if t is not null then v := v || jsonb_build_object('jauge', t); end if;
      end if;
    end if;
    t := public.rs_texte(s -> 'obs', 140);
    if t is not null then v := v || jsonb_build_object('obs', t); end if;
    if v <> '{}'::jsonb then out := out || jsonb_build_object(l ->> 'id', v); end if;
  end loop;
  return out;
end $$;

-- Litres par produit : cuves, cuves reliées et camions. Les lignes « divers » sont à part.
create or replace function public.rs_totaux(p_lignes jsonb, p_valeurs jsonb)
returns jsonb language sql immutable set search_path = public as $$
  with x as (
    select l ->> 'produit' as produit, (p_valeurs -> (l ->> 'id') ->> 'litres')::numeric as litres
      from jsonb_array_elements(p_lignes) l
     where l ->> 'type' in ('cuve', 'jumelles') and p_valeurs -> (l ->> 'id') ? 'litres'
    union all
    select p, (p_valeurs -> (l ->> 'id') ->> p)::numeric
      from jsonb_array_elements(p_lignes) l, unnest(array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE']) p
     where l ->> 'type' = 'camion' and p_valeurs -> (l ->> 'id') ? p
  )
  select coalesce(jsonb_object_agg(produit, total), '{}'::jsonb)
    from (select produit, sum(litres) as total from x group by produit) t;
$$;
revoke all on function public.rs_nombre(jsonb, text, int), public.rs_texte(jsonb, int), public.rs_libelle(jsonb),
  public.rs_normaliser(jsonb, jsonb, boolean), public.rs_totaux(jsonb, jsonb) from public, anon;
grant execute on function public.rs_nombre(jsonb, text, int), public.rs_texte(jsonb, int), public.rs_libelle(jsonb),
  public.rs_normaliser(jsonb, jsonb, boolean), public.rs_totaux(jsonb, jsonb) to authenticated;

-- ---------- 6. enregistrer un relevé (rôles saisie et admin) ----------
create or replace function public.rs_enregistrer_releve(
  p_depot int, p_date date, p_valeurs jsonb, p_releve_par text, p_commentaire text)
returns public.rs_releves language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  f rs_fiches; r rs_releves; v_val jsonb; v_exist rs_releves;
begin
  if not public.rs_peut_saisir() then
    raise exception 'Votre accès à l''outil est en lecture seule : vous ne pouvez pas enregistrer de relevé.' using errcode = '42501';
  end if;
  select * into f from rs_fiches where code = p_depot;
  if f.code is null then raise exception 'Dépôt inconnu.' using errcode = '22023'; end if;
  if p_date is null or p_date > current_date + 1 or p_date < date '2020-01-01' then
    raise exception 'Date de relevé invalide : elle ne peut pas être dans le futur.' using errcode = '22023';
  end if;
  select * into v_exist from rs_releves where depot_code = p_depot and date_stock = p_date;
  if v_exist.id is not null then
    raise exception 'Un relevé existe déjà pour % le % : un administrateur peut le modifier dans les archives.',
      f.nom, to_char(p_date, 'DD/MM/YYYY') using errcode = '23505';
  end if;
  v_val := public.rs_normaliser(f.lignes, p_valeurs, f.jauge);
  if v_val = '{}'::jsonb then raise exception 'Le relevé est vide : saisissez au moins une ligne.' using errcode = '22023'; end if;

  insert into rs_releves (depot_code, date_stock, releve_par, commentaire, jauge, lignes, valeurs, totaux, cree_par, cree_par_email)
  values (p_depot, p_date, nullif(left(btrim(coalesce(p_releve_par, '')), 80), ''), nullif(left(btrim(coalesce(p_commentaire, '')), 500), ''),
          f.jauge, f.lignes, v_val, public.rs_totaux(f.lignes, v_val), auth.uid(), v_email)
  returning * into r;

  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), v_email, 'releve_enregistre', jsonb_build_object(
    'releve_id', r.id, 'depot', f.code, 'depot_nom', f.nom, 'date_stock', r.date_stock, 'totaux', r.totaux));
  return r;
end $$;
revoke all on function public.rs_enregistrer_releve(int, date, jsonb, text, text) from public, anon;
grant execute on function public.rs_enregistrer_releve(int, date, jsonb, text, text) to authenticated;

-- ---------- 7. modifier ou supprimer un relevé (admin) ----------
-- Un relevé modifié garde la fiche de son jour (r.lignes), jamais la fiche actuelle du dépôt.
create or replace function public.rs_modifier_releve(
  p_id bigint, p_date date, p_valeurs jsonb, p_releve_par text, p_commentaire text)
returns public.rs_releves language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  avant rs_releves; r rs_releves; v_val jsonb;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent modifier un relevé.' using errcode = '42501';
  end if;
  select * into avant from rs_releves where id = p_id for update;
  if avant.id is null then raise exception 'Relevé introuvable : il a peut-être été supprimé.' using errcode = 'P0002'; end if;
  if p_date is null or p_date > current_date + 1 or p_date < date '2020-01-01' then
    raise exception 'Date de relevé invalide : elle ne peut pas être dans le futur.' using errcode = '22023';
  end if;
  if p_date <> avant.date_stock and exists (select 1 from rs_releves where depot_code = avant.depot_code and date_stock = p_date) then
    raise exception 'Un autre relevé existe déjà pour ce dépôt le %.', to_char(p_date, 'DD/MM/YYYY') using errcode = '23505';
  end if;
  v_val := public.rs_normaliser(avant.lignes, p_valeurs, avant.jauge);
  if v_val = '{}'::jsonb then raise exception 'Le relevé est vide : pour l''effacer, supprimez-le.' using errcode = '22023'; end if;

  update rs_releves set date_stock = p_date, valeurs = v_val, totaux = public.rs_totaux(avant.lignes, v_val),
         releve_par = nullif(left(btrim(coalesce(p_releve_par, '')), 80), ''),
         commentaire = nullif(left(btrim(coalesce(p_commentaire, '')), 500), ''),
         modifie_le = now(), modifie_par_email = v_email
   where id = p_id
  returning * into r;
  if r.valeurs = avant.valeurs and r.date_stock = avant.date_stock and r.releve_par is not distinct from avant.releve_par
     and r.commentaire is not distinct from avant.commentaire then
    return r;   -- rien n'a changé : pas de ligne d'historique
  end if;

  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), v_email, 'releve_modifie', jsonb_strip_nulls(jsonb_build_object(
    'releve_id', r.id, 'depot', r.depot_code, 'date_stock', r.date_stock,
    'date_avant', case when avant.date_stock <> r.date_stock then avant.date_stock end,
    'avant', avant.valeurs, 'apres', r.valeurs,
    'releve_par_avant', case when avant.releve_par is distinct from r.releve_par then avant.releve_par end,
    'commentaire_avant', case when avant.commentaire is distinct from r.commentaire then avant.commentaire end)));
  return r;
end $$;
revoke all on function public.rs_modifier_releve(bigint, date, jsonb, text, text) from public, anon;
grant execute on function public.rs_modifier_releve(bigint, date, jsonb, text, text) to authenticated;

create or replace function public.rs_supprimer_releve(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  r rs_releves;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent supprimer un relevé.' using errcode = '42501';
  end if;
  delete from rs_releves where id = p_id returning * into r;
  if r.id is null then raise exception 'Relevé introuvable : il a peut-être déjà été supprimé.' using errcode = 'P0002'; end if;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), v_email, 'releve_supprime', jsonb_build_object(
    'releve_id', r.id, 'depot', r.depot_code, 'date_stock', r.date_stock, 'copie', to_jsonb(r)));
end $$;
revoke all on function public.rs_supprimer_releve(bigint) from public, anon;
grant execute on function public.rs_supprimer_releve(bigint) to authenticated;

-- ---------- 8. historique des accès ----------
create or replace function public.rs_journal_acces()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  v_cible text := (select email from portail_collaborateurs where user_id = r.user_id);
  v_par text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r.outil_slug <> 'releve_stock' then return null; end if;
  if tg_op = 'UPDATE' and old.role is not distinct from new.role and old.expire_le is not distinct from new.expire_le then
    return null;
  end if;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_par, ''),
          case tg_op when 'INSERT' then 'acces_ajoute' when 'UPDATE' then 'acces_modifie' else 'acces_retire' end,
          jsonb_strip_nulls(jsonb_build_object(
            'email', v_cible,
            'role', case when tg_op = 'DELETE' then null else new.role end,
            'role_avant', case when tg_op = 'INSERT' then null else old.role end,
            'expire_le', case when tg_op = 'DELETE' then null else new.expire_le end)));
  return null;
end $$;
revoke all on function public.rs_journal_acces() from public, anon, authenticated;
drop trigger if exists rs_journal_acces on public.portail_acces;
create trigger rs_journal_acces after insert or update or delete on public.portail_acces
  for each row execute function public.rs_journal_acces();

-- ---------- 9. RLS : lecture pour les rôles de l'outil, aucune écriture directe ----------
alter table public.rs_fiches enable row level security;
alter table public.rs_releves enable row level security;
alter table public.rs_journal enable row level security;
revoke all on public.rs_fiches, public.rs_releves, public.rs_journal from anon, authenticated;
grant select on public.rs_fiches, public.rs_releves, public.rs_journal to authenticated;

drop policy if exists rs_fiches_lecture on public.rs_fiches;
create policy rs_fiches_lecture on public.rs_fiches for select to authenticated using (public.rs_peut_lire());
drop policy if exists rs_releves_lecture on public.rs_releves;
create policy rs_releves_lecture on public.rs_releves for select to authenticated using (public.rs_peut_lire());
drop policy if exists rs_journal_lecture on public.rs_journal;
create policy rs_journal_lecture on public.rs_journal for select to authenticated using (public.rs_peut_lire());
-- Aucune politique d'écriture : insert, update et delete passent uniquement par les fonctions ci-dessus.

-- ---------- 10. accès de quentin.d@hympyr.fr ----------
insert into public.portail_acces (user_id, outil_slug, role, accorde_par)
select c.user_id, 'releve_stock', 'admin', c.user_id
  from public.portail_collaborateurs c
 where c.email = 'quentin.d@hympyr.fr'
on conflict (user_id, outil_slug) do update set role = 'admin', expire_le = null;

commit;

-- Vérification (lecture seule) : une ligne « admin » pour quentin.d@hympyr.fr, 6 fiches, 0 relevé.
select c.email, a.role,
       (select count(*) from public.rs_fiches) as fiches,
       (select count(*) from public.rs_releves) as releves
  from public.portail_acces a join public.portail_collaborateurs c using (user_id)
 where a.outil_slug = 'releve_stock';
