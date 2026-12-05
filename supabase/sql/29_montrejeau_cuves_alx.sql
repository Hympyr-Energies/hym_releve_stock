-- =====================================================================
-- Relevés de stock · Montréjeau : n° de cuve ALX du fioul et du GNR inversés
--
-- À coller dans Supabase > SQL Editor, puis Run, APRÈS le script 27. Tout ou rien ; rejouable.
-- Correction validée par Quentin le 05/12/2026 : l'export ALX fait foi.
--   Fioul domestique ordinaire (4-FOD) = cuve 6513, GNR (4-GNR) = cuve 6511.
-- Les relevés déjà enregistrés ne changent pas (ils gardent la fiche de leur jour).
-- =====================================================================
begin;

update public.rs_fiches f
   set lignes = (select jsonb_agg(case l ->> 'id'
                                    when '4-FOD' then l || '{"alx":"6513"}'::jsonb
                                    when '4-GNR' then l || '{"alx":"6511"}'::jsonb
                                    else l end order by o)
                   from jsonb_array_elements(f.lignes) with ordinality x(l, o)),
       maj_le = now()
 where f.code = 4
   and exists (select 1 from jsonb_array_elements(f.lignes) l
                where (l ->> 'id' = '4-FOD' and l ->> 'alx' is distinct from '6513')
                   or (l ->> 'id' = '4-GNR' and l ->> 'alx' is distinct from '6511'));

commit;

-- Vérification (lecture seule) : 4-GOE = 6512, 4-GNR = 6511, 4-FOD = 6513.
select l ->> 'id' as ligne, l ->> 'alx' as cuve_alx
  from public.rs_fiches f, jsonb_array_elements(f.lignes) l
 where f.code = 4 and l ? 'alx';
