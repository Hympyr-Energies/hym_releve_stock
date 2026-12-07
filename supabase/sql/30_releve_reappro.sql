-- =====================================================================
-- Relevés de stock · décision « où livrer le prochain camion » (clôture du 30)
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS les scripts 20, 22, 27 (et 28, 29). Tout ou rien ; rejouable.
--
-- Ce que fait le script :
--   1. Deux réglages partagés dans rs_parametres (valeurs de départ, non écrasées si déjà réglées) :
--        volume_camion   volume livré par un camion complet, en m³ (30 par défaut : hypothèse à confirmer) ;
--        seuil_defaut    seuil bas en % de la capacité, pour une cuve sans seuil propre (20 par défaut).
--      rs_definir_reappro(p_volume, p_seuil) : réservé aux administrateurs, tracé dans rs_journal.
--   2. Seuil bas propre à une cuve (propriété « seuil » des lignes, en m³), réglable dans l'onglet Dépôts :
--      rs_valider_lignes l'accepte et le contrôle (au-dessus de 0, sous la capacité).
-- =====================================================================
begin;

-- ---------- 1. réglages ----------
alter table public.rs_parametres drop constraint if exists rs_parametres_reappro_check;
alter table public.rs_parametres add constraint rs_parametres_reappro_check check (
  cle not in ('volume_camion', 'seuil_defaut') or (valeur ~ '^\d+(\.\d+)?$' and valeur::numeric > 0
    and (cle <> 'seuil_defaut' or valeur::numeric < 100)));
insert into public.rs_parametres (cle, valeur) values ('volume_camion', '30'), ('seuil_defaut', '20')
on conflict (cle) do nothing;

alter table public.rs_journal drop constraint if exists rs_journal_action_check;
alter table public.rs_journal add constraint rs_journal_action_check check (action in (
  'releve_enregistre', 'releve_modifie', 'releve_supprime', 'acces_ajoute', 'acces_modifie', 'acces_retire',
  'frequence_modifiee', 'depot_cree', 'depot_modifie', 'depot_desactive', 'depot_reactive', 'depot_supprime',
  'reappro_modifie'));

create or replace function public.rs_definir_reappro(p_volume numeric, p_seuil numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_vol text; v_seuil text;
begin
  if not public.rs_est_admin() then
    raise exception 'Seuls les administrateurs de l''outil peuvent changer ces réglages.' using errcode = '42501';
  end if;
  if p_volume is null or p_volume <= 0 or p_volume > 100 then
    raise exception 'Volume d''un camion invalide (m³, entre 0 et 100).' using errcode = '22023';
  end if;
  if p_seuil is null or p_seuil <= 0 or p_seuil >= 100 then
    raise exception 'Seuil par défaut invalide (%% de la capacité, entre 0 et 100).' using errcode = '22023';
  end if;
  select valeur into v_vol from rs_parametres where cle = 'volume_camion';
  select valeur into v_seuil from rs_parametres where cle = 'seuil_defaut';
  if v_vol::numeric = p_volume and v_seuil::numeric = p_seuil then return; end if;
  insert into rs_parametres (cle, valeur, maj_le, maj_par_email) values
    ('volume_camion', trim_scale(round(p_volume, 1))::text, now(), nullif(v_email, '')),
    ('seuil_defaut', trim_scale(round(p_seuil, 1))::text, now(), nullif(v_email, ''))
  on conflict (cle) do update set valeur = excluded.valeur, maj_le = excluded.maj_le, maj_par_email = excluded.maj_par_email;
  insert into rs_journal (par, par_email, action, detail)
  values (auth.uid(), nullif(v_email, ''), 'reappro_modifie', jsonb_build_object(
    'volume_avant', v_vol, 'volume', trim_scale(round(p_volume, 1)), 'seuil_avant', v_seuil, 'seuil', trim_scale(round(p_seuil, 1))));
end $$;
revoke all on function public.rs_definir_reappro(numeric, numeric) from public, anon;
grant execute on function public.rs_definir_reappro(numeric, numeric) to authenticated;

-- ---------- 2. seuil bas par cuve ----------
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

-- Vérification (lecture seule) : volume_camion = 30, seuil_defaut = 20 (ou vos réglages).
select cle, valeur, maj_le, maj_par_email from public.rs_parametres order by cle;
