// Export de stock Logimatique : lecture et rapprochement avec la clôture des relevés.
// Format réel (en-tête, guillemets, zéros en tête, dates) ; quantités et prix FICTIFS (le dépôt est public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const A = require('../js/alx.js');
const G = require('../js/logimatique.js');

const ENTETE = 'Date;Dépôt;Localisation;Code Produit;Désignation Produit;Unité;Quantité;Prix Achat H.T.;Total H.T.';
const DEPOT1 = [ENTETE,
  '30/11/2026;1;        ;2;GAZOLE                             ;M3        ;100,5;1500,000;150750,00',
  '31/10/2026;1;        ;2XTL            ;GAZOLE XTL                         ;M3        ;1,2;1800,000;2160',
  '30/11/2026;1;        ;1;FIOUL DOMESTIQUE                   ;M3        ;50;1100,000;55000'].join('\r\n');
const DEPOT5 = [ENTETE,
  '30/11/2026;"05";"        ";"2E              ";"ESSO DIESEL EFFICIENT              ";"M3        ";00010,000;01600,000;016000,00',
  '30/11/2026;"5";"        ";"4               ";"GNR                                ";"M3        ";00020,000;00900,000;018000,00',
  '08/04/2026;"5";"        ";"2               ";"GAZOLE                             ";"M3        ";-00001,000;01600,000;-01600,00'].join('\r\n');
const DEPOTP = [ENTETE, '30/11/2026;"P";"";"2C";"CONSO INTERNE";"M3";00005,000;01650,000;008250,00'].join('\n');

test('lecture : guillemets, zéros en tête, virgule décimale, date de mouvement', () => {
  const lu = G.lireExport(A.lireCSV(DEPOT1));
  assert.deepEqual(lu.erreurs, []);
  assert.equal(lu.lignes.length, 3);
  assert.deepEqual(lu.lignes[0], { depot: '1', produit: '2', designation: 'GAZOLE', mouvement_le: '2026-11-30', m3: 100.5, prix_m3: 1500, total_ht: 150750 });
  assert.equal(lu.lignes[1].produit, '2XTL');
  assert.equal(lu.lignes[1].mouvement_le, '2026-10-31');
  assert.equal(lu.arrete, '2026-11-30', "arrêté = date la plus récente, pas celle de chaque ligne");
  const l5 = G.lireExport(A.lireCSV(DEPOT5));
  assert.equal(l5.lignes[0].depot, '5', '« 05 » devient « 5 »');
  assert.equal(l5.lignes[0].m3, 10);
  assert.match(l5.erreurs[0], /quantité négative/);
});

test('lecture : en-tête absent, quantité illisible, doublons additionnés', () => {
  assert.match(G.lireExport([['a', 'b'], ['1', '2']]).erreurs[0], /En-tête introuvable/);
  const lu = G.lireExport(A.lireCSV([ENTETE, '30/11/2026;2;;4;GNR;M3;10;900;9000', '30/11/2026;2;;4;GNR;M3;5;1200;6000', '30/11/2026;2;;1;FOD;M3;abc;1;1'].join('\n')));
  assert.equal(lu.lignes.length, 1);
  assert.equal(lu.lignes[0].m3, 15);
  assert.equal(lu.lignes[0].total_ht, 15000);
  assert.equal(lu.lignes[0].prix_m3, 1000, 'prix recalculé = total ÷ quantité');
  assert.match(lu.erreurs[0], /quantité illisible/);
  assert.equal(G.dateIso('31/02/2026'), null);
  assert.equal(G.nombre('1 632,34'), 1632.34);
});

test('rapprochement : fioul = FOD + FOD4S, HVO dans 2XTL, écart = relevé − Logimatique, produits relevés seuls, dépôt P', () => {
  const lignes = [...G.lireExport(A.lireCSV(DEPOT1)).lignes, ...G.lireExport(A.lireCSV(DEPOTP)).lignes];
  const cloture = { lignes: [{ fiche: { code: 1, nom: 'Dépôt un', court: 'Un' }, releve: { date_stock: '2026-11-30' },
    totaux: { GO: 110500, GOXTL: 1200, FOD: 30000, FOD4S: 20000, HVO: 500, ADBLUE: 300 } }] };
  const r = G.rapprocher(lignes, cloture, ['FOD', 'FOD4S', 'GO', 'GOXTL', 'HVO', 'ADBLUE']);
  const d1 = r.depots[0];
  assert.equal(d1.depot, '1');
  assert.deepEqual(d1.rows.map(x => [x.produit, x.litres, x.releve, x.ecart]),
    [['1', 50000, 50000, 0], ['2', 100500, 110500, 10000], ['2XTL', 1200, 1700, 500], ['ADBLUE', null, 300, null]]);
  assert.equal(d1.rows[0].prixL, 1.1);
  assert.equal(d1.valeur, 207910);
  assert.equal(d1.ecart, 10500);
  assert.equal(r.depots[1].depot, 'P', 'le dépôt P vient en dernier');
  assert.equal(r.depotP.litres, 5000);
  assert.equal(r.valeur, 216160);
  assert.equal(r.identique, false);
  assert.deepEqual(r.depotsIdentiques, []);
});

test('rapprochement : export fait après inventaire (tous les écarts nuls) et dépôt sans relevé', () => {
  const lignes = G.lireExport(A.lireCSV(DEPOT1)).lignes;
  const cl = { lignes: [{ fiche: { code: 1 }, releve: {}, totaux: { GO: 100500, GOXTL: 1200, FOD: 50000 } }] };
  assert.equal(G.rapprocher(lignes, cl).identique, true);
  assert.deepEqual(G.rapprocher(lignes, cl).depotsIdentiques, ['1']);
  const sans = G.rapprocher(lignes, { lignes: [{ fiche: { code: 1 }, releve: null, totaux: {} }] });
  assert.equal(sans.ecart, null);
  assert.ok(sans.depots[0].rows.every(x => x.releve === null));
  assert.equal(sans.depotP, null);
});

test('rapprochement : ordre des produits 1, 2, 2E, 2XTL, 4, 4XTL puis autres codes', () => {
  const l = ['4XTL', '2C', '4', '2E', '1', '2XTL', '2'].map(p => ({ depot: '3', produit: p, designation: '', m3: 1, prix_m3: 1000, total_ht: 1000 }));
  assert.deepEqual(G.rapprocher(l, null).depots[0].rows.map(r => r.produit), ['1', '2', '2E', '2XTL', '4', '4XTL', '2C']);
});

test('camion « achat-revente (P) » : hors des totaux du dépôt, compté dans le dépôt P', () => {
  const C = require('../js/config.js');
  const lignes = [{ id: 'c1', type: 'camion', section: 'Camions' }, { id: 'c2', type: 'camion', section: 'Camions' }, { id: 'g', type: 'cuve', produit: 'GO', capacite: 70 }];
  const n = C.normaliser(lignes, { c1: { immat: 'aa-123-bb', GO: '36 221', p: '1' }, c2: { GO: '1000' }, g: { litres: '5000' } });
  assert.equal(n.valeurs.c1.p, true);
  assert.equal(n.valeurs.c2.p, undefined);
  assert.equal(C.normaliser(lignes, { c1: { p: '1' } }).vide, true, 'case P seule : rien à enregistrer');
  assert.deepEqual(C.totaux(lignes, n.valeurs), { GO: 6000 });
  assert.deepEqual(C.totauxP(lignes, n.valeurs), { GO: 36221 });
  const cl = C.cloture([{ code: 1 }], [{ depot_code: 1, date_stock: '2026-11-30', lignes, valeurs: n.valeurs, totaux: C.totaux(lignes, n.valeurs) }], 2026 * 12 + 10);
  const logi = [{ depot: '1', produit: '2', m3: 6, prix_m3: 1600, total_ht: 9600 }, { depot: 'P', produit: '2', m3: 36.221, prix_m3: 1600, total_ht: 57953.6 },
    { depot: 'P', produit: '2C', designation: 'GASOIL CONSO INTERNE', m3: 5, prix_m3: 1650, total_ht: 8250 }];
  const r = G.rapprocher(logi, cl);
  assert.deepEqual(r.depots.map(d => [d.depot, d.ecart]), [['1', 0], ['P', 0]]);
  assert.deepEqual(r.depots[1].rows.map(x => [x.produit, x.releve]), [['2', 36221], ['2C', null]]);
});
