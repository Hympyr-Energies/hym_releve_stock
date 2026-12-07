-- =====================================================================
-- Relevés de stock · gestion des dépôts dans l'outil + correspondance des cuves de l'export ALX
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS les scripts 20 et 22. Tout ou rien ; rejouable.
--
-- Ce que fait le script :
--   1. rs_fiches gagne une colonne « actif » : un dépôt qui a des relevés n'est jamais effacé, il est
--      désactivé (il disparaît de la saisie, ses archives restent consultables) et peut être réactivé.
--   2. Range dans les fiches le n° de cuve ALX de chaque ligne (propriété « alx » des lignes), tel que
--      donné par Quentin le 04/12/2026. Un n° déjà réglé dans l'outil n'est pas écrasé.
--   3. Fonctions réservées aux administrateurs de l'outil, toutes tracées dans rs_journal :
--        rs_enregistrer_depot   ajoute ou modifie un dépôt (nom, lignes, capacités, n° de cuve ALX) ;
--        rs_supprimer_depot     supprime un dépôt sans relevé, désactive un dépôt qui en a ;
--        rs_reactiver_depot     remet un dépôt désactivé dans la saisie.
--      Les lignes sont contrôlées par la base (rs_valider_lignes) : types, produits, capacités,
--      identifiants uniques, et un n° de cuve ALX utilisé une seule fois parmi les dépôts actifs.
--   4. rs_enregistrer_releve refuse un relevé sur un dépôt désactivé.
-- L'import du fichier ALX lui-même ne touche pas la base : il préremplit les fiches dans le navigateur,
-- puis chaque relevé s'enregistre comme d'habitude (rs_enregistrer_releve).
-- =====================================================================
begin;

-- ---------- 1. dépôt actif / désactivé ----------
alter table public.rs_fiches add column if not exists actif boolean not null default true;
alter table public.rs_fiches add column if not exists desactive_le timestamptz;
alter table public.rs_fiches add column if not exists maj_par_email text;

-- ---------- 2. n° de cuve ALX (consigne du 04/12/2026) ----------
-- Pour chaque ligne listée, ajoute « alx » seulement si la ligne n'en a pas encore.
with cible(depot, ligne, alx) as (values
  (1, '1-GO1', '106'), (1, '1-HVO2', '107'), (1, '1-GO3', '108'), (1, '1-GO4', '109'), (1, '1-XTL', '102'),
  (1, '1-GNR4', '104'), (1, '1-GNR5', '105'), (1, '1-F4S1', '101'), (1, '1-FOD3', '103'),
  (2, '2-FOD', '8101'), (2, '2-GO', '8103'), (2, '2-GNR', '8102'),
  (4, '4-GOE', '6512'), (4, '4-GNR', '6511'), (4, '4-FOD', '6513'),
  (5, '5-FOD', '6502'), (5, '5-GNR', '6501'), (5, '5-GOE', '6503'),
  (7, '7-GO', '20'), (7, '7-FOD', '21'), (7, '7-GNR', '22')
), nouvelles as (
  select f.code,
         jsonb_agg(case when c.alx is not null and not (l ? 'alx') then l || jsonb_build_object('alx', c.alx) else l end
                   order by o) as lignes
    from public.rs_fiches f
    cross join lateral jsonb_array_elements(f.lignes) with ordinality as x(l, o)
    left join cible c on c.depot = f.code and c.ligne = l ->> 'id'
   group by f.code
)
update public.rs_fiches f set lignes = n.lignes
  from nouvelles n
 where n.code = f.code and n.lignes is distinct from f.lignes;

-- ---------- 3. historique : nouvelles actions ----------
alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire',
  'frequence_modifiee', 'depot_cree', 'depot_modifie', 'depot_desactive', 'depot_reactive', 'depot_supprime'));

-- ---------- 4. contrôle des lignes d'une fiche ----------
-- Renvoie les lignes nettoyées (seuls les champs prévus par le type de ligne). Erreur lisible sinon.
create or replace function public.rs_num_alx(p text)
returns text language sql immutable set search_path = public as $$
  select case when btrim(coalesce(p, '')) ~ '^\d+$' then (btrim(p)::bigint)::text
              else nullif(upper(btrim(coalesce(p, ''))), '') end;
$$;

create or replace function public.rs_valider_lignes(p_code int, p_lignes jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l jsonb; o jsonb; out jsonb := '[]'::jsonb; ids text[] := '{}'; alxs text[] := '{}';
  v_id text; v_type text; v_sec text; v_alx text; v_cap numeric; v_lib text; c jsonb; i int := 0;
  v_autre_nom text; v_autre_l jsonb;
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'La fiche doit contenir au moins une ligne.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lignes) > 60 then raise exception 'Une fiche compte 60 lignes au plus.' using errcode = '22023'; end if;
  for l in select value from jsonb_array_elements(p_lignes) loop
    i := i + 1;
    if jsonb_typeof(l) <> 'object' then raise exception 'Ligne % illisible.', i using errcode = '22023'; end if;
    v_id := btrim(coalesce(l ->> 'id', ''));
    if v_id !~ ('^' || p_code || '-[A-Za-z0-9-]{1,24}$') then
      raise exception 'Ligne % : identifiant « % » invalide (il doit commencer par %-).', i, v_id, p_code using errcode = '22023';
    end if;
    if v_id = any(ids) then raise exception 'Ligne % : identifiant % en double.', i, v_id using errcode = '22023'; end if;
    ids := ids || v_id;
    v_type := l ->> 'type';
    if v_type is null or v_type not in ('cuve', 'jumelles', 'camion', 'divers') then
      raise exception 'Ligne % : type inconnu.', i using errcode = '22023';
    end if;
    v_sec := left(btrim(regexp_replace(coalesce(l ->> 'section', ''), '\s+', ' ', 'g')), 60);
    if v_sec = '' then raise exception 'Ligne % : indiquez la section (Fioul, Gazole, GNR, Camions…).', i using errcode = '22023'; end if;
    o := jsonb_build_object('id', v_id, 'section', v_sec, 'type', v_type);

    if v_type in ('cuve', 'jumelles') then
      if coalesce(l ->> 'produit', '') not in ('FOD', 'FOD4S', 'GO', 'GOXTL', 'GOEFF', 'HVO', 'GNR', 'GNRXTL', 'ADBLUE') then
        raise exception 'Ligne % : produit inconnu.', i using errcode = '22023';
      end if;
      o := o || jsonb_build_object('produit', l ->> 'produit');
    end if;
    if v_type = 'jumelles' then
      if jsonb_typeof(l -> 'capacites') <> 'array' or jsonb_array_length(l -> 'capacites') not between 2 and 6 then
        raise exception 'Ligne % : des cuves reliées comptent de 2 à 6 capacités.', i using errcode = '22023';
      end if;
      for c in select value from jsonb_array_elements(l -> 'capacites') loop
        if jsonb_typeof(c) <> 'number' or (c #>> '{}')::numeric <= 0 or (c #>> '{}')::numeric > 1000 then
          raise exception 'Ligne % : capacité invalide (m³, entre 0 et 1 000).', i using errcode = '22023';
        end if;
      end loop;
      o := o || jsonb_build_object('capacites', l -> 'capacites');
    end if;
    if v_type in ('cuve', 'divers') then
      if l ? 'capacite' and jsonb_typeof(l -> 'capacite') <> 'null' then
        if jsonb_typeof(l -> 'capacite') <> 'number' then raise exception 'Ligne % : capacité invalide.', i using errcode = '22023'; end if;
        v_cap := (l ->> 'capacite')::numeric;
        if v_cap <= 0 or v_cap > 1000 then raise exception 'Ligne % : capacité invalide (m³, entre 0 et 1 000).', i using errcode = '22023'; end if;
        o := o || jsonb_build_object('capacite', l -> 'capacite');
      elsif v_type = 'cuve' then
        o := o || jsonb_build_object('capacite', null);      -- « capacité à compléter »
      end if;
    end if;
    if v_type = 'cuve' then
      v_lib := nullif(left(btrim(coalesce(l ->> 'cuve', '')), 40), '');
      if v_lib is not null then o := o || jsonb_build_object('cuve', v_lib); end if;
      v_lib := nullif(left(btrim(coalesce(l ->> 'note', '')), 40), '');
      if v_lib is not null then o := o || jsonb_build_object('note', v_lib); end if;
    end if;
    if v_type = 'divers' then
      v_lib := left(btrim(regexp_replace(coalesce(l ->> 'libelle', ''), '\s+', ' ', 'g')), 60);
      if v_lib = '' then raise exception 'Ligne % : indiquez le libellé.', i using errcode = '22023'; end if;
      o := o || jsonb_build_object('libelle', v_lib);
      if coalesce((l ->> 'prix')::boolean, false) then o := o || jsonb_build_object('prix', true); end if;
    end if;

    -- n° de cuve ALX : pas sur un camion, un seul usage parmi les dépôts actifs
    v_alx := public.rs_num_alx(l ->> 'alx');
    if v_alx is not null then
      if v_type = 'camion' then raise exception 'Ligne % : un camion n''a pas de n° de cuve ALX.', i using errcode = '22023'; end if;
      if length(v_alx) > 12 then raise exception 'Ligne % : n° de cuve ALX trop long.', i using errcode = '22023'; end if;
      if v_alx = any(alxs) then raise exception 'La cuve ALX % est attribuée à deux lignes de la fiche.', v_alx using errcode = '23505'; end if;
      alxs := alxs || v_alx;
      v_autre_nom := null;
      select f.nom, x.l into v_autre_nom, v_autre_l
        from rs_fiches f cross join lateral jsonb_array_elements(f.lignes) x(l)
       where f.code <> p_code and f.actif and public.rs_num_alx(x.l ->> 'alx') = v_alx
       limit 1;
      if v_autre_nom is not null then
        raise exception 'La cuve ALX % est déjà rattachée au dépôt %, ligne %.', v_alx, v_autre_nom, public.rs_libelle(v_autre_l)
          using errcode = '23505';
      end if;
      o := o || jsonb_build_object('alx', v_alx);
    end if;
    out := out || jsonb_build_array(o);
  end loop;
  return out;
end $$;
revoke all on function public.rs_num_alx(text), public.rs_valider_lignes(int, jsonb) from public, anon;
grant execute on function public.rs_num_alx(text), public.rs_valider_lignes(int, jsonb) to authenticated;

-- ---------- 5. ajouter ou modifier un dépôt (admin) ----------
-- p_nouveau = true : création (le n° ne doit pas exister). Sinon : modification (le n° ne change jamais,
-- il relie les relevés au dépôt). Les relevés passés gardent la fiche de leur jour.
create or replace function public.rs_enregistrer_depot(
  p_code int, p_nom text, p_court text, p_jauge boolean, p_lignes jsonb, p_nouveau boolean)
returns public.rs_fiches language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  avant rs_fiches; r rs_fiches; v_lignes jsonb;
  v_nom text := left(btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g')), 80);
  v_court text := left(btrim(regexp_replace(coalesce(p_court, ''), '\s+', ' ', 'g')), 30);
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les dépôts.' using errcode = '42501';
  end if;
  if p_code is null or p_code not between 1 and 99 then raise exception 'N° de dépôt invalide (1 à 99).' using errcode = '22023'; end if;
  if v_nom = '' then raise exception 'Indiquez le nom du dépôt.' using errcode = '22023'; end if;
  if v_court = '' then v_court := left(v_nom, 30); end if;
  select * into avant from rs_fiches where code = p_code for update;
  if p_nouveau and avant.code is not null then
    raise exception 'Le n° de dépôt % est déjà pris (%).', p_code, avant.nom using errcode = '23505';
  end if;
  if not p_nouveau and avant.code is null then raise exception 'Dépôt introuvable.' using errcode = 'P0002'; end if;
  if exists (select 1 from rs_fiches where code <> p_code and lower(nom) = lower(v_nom)) then
    raise exception 'Un autre dépôt porte déjà le nom %.', v_nom using errcode = '23505';
  end if;
  v_lignes := public.rs_valider_lignes(p_code, p_lignes);

  if p_nouveau then
    insert into rs_fiches (code, nom, court, jauge, lignes, ordre, actif, maj_le, maj_par_email)
    values (p_code, v_nom, v_court, coalesce(p_jauge, false), v_lignes,
            coalesce((select max(ordre) from rs_fiches), 0) + 10, true, now(), nullif(v_email, ''))
    returning * into r;
    insert into rs_journal (par, par_email, action, detail)
    values (auth.uid(), nullif(v_email, ''), 'depot_cree', jsonb_build_object(
      'depot', r.code, 'depot_nom', r.nom, 'lignes', jsonb_array_length(r.lignes)));
    return r;
  end if;

  update rs_fiches set nom = v_nom, court = v_court, jauge = coalesce(p_jauge, false), lignes = v_lignes,
         maj_le = now(), maj_par_email = nullif(v_email, '')
   where code = p_code returning * into r;
  if r.nom = avant.nom and r.court = avant.court and r.jauge = avant.jauge and r.lignes = avant.lignes then
    return r;   -- rien n'a changé : pas de ligne d'historique
  end if;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'depot_modifie', jsonb_build_object(
    'depot', r.code, 'depot_nom', r.nom,
    'avant', jsonb_build_object('nom', avant.nom, 'court', avant.court, 'jauge', avant.jauge, 'lignes', avant.lignes),
    'apres', jsonb_build_object('nom', r.nom, 'court', r.court, 'jauge', r.jauge, 'lignes', r.lignes)));
  return r;
end $$;
revoke all on function public.rs_enregistrer_depot(int, text, text, boolean, jsonb, boolean) from public, anon;
grant execute on function public.rs_enregistrer_depot(int, text, text, boolean, jsonb, boolean) to authenticated;

-- ---------- 6. supprimer / désactiver / réactiver un dépôt (admin) ----------
-- Sans relevé : suppression définitive (copie dans l'historique). Avec relevés : désactivation.
create or replace function public.rs_supprimer_depot(p_code int)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  f rs_fiches; n int;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les dépôts.' using errcode = '42501';
  end if;
  select * into f from rs_fiches where code = p_code for update;
  if f.code is null then raise exception 'Dépôt introuvable.' using errcode = 'P0002'; end if;
  select count(*) into n from rs_releves where depot_code = p_code;
  if n = 0 then
    delete from rs_fiches where code = p_code;
    insert into rs_journal (par, par_email, action, detail)
    values (auth.uid(), nullif(v_email, ''), 'depot_supprime', jsonb_build_object('depot', f.code, 'depot_nom', f.nom, 'copie', to_jsonb(f)));
    return 'supprime';
  end if;
  if not f.actif then return 'desactive'; end if;
  update rs_fiches set actif = false, desactive_le = now(), maj_le = now(), maj_par_email = nullif(v_email, '') where code = p_code;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'depot_desactive', jsonb_build_object('depot', f.code, 'depot_nom', f.nom, 'releves', n));
  return 'desactive';
end $$;
revoke all on function public.rs_supprimer_depot(int) from public, anon;
grant execute on function public.rs_supprimer_depot(int) to authenticated;

create or replace function public.rs_reactiver_depot(p_code int)
returns public.rs_fiches language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  f rs_fiches;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent gérer les dépôts.' using errcode = '42501';
  end if;
  select * into f from rs_fiches where code = p_code for update;
  if f.code is null then raise exception 'Dépôt introuvable.' using errcode = 'P0002'; end if;
  if f.actif then return f; end if;
  -- les n° de cuve ALX ne doivent pas être repris entre-temps par un dépôt actif
  perform public.rs_valider_lignes(f.code, f.lignes);
  update rs_fiches set actif = true, desactive_le = null, maj_le = now(), maj_par_email = nullif(v_email, '')
   where code = p_code returning * into f;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'depot_reactive', jsonb_build_object('depot', f.code, 'depot_nom', f.nom));
  return f;
end $$;
revoke all on function public.rs_reactiver_depot(int) from public, anon;
grant execute on function public.rs_reactiver_depot(int) to authenticated;

-- ---------- 7. pas de nouveau relevé sur un dépôt désactivé ----------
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
  if not f.actif then raise exception 'Le dépôt % est désactivé : réactivez-le dans l''onglet Dépôts pour y saisir un relevé.', f.nom using errcode = '22023'; end if;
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

commit;

-- Vérification (lecture seule) : chaque dépôt, actif ou non, et ses n° de cuve ALX.
select f.code, f.nom, f.actif,
       string_agg(x.l ->> 'id' || ' = cuve ' || (x.l ->> 'alx'), ', ' order by x.o) as cuves_alx
  from public.rs_fiches f
  left join lateral jsonb_array_elements(f.lignes) with ordinality x(l, o) on x.l ? 'alx'
 group by f.code, f.nom, f.actif, f.ordre
 order by f.ordre;
