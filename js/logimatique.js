/* =====================================================================
   Relevés de stock · lecture de l'export de stock Logimatique et rapprochement avec les relevés
   Sans dépendance (le CSV est découpé par RS_ALX.lireCSV dans app.js). Testé : tests/logimatique.test.mjs

   Format attendu (export reçu le 11/12/2026, un fichier par dépôt) : Windows-1252, séparateur « ; »,
     Date;Dépôt;Localisation;Code Produit;Désignation Produit;Unité;Quantité;Prix Achat H.T.;Total H.T.
   - dépôt 1 sans guillemets, les autres entre guillemets avec espaces et zéros en tête (00010,245) ;
   - Quantité en m³, Prix Achat H.T. = prix moyen d'achat (CMUP) en €/m³, Total H.T. en € ;
   - Date = dernier mouvement du produit, PAS la date d'arrêté : l'arrêté est choisi à l'import
     (par défaut la date la plus récente du fichier).
   Codes produit : 1 = fioul (ordinaire et 4 saisons confondus), 2 gazole, 2E gazole efficient, 2XTL gazole XTL,
   4 GNR, 4XTL GNR XTL. Les autres codes (conso interne 2C, 2CS…) sont gardés, sans équivalent dans les relevés.
   ===================================================================== */
(function (racine) {
  'use strict';

  /* Code produit Logimatique -> produits des relevés qui lui correspondent */
  const PRODUITS_LOGI = {
    '1': { libelle: 'Fioul', produits: ['FOD', 'FOD4S'] },
    '2': { libelle: 'Gazole', produits: ['GO'] },
    '2E': { libelle: 'Gazole efficient', produits: ['GOEFF'] },
    '2XTL': { libelle: 'Gazole XTL et HVO', produits: ['GOXTL', 'HVO'] },   // HVO compris dans le 2XTL (DAF, 11/12/2026)
    '4': { libelle: 'GNR', produits: ['GNR'] },
    '4XTL': { libelle: 'GNR XTL', produits: ['GNRXTL'] }
  };
  /* Dépôt « P » : achat-revente en direct, censé être à 0 (produit en camion avant livraison, conso refacturée). */
  const DEPOT_P = 'P';

  const cle = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* « 00010,245 » / « 1632,342 » / « 1 632,34 » -> nombre ; vide -> null ; illisible -> NaN */
  function nombre(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const s = String(v).replace(/[\s  ]/g, '').replace(',', '.');
    if (s === '') return null;
    return /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN;
  }
  /* « 30/11/2026 » -> « 2026-11-30 » ; sinon null */
  function dateIso(v) {
    const m = String(v ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const [j, mo, a] = [+m[1], +m[2], +m[3]], d = new Date(Date.UTC(a, mo - 1, j));
    return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? `${a}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}` : null;
  }
  /* « 05 » -> « 5 » ; « p » -> « P » */
  function depot(v) {
    const s = String(v ?? '').trim().toUpperCase();
    return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s;
  }

  const COLONNES = {
    date: k => k === 'date',
    depot: k => k === 'depot',
    produit: k => k === 'code produit',
    designation: k => k.startsWith('designation'),
    quantite: k => k === 'quantite',
    prix: k => k.startsWith('prix achat'),
    total: k => k.startsWith('total')
  };

  /* Lignes (tableau de tableaux) -> { lignes, erreurs, arrete }. Les doublons dépôt + produit sont additionnés. */
  function lireExport(rows) {
    const erreurs = [];
    let h = -1, col = {};
    for (let i = 0; i < Math.min(rows.length, 10) && h < 0; i++) {
      const ks = rows[i].map(cle), c = {};
      Object.entries(COLONNES).forEach(([n, f]) => { const j = ks.findIndex(f); if (j >= 0) c[n] = j; });
      if (c.depot !== undefined && c.produit !== undefined && c.quantite !== undefined) { h = i; col = c; }
    }
    if (h < 0) return { lignes: [], erreurs: ['En-tête introuvable : colonnes « Dépôt », « Code Produit » et « Quantité » attendues.'], arrete: null };
    const par = new Map();
    rows.slice(h + 1).forEach((r, i) => {
      const n = h + i + 2, v = k => col[k] === undefined ? '' : r[col[k]];
      const d = depot(v('depot')), p = String(v('produit') ?? '').trim().toUpperCase();
      if (!d && !p) return;
      if (!/^[A-Z0-9]{1,6}$/.test(d)) { erreurs.push(`Ligne ${n} : dépôt « ${d} » illisible, ignorée.`); return; }
      if (!p) { erreurs.push(`Ligne ${n} : code produit vide, ignorée.`); return; }
      const m3 = nombre(v('quantite')), prix = nombre(v('prix')), total = nombre(v('total'));
      if (m3 === null || Number.isNaN(m3)) { erreurs.push(`Ligne ${n} (${d} · ${p}) : quantité illisible, ignorée.`); return; }
      const k = d + '|' + p, x = par.get(k);
      const ligne = { depot: d, produit: p, designation: String(v('designation') ?? '').trim(), mouvement_le: dateIso(v('date')),
        m3, prix_m3: Number.isNaN(prix) ? null : prix, total_ht: Number.isNaN(total) || total === null ? (prix !== null && !Number.isNaN(prix) ? Math.round(m3 * prix * 100) / 100 : null) : total };
      if (!x) { par.set(k, ligne); return; }
      x.m3 = Math.round((x.m3 + m3) * 1000) / 1000;
      x.total_ht = x.total_ht === null || ligne.total_ht === null ? null : Math.round((x.total_ht + ligne.total_ht) * 100) / 100;
      x.prix_m3 = x.total_ht !== null && x.m3 ? Math.round(x.total_ht / x.m3 * 1000) / 1000 : null;
      if (ligne.mouvement_le && (!x.mouvement_le || ligne.mouvement_le > x.mouvement_le)) x.mouvement_le = ligne.mouvement_le;
    });
    const lignes = [...par.values()];
    const dates = lignes.map(l => l.mouvement_le).filter(Boolean).sort();
    lignes.filter(l => l.m3 < 0).forEach(l => erreurs.push(`Dépôt ${l.depot} · ${l.produit} : quantité négative (${String(l.m3).replace('.', ',')} m³), à corriger dans Logimatique.`));
    return { lignes, erreurs, arrete: dates.length ? dates[dates.length - 1] : null };
  }

  /* Rapprochement d'un arrêté Logimatique avec la clôture du même mois (C.cloture) :
     par dépôt, une ligne par code produit, litres Logimatique, litres relevés, écart (relevé − Logimatique), valeur.
     Les produits relevés sans code Logimatique sont ajoutés (« relevé seulement »). */
  function totalP(cloture) {
    if (!cloture) return null;
    const avec = cloture.lignes.filter(x => x.releve);
    if (!avec.length) return null;
    const t = {}; avec.forEach(x => Object.entries(x.totauxP || {}).forEach(([p, n]) => { t[p] = (t[p] || 0) + n; }));
    return t;
  }
  function rapprocher(lignes, cloture, ordreProduits) {
    const parDepot = new Map();
    lignes.forEach(l => { if (!parDepot.has(l.depot)) parDepot.set(l.depot, []); parDepot.get(l.depot).push(l); });
    // ordre explicite : les clés numériques d'un objet (« 1 », « 2 », « 4 ») passeraient avant « 2E »
    const ORDRE = ['1', '2', '2E', '2XTL', '4', '4XTL'], rangLogi = p => { const k = ORDRE.indexOf(p); return k < 0 ? 99 : k; };
    const depots = [...parDepot.entries()].map(([d, ls]) => {
      const cl = cloture && d !== DEPOT_P ? cloture.lignes.find(x => String(x.fiche.code).toUpperCase() === d) : null;
      // Dépôt P : relevé = camions cochés « achat-revente (P) » dans les relevés du mois, tous dépôts confondus
      const tot = d === DEPOT_P ? totalP(cloture) : cl && cl.releve ? cl.totaux : null, couverts = new Set();
      const rows = ls.slice().sort((a, b) => rangLogi(a.produit) - rangLogi(b.produit) || a.produit.localeCompare(b.produit)).map(l => {
        const map = PRODUITS_LOGI[l.produit], litres = Math.round(l.m3 * 1e6) / 1000;   // m³ -> litres sans arrondi (0,001 m³ = 1 L)
        let releve = null;
        if (map && tot) { releve = map.produits.reduce((s, p) => s + (tot[p] || 0), 0); map.produits.forEach(p => couverts.add(p)); }
        return { produit: l.produit, libelle: map ? map.libelle : (l.designation || l.produit), designation: l.designation, connu: !!map,
          litres, releve, ecart: releve === null ? null : Math.round((releve - litres) * 1000) / 1000, prixL: l.prix_m3 === null ? null : l.prix_m3 / 1000, valeur: l.total_ht, mouvement_le: l.mouvement_le,
          m3: l.m3, prix_m3: l.prix_m3, modifie: !!l.modifie_le, ajoute: l.origine === 'saisie', m3_import: l.m3_import ?? null, prix_import: l.prix_import ?? null };
      });
      if (tot) (ordreProduits || Object.keys(tot)).filter(p => tot[p] && !couverts.has(p)).forEach(p => rows.push({ produit: p, libelle: p, connu: false, seul: true,
        litres: null, releve: tot[p], ecart: null, prixL: null, valeur: null }));
      const somme = k => rows.reduce((s, r) => s + (r[k] || 0), 0);
      return { depot: d, fiche: cl ? cl.fiche : null, releve: cl ? cl.releve : null, rows,
        litres: somme('litres'), valeur: Math.round(somme('valeur') * 100) / 100,
        ecart: rows.some(r => r.ecart !== null) ? rows.reduce((s, r) => s + (r.ecart || 0), 0) : null };
    }).sort((a, b) => (a.depot === DEPOT_P) - (b.depot === DEPOT_P) || (+a.depot || 1e9) - (+b.depot || 1e9) || a.depot.localeCompare(b.depot));
    const p = depots.find(x => x.depot === DEPOT_P);
    const avecReleve = depots.filter(x => x.rows.some(r => r.ecart !== null));
    return { depots, valeur: Math.round(depots.reduce((s, x) => s + x.valeur, 0) * 100) / 100, litres: depots.reduce((s, x) => s + x.litres, 0),
      ecart: avecReleve.length ? avecReleve.reduce((s, x) => s + x.ecart, 0) : null,
      // Tous les écarts à 0 : l'export a été fait après la saisie de l'inventaire, il ne mesure pas d'écart.
      identique: avecReleve.length > 0 && avecReleve.every(x => x.rows.every(r => r.ecart === null || r.ecart === 0)),
      // dépôts dont toutes les quantités sont égales au relevé (au litre près) : export probablement fait après l'inventaire
      depotsIdentiques: avecReleve.filter(x => x.depot !== DEPOT_P && x.rows.every(r => r.ecart === null || r.ecart === 0)).map(x => x.depot),
      depotP: p && p.rows.some(r => r.litres) ? p : null };
  }

  const API = { PRODUITS_LOGI, DEPOT_P, lireExport, rapprocher, nombre, dateIso, depot };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else racine.RS_LOGI = API;
})(typeof window !== 'undefined' ? window : globalThis);
