// Tests des règles métier partagées (js/config.js) et de la cohérence avec le SQL.
// Lancement : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { valeursSQL } from '../outils/generer_sql.mjs';
const require = createRequire(import.meta.url);
const C = require('../js/config.js');

const sulpice = C.fiche('2'), labastide = C.fiche('1'), saintPaul = C.fiche('7');

test('six dépôts, sans Dalet', () => {
  assert.deepEqual(C.FICHES.map(f => String(f.code)), ['1', '2', '3', '4', '5', '7']);
  assert.ok(!JSON.stringify(C.FICHES).toLowerCase().includes('dalet'));
});

test('identifiants de ligne uniques et préfixés par le dépôt', () => {
  C.FICHES.forEach(f => {
    const ids = f.lignes.map(l => l.id);
    assert.equal(new Set(ids).size, ids.length, f.nom);
    ids.forEach(id => assert.ok(id.startsWith(f.code + '-'), id));
  });
});

test('capacités validées', () => {
  assert.equal(C.capaciteLitres(sulpice.lignes.find(l => l.type === 'jumelles')), 120000);
  assert.equal(C.capaciteLitres(C.fiche('5').lignes.find(l => l.produit === 'GOEFF')), 40000);
  assert.equal(C.capaciteLitres(labastide.lignes.find(l => l.libelle === 'Cuve consommation')), 15000);
  assert.equal(labastide.lignes.filter(l => l.type === 'camion').length, 3);
  assert.equal(sulpice.lignes.filter(l => l.type === 'camion').length, 3);
  assert.equal(saintPaul.lignes.filter(l => l.type === 'camion').length, 3);
});

test('lireNombre : formats français', () => {
  assert.equal(C.lireNombre('12 345,5'), 12345.5);
  assert.equal(C.lireNombre('12 345'), 12345);
  assert.equal(C.lireNombre(''), null);
  assert.ok(Number.isNaN(C.lireNombre('abc')));
});

test('normaliser : valeurs, dépassement, décimales, camions', () => {
  const [c1, c2] = sulpice.lignes;
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const prix = sulpice.lignes.find(l => l.prix);
  const R = C.normaliser(sulpice.lignes, {
    [c1.id]: { litres: '39 000', obs: '  jauge   neuve ' },
    [c2.id]: { litres: '99999' },
    [cam.id]: { immat: 'ab-123-cd', FOD: '1200', GNR: '' },
    [prix.id]: { litres: '300', prix: '1,23456' }
  });
  assert.deepEqual(R.valeurs[c1.id], { litres: 39000, obs: 'jauge neuve' });
  assert.deepEqual(R.valeurs[cam.id], { immat: 'AB-123-CD', FOD: 1200 });
  assert.equal(R.valeurs[c2.id], undefined);
  assert.equal(R.erreurs.length, 2);
  assert.match(R.erreurs[0].message, /dépasse la capacité/);
  assert.match(R.erreurs[1].message, /4 décimales/);
});

test('normaliser : jauge seulement si le dépôt la prévoit', () => {
  const l = saintPaul.lignes.find(x => x.type === 'cuve');
  assert.equal(C.normaliser(saintPaul.lignes, { [l.id]: { litres: '10', jauge: '12' } }, { jauge: true }).valeurs[l.id].jauge, '12');
  assert.equal(C.normaliser(saintPaul.lignes, { [l.id]: { litres: '10', jauge: '12' } }).valeurs[l.id].jauge, undefined);
  assert.ok(C.normaliser(saintPaul.lignes, {}).vide);
});

test('totaux par produit : cuves et camions, hors divers', () => {
  const cuve = sulpice.lignes.find(l => l.produit === 'GO');
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const div = sulpice.lignes.find(l => l.type === 'divers');
  const R = C.normaliser(sulpice.lignes, { [cuve.id]: { litres: '1000' }, [cam.id]: { GO: '500' }, [div.id]: { litres: '300' } });
  assert.equal(C.totaux(sulpice.lignes, R.valeurs).GO, 1500);
});

test('le SQL 20 contient exactement les fiches de config.js', () => {
  const sql = readFileSync(new URL('../supabase/sql/20_releve_stock.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(valeursSQL()), 'Relancez : node outils/generer_sql.mjs');
});

test('camions : colonne GNR XTL saisie, contrôlée et totalisée', () => {
  assert.ok(C.PRODUITS_CAMION.includes('GNRXTL'));
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const R = C.normaliser(sulpice.lignes, { [cam.id]: { GNRXTL: '1 200,5', GNR: '300' } });
  assert.deepEqual(R.valeurs[cam.id], { GNR: 300, GNRXTL: 1200.5 });
  assert.equal(C.totaux(sulpice.lignes, R.valeurs).GNRXTL, 1200.5);
  assert.match(C.normaliser(sulpice.lignes, { [cam.id]: { GNRXTL: 'abc' } }).erreurs[0].message, /GNR XTL : nombre attendu/);
});

test('le SQL 28 contrôle et totalise le GNR XTL des camions', () => {
  const sql = readFileSync(new URL('../supabase/sql/28_releve_camion_gnr_xtl.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes("array['FOD', 'GO', 'GNR', 'GNRXTL']"));
  assert.ok(sql.includes("unnest(array['FOD', 'GO', 'GNR', 'GNRXTL'])"));
});

test('camions : colonne GO XTL saisie, contrôlée et totalisée', () => {
  assert.ok(C.PRODUITS_CAMION.includes('GOXTL'));
  assert.equal(C.PRODUITS.GOXTL.court, 'GO XTL');
  assert.ok(C.ORDRE_PRODUITS.includes('GOXTL'));
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const R = C.normaliser(sulpice.lignes, { [cam.id]: { GOXTL: '2 000', GO: '500' } });
  assert.deepEqual(R.valeurs[cam.id], { GO: 500, GOXTL: 2000 });
  const T = C.totaux(sulpice.lignes, R.valeurs);
  assert.equal(T.GOXTL, 2000);
  assert.equal(T.GO, 500);
  assert.match(C.normaliser(sulpice.lignes, { [cam.id]: { GOXTL: 'abc' } }).erreurs[0].message, /GO XTL : nombre attendu/);
});

test('le SQL 31 reconnaît le GO XTL des camions', () => {
  const sql = readFileSync(new URL('../supabase/sql/31_releve_camion_go_xtl.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes("unnest(array['FOD', 'GO', 'GOXTL', 'GNR', 'GNRXTL'])"));
  assert.ok(sql.includes("when 'GOXTL' then 'Gazole XTL'"));
});

test('camions : colonne Fioul 4S saisie, contrôlée et totalisée', () => {
  assert.ok(C.PRODUITS_CAMION.includes('FOD4S'));
  assert.equal(C.PRODUITS.FOD4S.court, 'Fioul 4S');
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const R = C.normaliser(sulpice.lignes, { [cam.id]: { FOD4S: '1 800', FOD: '200' } });
  assert.deepEqual(R.valeurs[cam.id], { FOD: 200, FOD4S: 1800 });
  const T = C.totaux(sulpice.lignes, R.valeurs);
  assert.equal(T.FOD4S, 1800);
  assert.equal(T.FOD, 200);
  assert.match(C.normaliser(sulpice.lignes, { [cam.id]: { FOD4S: 'abc' } }).erreurs[0].message, /Fioul 4S : nombre attendu/);
});

test('le SQL 32 reconnaît le Fioul 4S des camions', () => {
  const sql = readFileSync(new URL('../supabase/sql/32_releve_camion_fioul_4s.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes("unnest(array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL'])"));
  assert.ok(sql.includes("when 'FOD4S' then 'Fioul 4S'"));
});

test('camions : colonne AdBlue saisie, contrôlée et totalisée, bleu distinct du Fioul 4S', () => {
  assert.deepEqual(C.PRODUITS_CAMION, ['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE']);
  assert.ok(C.ORDRE_PRODUITS.includes('ADBLUE'));
  assert.equal(C.PRODUITS.ADBLUE.court, 'AdBlue');
  assert.notEqual(C.PRODUITS.ADBLUE.couleur, C.PRODUITS.FOD4S.couleur);
  const cam = sulpice.lignes.find(l => l.type === 'camion');
  const R = C.normaliser(sulpice.lignes, { [cam.id]: { ADBLUE: '900', GO: '100' } });
  assert.deepEqual(R.valeurs[cam.id], { GO: 100, ADBLUE: 900 });
  assert.equal(C.totaux(sulpice.lignes, R.valeurs).ADBLUE, 900);
  assert.match(C.normaliser(sulpice.lignes, { [cam.id]: { ADBLUE: 'abc' } }).erreurs[0].message, /AdBlue : nombre attendu/);
});

test('le SQL 33 et l’installation (SQL 20, 27, 30) reconnaissent l’AdBlue', () => {
  for (const f of ['33_releve_adblue.sql', '20_releve_stock.sql']) {
    const sql = readFileSync(new URL('../supabase/sql/' + f, import.meta.url), 'utf8');
    assert.ok(sql.includes("array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE']"), f);
    assert.ok(sql.includes("unnest(array['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE'])"), f);
    assert.ok(sql.includes("when 'ADBLUE' then 'AdBlue'"), f);
  }
  for (const f of ['33_releve_adblue.sql', '27_releve_depots_alx.sql', '30_releve_reappro.sql']) {
    const sql = readFileSync(new URL('../supabase/sql/' + f, import.meta.url), 'utf8');
    assert.ok(sql.includes("'GNR', 'GNRXTL', 'ADBLUE') then"), f);
  }
});

test('où livrer le prochain camion : creux, camions complets, seuil, tri par urgence', () => {
  const f = { code: 9, lignes: [
    { id: '9-A', type: 'cuve', produit: 'GO', capacite: 40 },                 // 5 000 L : sous 20 % -> seuil
    { id: '9-B', type: 'cuve', produit: 'GNR', capacite: 120, seuil: 30 },    // 25 000 L : seuil propre 30 m³ -> seuil
    { id: '9-C', type: 'cuve', produit: 'FOD', capacite: 60 },                // 20 000 L : creux 40 m³ -> 1 camion
    { id: '9-D', type: 'cuve', produit: 'FOD4S', capacite: 40 },              // 30 000 L : creux 10 m³ -> plein
    { id: '9-E', type: 'jumelles', produit: 'GNR', capacites: [60, 60] },    // pas de mesure -> inconnu
    { id: '9-F', type: 'camion' }
  ] };
  const rel = { valeurs: { '9-A': { litres: 5000 }, '9-B': { litres: 25000 }, '9-C': { litres: 20000 }, '9-D': { litres: 30000 } } };
  const rows = C.reappro([f], () => rel, { volume: 30, seuilPct: 20 });
  assert.deepEqual(rows.map(x => [x.ligne.id, x.statut]), [['9-A', 'seuil'], ['9-B', 'seuil'], ['9-C', 'camion'], ['9-D', 'plein'], ['9-E', 'inconnu']]);
  const b = rows.find(x => x.ligne.id === '9-B');
  assert.equal(b.creux, 95000); assert.equal(b.camions, 3); assert.ok(b.seuilPropre);
  assert.equal(rows.find(x => x.ligne.id === '9-C').camions, 1);
  const s = C.syntheseReappro(rows);
  assert.deepEqual(s.find(x => x.produit === 'GNR'), { produit: 'GNR', sousSeuil: 1, creux: 95000, camions: 3, cuves: 2 });
  assert.equal(C.reappro([f], () => null).every(x => x.statut === 'inconnu'), true);
});

test('immatriculations : mise en forme, contrôle, recherche par premières lettres', () => {
  const L = ['EH-038-CX', 'EH-171-FJ', 'EJ-664-PX', 'GT-664-ZK'];
  assert.equal(C.formeImmat('  ej–664  px '), 'EJ-664 PX');
  assert.ok(C.immatValide('ej-664-px'));
  assert.ok(!C.immatValide('x@y'));
  assert.ok(!C.immatValide('-AB'));
  assert.deepEqual(C.filtrerImmat(L, ''), { items: L, mode: 'tout' });
  assert.deepEqual(C.filtrerImmat(L, 'eh').items, ['EH-038-CX', 'EH-171-FJ']);
  assert.deepEqual(C.filtrerImmat(L, 'ej6').items, ['EJ-664-PX'], 'tirets ignorés dans la recherche');
  assert.deepEqual(C.filtrerImmat(L, '664'), { items: ['EJ-664-PX', 'GT-664-ZK'], mode: 'contient' }, 'à défaut de début, contient');
  assert.deepEqual(C.filtrerImmat(L, 'zz').items, []);
  assert.deepEqual(C.surligneImmat('EJ-664-PX', 'ej6'), [0, 4]);
  assert.equal(C.surligneImmat('EJ-664-PX', 'zz'), null);
});

test('le SQL 34 crée la liste des 28 camions et la réserve aux administrateurs', () => {
  const sql = readFileSync(new URL('../supabase/sql/34_releve_camions_immat.sql', import.meta.url), 'utf8');
  const vals = sql.slice(sql.indexOf('insert into public.rs_camions'), sql.indexOf('on conflict (immat) do nothing'));
  assert.equal((vals.match(/\('[A-Z]{2}-\d{3}-[A-Z]{2}'\)/g) || []).length, 28);
  for (const f of ['rs_camion_ajouter', 'rs_camion_modifier', 'rs_camion_supprimer']) {
    const corps = sql.slice(sql.indexOf(`function public.${f}`));
    assert.ok(corps.slice(0, 600).includes('rs_est_admin()'), f);
  }
  assert.ok(sql.includes("'camion_ajoute', 'camion_modifie', 'camion_supprime'"));
});

test('clôture mensuelle : un relevé du 26 au 5 compte pour le mois qui se clôt', () => {
  const k = C.moisCloture('2026-11-30');
  assert.equal(C.libelleMois(k), 'novembre 2026');
  assert.equal(C.moisCloture('2026-12-05'), k, 'le 5 du mois suivant compte encore');
  assert.equal(C.moisCloture('2026-12-06'), k + 1);
  assert.equal(C.libelleMois(C.moisCloture('2027-01-03')), 'décembre 2026', 'passage d\'année');
});

test('stock de clôture : dernier relevé du mois par dépôt, dépôts manquants signalés', () => {
  const fiches = [{ code: 1, nom: 'A' }, { code: 2, nom: 'B' }];
  const rel = [
    { depot_code: 1, date_stock: '2026-11-28', totaux: { FOD: 1000, GNR: 0 } },
    { depot_code: 1, date_stock: '2026-12-02', totaux: { FOD: 800, GNR: 500 } },
    { depot_code: 2, date_stock: '2026-10-31', totaux: { FOD: 300 } },
  ];
  const nov = C.cloture(fiches, rel, C.moisCloture('2026-11-30'));
  assert.equal(nov.lignes[0].releve.date_stock, '2026-12-02', 'le plus récent des relevés du mois');
  assert.deepEqual(nov.totaux, { FOD: 800, GNR: 500 });
  assert.equal(nov.total, 1300);
  assert.equal(nov.complet, false);
  assert.deepEqual(nov.manquants.map(f => f.nom), ['B']);
  assert.ok(C.cloture(fiches, rel, C.moisCloture('2026-10-31')).lignes[1].releve);
  assert.deepEqual(C.moisDisponibles(rel), [C.moisCloture('2026-11-30'), C.moisCloture('2026-10-31')]);
});

test('consommation interne valorisée et export CSV pour Excel', () => {
  const r = { lignes: [{ id: 'c1', type: 'divers' }, { id: 'k1', type: 'cuve' }],
    valeurs: { c1: { litres: 120.5, prix: 1765 }, k1: { litres: 9000 } } };
  const rows = C.consoValorisee([r]);
  assert.equal(rows.length, 1, 'les cuves ne sont pas des consommations');
  assert.equal(rows[0].prixM3, 1765);
  assert.equal(rows[0].prix, 1.765, 'prix saisi en €/m³, restitué en €/L');
  assert.equal(rows[0].valeur, 212.68, 'litres × prix au litre');
  assert.equal(C.eurosL(C.prixLitre(1765)), '1,765');
  assert.equal(C.eurosL(C.prixLitre(1895.4567)), '1,895', 'toujours 3 décimales');
  assert.equal(C.eurosL(C.prixLitre(1800)), '1,800');
  assert.equal(C.consoValorisee([{ lignes: r.lignes, valeurs: { c1: { litres: 10 } } }])[0].valeur, null, 'sans prix, pas de valeur');
  const t = C.csv([['Dépôt', 'Litres'], ['Saint-Paul; "nord"', 12.5], ['', null]]);
  assert.equal(t, '﻿Dépôt;Litres\r\n"Saint-Paul; ""nord""";12,5\r\n;\r\n');
});
