/* =====================================================================
   Relevés de stock · lecture de l'export ALX (relevé des cuves) et préremplissage des fiches
   Aucune dépendance : le fichier Excel est d'abord converti en lignes par SheetJS (chargé à la demande
   dans app.js), le CSV est lu ici.

   Format attendu (export ALX du 04/12/2026) : séparateur « ; », virgule décimale, en-tête
     Cuve;Carburant;Stock théorique;Stock mesuré;Stock Th. Au;Date à terme Station Public;Site
   Règle retenue (consigne de Quentin, 04/12/2026) : seule la colonne « Stock mesuré » est reprise.
     - Stock mesuré > 0 : la ligne de la fiche est préremplie avec cette valeur (arrondie à 2 décimales).
     - Stock mesuré à 0 ou vide : la ligne n'est PAS préremplie (un 0 peut être une mesure absente) ;
       elle reste à saisir à la main et l'aperçu le signale.
     - « Stock théorique » n'est jamais repris : il ne sert qu'à l'information dans l'aperçu.
   Correspondance cuve ALX -> ligne de fiche : propriété « alx » de chaque ligne, stockée en base
   (rs_fiches.lignes) et modifiable dans l'onglet Dépôts. Rien n'est codé en dur ici.
   ===================================================================== */
(function (racine) {
  'use strict';

  /* Codes « Carburant » de l'export, déduits de l'export du 04/12/2026 rapproché des cuves données par
     Quentin. Hypothèse : ils servent uniquement à signaler une incohérence probable, jamais à bloquer. */
  const CARBURANTS_ALX = {
    1: { libelle: 'Gazole', produits: ['GO', 'GOEFF'] },
    5: { libelle: 'GNR XTL', produits: ['GNRXTL'] },
    7: { libelle: 'GNR', produits: ['GNR'] },
    10: { libelle: 'Fioul ordinaire', produits: ['FOD'] },
    12: { libelle: 'HVO', produits: ['HVO'] },
    13: { libelle: 'Fioul 4 saisons', produits: ['FOD4S'] }
  };

  const sansAccent = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cle = s => sansAccent(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* Numéro de cuve normalisé : « 0020 », « 20 », 20, « 20.0 » -> « 20 » ; texte libre gardé tel quel */
  function numCuve(v) {
    const s = String(v ?? '').trim();
    if (/^\d+([.,]0+)?$/.test(s)) return String(parseInt(s, 10));
    return s.toUpperCase();
  }
  /* Nombre de l'export : 2851,28999999999 / 13075 / « 13 075 ». Vide -> null ; illisible -> NaN */
  function nombre(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const s = String(v).replace(/[\s  ]/g, '').replace(',', '.');
    if (s === '') return null;
    return /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN;
  }
  const arrondi2 = n => Math.round(n * 100) / 100;

  /* CSV -> tableau de lignes. Séparateur détecté sur l'en-tête (; puis tabulation puis ,). Guillemets gérés. */
  function lireCSV(texte) {
    const t = String(texte || '').replace(/^﻿/, '');
    const premiere = t.split(/\r?\n/, 1)[0] || '';
    const sep = [';', '\t', ','].map(s => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], champ = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) {
        if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else q = false; }
        else champ += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        row.push(champ); rows.push(row); row = []; champ = '';
      } else champ += c;
    }
    if (champ !== '' || row.length) { row.push(champ); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
  }

  /* Repère les colonnes utiles d'après l'en-tête (insensible aux accents, à la casse, aux espaces) */
  const COLONNES = {
    cuve: k => k === 'cuve' || k === 'n cuve' || k === 'numero cuve',
    carburant: k => k === 'carburant' || k === 'code carburant',
    theorique: k => k === 'stock theorique',
    mesure: k => k === 'stock mesure',
    date: k => k.startsWith('date'),
    site: k => k === 'site'
  };
  function trouverEntete(rows) {
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
      const ks = rows[i].map(cle), idx = {};
      Object.entries(COLONNES).forEach(([nom, test]) => { const j = ks.findIndex(test); if (j >= 0) idx[nom] = j; });
      if (idx.cuve !== undefined && idx.mesure !== undefined) return { ligne: i, idx };
    }
    return null;
  }

  /* Date de l'export : « 04/12/2026 15:16:34 », « 01/01/2000 » (pas de date), numéro de série Excel. -> ISO ou null */
  function dateExport(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' && v > 30000 && v < 80000) {           // série Excel (jours depuis 1899-12-30)
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 864e5));
      return d.toISOString().slice(0, 16);
    }
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 16);
    const m = String(v).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` + (m[4] ? `T${m[4].padStart(2, '0')}:${m[5]}` : '');
    return iso.startsWith('2000-01-01') ? null : iso;                 // 01/01/2000 = pas de date dans ALX
  }

  /* Lignes brutes (CSV ou Excel converti) -> { cuves: [...], erreurs: [...] } */
  function lireExport(rows) {
    const e = trouverEntete(rows || []);
    if (!e) return { cuves: [], erreurs: ['Colonnes « Cuve » et « Stock mesuré » introuvables : est-ce bien l\'export ALX des cuves ?'] };
    const { idx } = e, cuves = [], erreurs = [];
    rows.slice(e.ligne + 1).forEach((r, k) => {
      const cuve = numCuve(r[idx.cuve]);
      if (!cuve) return;
      const mesure = nombre(r[idx.mesure]);
      const theorique = idx.theorique !== undefined ? nombre(r[idx.theorique]) : null;
      if (Number.isNaN(mesure)) erreurs.push(`Ligne ${e.ligne + k + 2} (cuve ${cuve}) : stock mesuré illisible « ${r[idx.mesure]} »`);
      cuves.push({
        cuve,
        carburant: idx.carburant !== undefined ? (nombre(r[idx.carburant]) ?? null) : null,
        site: idx.site !== undefined ? String(r[idx.site] ?? '').trim() : '',
        mesure: Number.isNaN(mesure) ? null : mesure,
        theorique: Number.isNaN(theorique) ? null : theorique,
        date: idx.date !== undefined ? dateExport(r[idx.date]) : null
      });
    });
    if (!cuves.length && !erreurs.length) erreurs.push('Le fichier ne contient aucune cuve.');
    return { cuves, erreurs };
  }

  /* Rapprochement export <-> fiches des dépôts actifs.
     fiches : [{ code, nom, court, lignes }] ; capacite(l) : capacité en litres ou null ; produits : référentiel.
     Renvoie { depots: [{ fiche, lignes: [{ ligne, cuve, litres, alertes }], manuelles: [ligne], absentes: [ligne] }],
               ignorees: [cuve non rattachée], doublons: [n° cuve], erreurs } */
  function rapprocher(fiches, cuves, { capacite = () => null } = {}) {
    const parNum = new Map(), doublons = new Set();
    cuves.forEach(c => { if (parNum.has(c.cuve)) doublons.add(c.cuve); else parNum.set(c.cuve, c); });
    const utilisees = new Set();
    const depots = fiches.map(f => {
      const lignes = [], manuelles = [], absentes = [];
      f.lignes.forEach(l => {
        if (l.type === 'camion') return;
        const n = l.alx ? numCuve(l.alx) : '';
        if (!n) { manuelles.push(l); return; }
        const c = parNum.get(n);
        if (!c) { absentes.push(l); return; }
        utilisees.add(n);
        const alertes = [];
        let litres = null;
        if (c.mesure !== null && c.mesure > 0) litres = arrondi2(c.mesure);
        else alertes.push(c.theorique ? `stock mesuré à 0 dans l'export (théorique ${arrondi2(c.theorique)} L non repris) : à saisir à la main`
                                      : 'stock mesuré à 0 ou vide dans l\'export : à saisir à la main');
        const cap = capacite(l);
        if (litres !== null && cap && litres > cap) alertes.push(`${litres} L dépasse la capacité de la ligne (${cap} L)`);
        const ca = CARBURANTS_ALX[c.carburant];
        if (ca && l.produit && !ca.produits.includes(l.produit)) alertes.push(`l'export indique du ${ca.libelle} (code ${c.carburant}) pour cette cuve : vérifiez la correspondance`);
        if (doublons.has(n)) alertes.push(`la cuve ${n} apparaît plusieurs fois dans le fichier : première ligne retenue`);
        lignes.push({ ligne: l, cuve: c, litres, alertes });
      });
      return { fiche: f, lignes, manuelles, absentes };
    });
    const ignorees = cuves.filter((c, i) => !utilisees.has(c.cuve) && cuves.findIndex(x => x.cuve === c.cuve) === i);
    return { depots, ignorees, doublons: [...doublons] };
  }

  /* Contrôle d'une correspondance avant enregistrement d'un dépôt : un n° de cuve ALX ne peut servir qu'une fois
     parmi les dépôts actifs. Renvoie la liste des conflits [{ cuve, depot, ligne }]. */
  function conflitsAlx(fiches, codeEnCours, lignes) {
    const pris = new Map();
    fiches.filter(f => f.code !== codeEnCours && f.actif !== false)
      .forEach(f => f.lignes.forEach(l => { if (l.alx) pris.set(numCuve(l.alx), { depot: f, ligne: l }); }));
    const vus = new Map(), out = [];
    lignes.forEach(l => {
      if (!l.alx) return;
      const n = numCuve(l.alx);
      if (pris.has(n)) out.push({ cuve: n, ...pris.get(n) });
      else if (vus.has(n)) out.push({ cuve: n, depot: null, ligne: vus.get(n) });
      else vus.set(n, l);
    });
    return out;
  }

  const API = { CARBURANTS_ALX, lireCSV, lireExport, rapprocher, conflitsAlx, numCuve, nombre, dateExport };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else racine.RS_ALX = API;
})(typeof window !== 'undefined' ? window : globalThis);
