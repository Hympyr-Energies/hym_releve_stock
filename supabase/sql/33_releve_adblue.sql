-- =====================================================================
-- Relevés de stock · produit AdBlue (colonne de la partie Camions des fiches)
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS les scripts 20, 22, 27, 28, 30, 31 et 32. Tout ou rien ; rejouable.
--
-- Ce que fait le script :
--   1. libellé du produit ADBLUE (rs_libelle) ;
--   2. la ligne « camion » accepte des litres d'AdBlue (clé ADBLUE), en plus du fioul, du fioul 4S,
--      du gasoil, du GO XTL, du GNR et du GNR XTL : contrôle (rs_normaliser) et totaux (rs_totaux) ;
--   3. une cuve d'AdBlue peut être déclarée dans un dépôt (rs_valider_lignes, onglet Dépôts).
-- Les relevés déjà enregistrés ne changent pas. Sans ce script, une valeur AdBlue saisie sur un camion
-- serait ignorée à l'enregistrement.
-- =====================================================================
begin;

-- ---------- 1. libellé ----------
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

-- ---------- 2. saisie des camions ----------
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
               case p when 'FOD' then 'Fioul' when 'FOD4S' then 'Fioul 4S' when 'GO' then 'Gasoil'
                      when 'GOXTL' then 'GO XTL' when 'GNRXTL' then 'GNR XTL' when 'ADBLUE' then 'AdBlue' else 'GNR' end)));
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
-- ---------- 3. produit ADBLUE accepté sur une cuve (onglet Dépôts) ----------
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

    -- seuil bas (m³) : sur une cuve ou des cuves reliées, au plus la capacité
    if l ? 'seuil' and jsonb_typeof(l -> 'seuil') <> 'null' then
      if v_type not in ('cuve', 'jumelles') then raise exception 'Ligne % : un seuil bas ne se règle que sur une cuve.', i using errcode = '22023'; end if;
      if jsonb_typeof(l -> 'seuil') <> 'number' or (l ->> 'seuil')::numeric <= 0 then
        raise exception 'Ligne % : seuil bas invalide (m³, plus grand que 0).', i using errcode = '22023';
      end if;
      v_cap := case when v_type = 'jumelles' then (select sum(c2::numeric) from jsonb_array_elements_text(l -> 'capacites') c2)
                    else nullif(l ->> 'capacite', '')::numeric end;
      if v_cap is not null and (l ->> 'seuil')::numeric >= v_cap then
        raise exception 'Ligne % : le seuil bas doit rester sous la capacité (% m³).', i, v_cap using errcode = '22023';
      end if;
      o := o || jsonb_build_object('seuil', l -> 'seuil');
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
revoke all on function public.rs_valider_lignes(int, jsonb) from public, anon;
grant execute on function public.rs_valider_lignes(int, jsonb) to authenticated;

commit;

-- Vérification (lecture seule) : 900 L d'AdBlue comptés dans les totaux.
select public.rs_totaux('[{"id":"9-CAM1","type":"camion","section":"Camions"}]'::jsonb,
  public.rs_normaliser('[{"id":"9-CAM1","type":"camion","section":"Camions"}]'::jsonb, '{"9-CAM1":{"ADBLUE":"900"}}'::jsonb, false)) as totaux;
