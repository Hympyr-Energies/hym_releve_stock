-- Relevés de stock · camion rattaché au dépôt P (achat-revente), demande de Quentin du 11/12/2026
-- SQL Editor > Run, après le 52. Rejouable. Ne change aucun relevé déjà enregistré.
-- Un camion coché « Achat-revente (P) » garde ses litres dans le relevé (clé p = true)
-- mais n'entre plus dans les totaux du dépôt : ils sont comptés dans le dépôt P.
begin;

create or replace function public.rs_totaux(p_lignes jsonb, p_valeurs jsonb)
returns jsonb language sql immutable set search_path = public as $f$
  with x as (
    select l ->> 'produit' as produit, (p_valeurs -> (l ->> 'id') ->> 'litres')::numeric as litres
      from jsonb_array_elements(p_lignes) l
     where l ->> 'type' in ('cuve', 'jumelles') and p_valeurs -> (l ->> 'id') ? 'litres'
    union all
    select p, (p_valeurs -> (l ->> 'id') ->> p)::numeric
      from jsonb_array_elements(p_lignes) l, unnest(array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE']) p
     where l ->> 'type' = 'camion' and p_valeurs -> (l ->> 'id') ? p
       and coalesce(p_valeurs -> (l ->> 'id') ->> 'p', '') <> 'true'
  )
  select coalesce(jsonb_object_agg(produit, total), '{}'::jsonb)
    from (select produit, sum(litres) as total from x group by produit) t;
$f$;

create or replace function public.rs_normaliser(p_lignes jsonb, p_valeurs jsonb, p_jauge boolean)
returns jsonb language plpgsql immutable set search_path = public as $f$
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
      if v <> '{}'::jsonb and coalesce(s ->> 'p', '') in ('true', '1', 'on') then
        v := v || jsonb_build_object('p', true);
      end if;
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
end $f$;

commit;
