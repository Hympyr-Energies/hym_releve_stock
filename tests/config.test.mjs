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
  assert.deepEqual(C.PRODUITS_CAMION, ['FOD', 'GO', 'GNR', 'GNRXTL']);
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
