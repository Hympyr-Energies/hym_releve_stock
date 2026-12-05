// Données : export ALX du 04/12/2026 dont les stocks ont été remplacés par des valeurs fictives
// (le dépôt est public) ; numéros de cuve, codes carburant, sites et dates sont ceux de l'export réel.
// Import de l'export ALX : lecture, règle « Stock mesuré », rapprochement avec les fiches.
// Lancement : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/config.js');
const A = require('../js/alx.js');

const csv = readFileSync(new URL('./donnees/export_alx_exemple.csv', import.meta.url), 'utf8');
const lu = A.lireExport(A.lireCSV(csv));
const R = A.rapprocher(C.FICHES, lu.cuves, { capacite: C.capaciteLitres });
const dep = code => R.depots.find(d => d.fiche.code === code);
const val = (code, id) => (dep(code).lignes.find(x => x.ligne.id === id) || {}).litres;

test('lecture du CSV ALX : 30 cuves, nombres à virgule, BOM, sans erreur', () => {
  assert.equal(lu.erreurs.length, 0);
  assert.equal(lu.cuves.length, 30);
  const c4 = lu.cuves.find(c => c.cuve === '4');
  assert.equal(Math.round(c4.theorique * 100) / 100, 212.29);
  assert.equal(c4.mesure, 0);
  assert.equal(c4.date, '2026-12-04T15:16');
  assert.equal(lu.cuves.find(c => c.cuve === '20').date, null);   // 01/01/2000 = pas de date
});

test('seul le Stock mesuré est repris', () => {
  assert.equal(val(7, '7-GO'), 840);
  assert.equal(val(7, '7-FOD'), 877);
  assert.equal(val(7, '7-GNR'), 914);
  assert.equal(val(1, '1-GO4'), 4133);
  assert.equal(val(1, '1-XTL'), 3874);
  assert.equal(val(2, '2-GNR'), 29874);        // 2 cuves reliées : un seul total
  assert.equal(val(5, '5-GOE'), 711);
  assert.equal(val(4, '4-GOE'), 1044);
});

test('stock mesuré à 0 : ligne non préremplie et signalée', () => {
  const r = A.rapprocher([{ code: 9, lignes: [{ id: '9-X', type: 'cuve', produit: 'GO', capacite: 40, alx: '4' }] }], lu.cuves, { capacite: C.capaciteLitres });
  const l = r.depots[0].lignes[0];
  assert.equal(l.litres, null);
  assert.match(l.alertes[0], /à saisir à la main/);
});

test('lignes sans n° ALX = saisie manuelle ; cuves du fichier non rattachées listées', () => {
  assert.deepEqual(dep(2).manuelles.map(l => l.id).filter(id => !/CAM/.test(id)), ['2-F4S', '2-GOA', '2-CONSO', '2-CIH', '2-CIA', '2-ADD']);
  assert.equal(dep(3).lignes.length, 0);
  assert.deepEqual(R.ignorees.map(c => c.cuve).sort(), ['110', '3301', '3302', '3303', '3304', '4', '5', '6', '8104'].sort());
});

test('contrôle du code carburant : aucune incohérence (Montréjeau corrigé le 05/12)', () => {
  R.depots.forEach(d => d.lignes.forEach(x => assert.deepEqual(x.alertes, [], x.ligne.id)));
  // une cuve rattachée au mauvais produit est signalée
  const r = A.rapprocher([{ code: 9, lignes: [{ id: '9-X', type: 'cuve', produit: 'FOD', capacite: 40, alx: '6511' }] }], lu.cuves, { capacite: C.capaciteLitres });
  assert.match(r.depots[0].lignes[0].alertes[0], /GNR \(code 7\)/);
});

test('valeurs préremplies acceptées par le contrôle de saisie', () => {
  R.depots.forEach(d => {
    const saisie = Object.fromEntries(d.lignes.filter(x => x.litres !== null).map(x => [x.ligne.id, { litres: C.litres(x.litres) }]));
    assert.deepEqual(C.normaliser(d.fiche.lignes, saisie).erreurs, [], d.fiche.nom);
  });
});

test('CSV à la virgule et Excel converti (nombres natifs) lus pareil', () => {
  const rows = [['Cuve', 'Carburant', 'Stock théorique', 'Stock mesuré', 'Site'], [20, 1, 0, 13075.004, 5]];
  assert.equal(A.lireExport(rows).cuves[0].mesure, 13075.004);
  const r = A.rapprocher(C.FICHES, A.lireExport(rows).cuves, { capacite: C.capaciteLitres });
  assert.equal(r.depots.find(d => d.fiche.code === 7).lignes[0].litres, 13075);
  assert.equal(A.lireExport(A.lireCSV('Cuve,Stock mesuré\n"20","1 234,5"\n')).cuves[0].mesure, 1234.5);
  assert.match(A.lireExport([['a', 'b']]).erreurs[0], /introuvables/);
});

test('un n° de cuve ALX ne sert qu’une fois parmi les dépôts actifs', () => {
  const lignes = [{ id: '9-A', alx: '0020' }, { id: '9-B', alx: '900' }, { id: '9-C', alx: '900' }];
  const c = A.conflitsAlx(C.FICHES, 9, lignes);
  assert.deepEqual(c.map(x => x.cuve), ['20', '900']);
  assert.equal(c[0].depot.code, 7);
  assert.equal(A.conflitsAlx(C.FICHES, 7, C.fiche(7).lignes).length, 0);
});
