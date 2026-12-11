/* =====================================================================
   Relevés de stock Hympyr Energies · référentiel et calculs (aucune dépendance)
   - Produits et couleurs : repris de la grille tarifaire (js/calcul.js), GNR XTL = même orange que le GNR
     (choix de Quentin, 01/12/2026), HVO = bleu-vert proposé.
   - FICHES : fiches de départ des dépôts (validées le 01/12/2026, n° de cuve ALX donnés le 04/12/2026).
     Depuis le 04/12/2026, les dépôts se gèrent dans l'onglet Dépôts : c'est la base (rs_fiches) qui fait foi.
     Ce fichier ne sert plus qu'à la première installation (script SQL 20, qui n'écrase plus une fiche existante)
     et aux tests.
   - alx : numéro de la cuve dans l'export ALX ; la ligne est préremplie par l'import (js/alx.js).
   - Types de ligne :
       cuve      une cuve, un produit, une capacité (m³, null = à compléter)
       jumelles  plusieurs cuves reliées à une même jauge : une ligne par cuve, un seul litrage
       camion    immatriculation écrite à la main + litres par produit (fioul, fioul 4S, gasoil, GO XTL, GNR, GNR XTL, AdBlue)
       divers    cuve conso, conso interne, additif : libellé, capacité facultative, prix moyen facultatif
   ===================================================================== */
(function (racine) {
  'use strict';

  const PRODUITS = {
    FOD:    { nom: 'Fioul domestique ordinaire', court: 'Fioul', famille: 'Fioul', couleur: '#C62828' },
    FOD4S:  { nom: 'ESSO Fioul 4 saisons plus', court: 'Fioul 4S', famille: 'Fioul', couleur: '#1E5FB4' },
    GO:     { nom: 'Gazole', court: 'Gasoil', famille: 'Gazole', couleur: '#E3B505' },
    GOXTL:  { nom: 'Gazole XTL', court: 'GO XTL', famille: 'Gazole', couleur: '#E3B505' },
    GOEFF:  { nom: 'Gazole Efficient', court: 'Gazole Efficient', famille: 'Gazole', couleur: '#B88A00' },
    HVO:    { nom: 'HVO', court: 'HVO', famille: 'Gazole', couleur: '#0E8C7F' },
    GNR:    { nom: 'GNR', court: 'GNR', famille: 'GNR', couleur: '#E07A12' },
    GNRXTL: { nom: 'GNR XTL', court: 'GNR XTL', famille: 'GNR', couleur: '#E07A12' },
    ADBLUE: { nom: 'AdBlue', court: 'AdBlue', famille: 'AdBlue', couleur: '#3AA8E0' }
  };
  /* GO XTL (07/12/2026) : même jaune que le gazole, sur le modèle du GNR XTL (même orange que le GNR).
     AdBlue (07/12/2026) : bleu ciel, volontairement éloigné du bleu roi du Fioul 4S (demande de Quentin). */
  const ORDRE_PRODUITS = ['FOD', 'FOD4S', 'GO', 'GOXTL', 'GOEFF', 'HVO', 'GNR', 'GNRXTL', 'ADBLUE'];
  /* Produits d'une ligne « camion », dans l'ordre des cases (GNR XTL ajouté le 04/12/2026, GO XTL, Fioul 4S et AdBlue le 07/12/2026, à la demande de Quentin) */
  const PRODUITS_CAMION = ['FOD', 'FOD4S', 'GO', 'GOXTL', 'GNR', 'GNRXTL', 'ADBLUE'];
  const DIVERS = { couleur: '#1F704F', fond: '#D5E7DC' };

  const cuve = (id, section, produit, capacite, cuve, alx) => ({ id, section, type: 'cuve', produit, capacite, ...(cuve ? { cuve } : {}), ...(alx ? { alx } : {}) });
  const divers = (id, section, libelle, o = {}) => ({ id, section, type: 'divers', libelle, ...o });
  const camions = (prefixe, n) => Array.from({ length: n }, (_, i) => ({ id: `${prefixe}-CAM${i + 1}`, section: 'Camions', type: 'camion' }));
  const C_DIV = 'Consommation interne et divers';

  const FICHES = [
    { code: 1, nom: 'Labastide-Saint-Sernin', court: 'Labastide', lignes: [
      cuve('1-GO1', 'Gazole', 'GO', 70, 'Cuve 1', '106'),
      cuve('1-HVO2', 'Gazole', 'HVO', 35, 'Cuve 2', '107'),
      cuve('1-GO3', 'Gazole', 'GO', 35, 'Cuve 3', '108'),
      cuve('1-GO4', 'Gazole', 'GO', 70, 'Cuve 4', '109'),
      cuve('1-XTL', 'GNR', 'GNRXTL', 120, null, '102'),
      cuve('1-GNR4', 'GNR', 'GNR', 120, 'Cuve 4', '104'),
      cuve('1-GNR5', 'GNR', 'GNR', 120, 'Cuve 5', '105'),
      cuve('1-F4S1', 'Fioul', 'FOD4S', 60, 'Cuve 1', '101'),
      cuve('1-FOD3', 'Fioul', 'FOD', 60, 'Cuve 3', '103'),
      ...camions('1', 3),
      divers('1-CONSO', C_DIV, 'Cuve consommation', { capacite: 15 }),
      divers('1-CI', C_DIV, 'Conso interne Labastide', { prix: true }),
      divers('1-ADD', C_DIV, 'Additif')
    ] },
    { code: 2, nom: 'Saint-Sulpice', court: 'Saint-Sulpice', lignes: [
      cuve('2-FOD', 'Fioul', 'FOD', 40, null, '8101'),
      cuve('2-F4S', 'Fioul', 'FOD4S', 40),
      cuve('2-GO', 'Gazole', 'GO', 40, null, '8103'),
      cuve('2-GOA', 'Gazole', 'GO', 50, 'Cuve aérienne'),
      { id: '2-GNR', section: 'GNR', type: 'jumelles', produit: 'GNR', capacites: [60, 60], alx: '8102' },
      ...camions('2', 3),
      divers('2-CONSO', C_DIV, 'Cuve conso', { capacite: 20 }),
      divers('2-CIH', C_DIV, 'Conso interne Hympyr', { prix: true }),
      divers('2-CIA', C_DIV, 'Conso interne Assainissement', { prix: true }),
      divers('2-ADD', C_DIV, 'Additif')
    ] },
    { code: 3, nom: 'Villemur-sur-Tarn', court: 'Villemur', lignes: [
      cuve('3-FOD', 'Fioul', 'FOD', 60),
      cuve('3-F4S', 'Fioul', 'FOD4S', 60),
      cuve('3-GNR40', 'GNR', 'GNR', 40),
      cuve('3-GNR20', 'GNR', 'GNR', 20),
      divers('3-CONSO', C_DIV, 'Cuve conso', { capacite: 1 }),
      divers('3-CI', C_DIV, 'Conso interne'),
      divers('3-ADD', C_DIV, 'Additif')
    ] },
    { code: 4, nom: 'Montréjeau', court: 'Montréjeau', lignes: [
      cuve('4-GOE', 'Gazole', 'GOEFF', 15, null, '6512'),
      cuve('4-GNR', 'GNR', 'GNR', 40, null, '6511'),
      cuve('4-FOD', 'Fioul', 'FOD', 25, null, '6513'),
      divers('4-ADD', 'Divers', 'Additif')
    ] },
    { code: 5, nom: 'Lannemezan', court: 'Lannemezan', lignes: [
      cuve('5-FOD', 'Fioul', 'FOD', 80, null, '6502'),
      cuve('5-GNR', 'GNR', 'GNR', 40, null, '6501'),
      cuve('5-GOE', 'Gazole', 'GOEFF', 40, null, '6503'),
      divers('5-ADD', 'Divers', 'Additif')
    ] },
    { code: 7, nom: 'Saint-Paul-Cap-de-Joux', court: 'Saint-Paul', jauge: true, lignes: [
      { ...cuve('7-GO', 'Gazole', 'GO', 40, null, '20'), note: 'Relevé manuel' },
      cuve('7-FOD', 'Fioul', 'FOD', 60, null, '21'),
      cuve('7-GNR', 'GNR', 'GNR', 60, null, '22'),
      ...camions('7', 3),
      divers('7-CI', C_DIV, 'Conso interne gazole'),
      divers('7-ADD', C_DIV, 'Additif')
    ] }
  ];

  /* ---------- formats ---------- */
  const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const sp = s => s.replace(/[  ]/g, ' ');   // espaces fines : absentes de certaines polices PDF
  const litres = n => n === null || n === undefined || n === '' ? '' : sp(nf2.format(+n));
  const litresArrondis = n => sp(nf0.format(Math.round(+n || 0)));
  const m3 = n => sp(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format((+n || 0) / 1000));
  const euros = n => n === null || n === undefined || n === '' ? '' : sp(new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(+n));
  /* Prix moyen : saisi en €/m³ sur la fiche (consigne de Quentin, 07/12/2026), toujours restitué en €/L avec
     3 décimales (1 765,00 €/m³ = 1,765 €/L). La valorisation utilise ce prix au litre, pour que litres × prix affiché = valeur. */
  const prixLitre = p => p === null || p === undefined || p === '' || !isFinite(+p) ? null : Math.round(+p) / 1000;
  const eurosL = n => n === null || n === undefined || n === '' ? '' : sp(new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(+n));
  const dateFr = iso => { if (!iso) return ''; const [a, m, j] = String(iso).slice(0, 10).split('-'); return `${j}/${m}/${a}`; };

  /* Lecture d'un nombre saisi : « 12 018 », « 12018 », « 2166,90 », « 2 166.9 ». Vide -> null. Invalide -> NaN. */
  function lireNombre(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const s = String(v).replace(/[\s  ]/g, '').replace(',', '.');
    if (s === '') return null;
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return +s;
  }

  const fiche = code => FICHES.find(f => f.code === +code) || null;
  /* Capacité d'une ligne en litres (null si inconnue) */
  function capaciteLitres(l) {
    if (l.type === 'jumelles') return l.capacites.reduce((a, c) => a + c, 0) * 1000;
    return l.capacite === null || l.capacite === undefined ? null : l.capacite * 1000;
  }
  /* Sections dans l'ordre d'apparition */
  function sections(lignes) {
    const out = [];
    lignes.forEach(l => { let s = out.find(x => x.titre === l.section); if (!s) out.push(s = { titre: l.section, lignes: [] }); s.lignes.push(l); });
    return out;
  }
  const aPrix = lignes => lignes.some(l => l.prix);

  /* Contrôle d'une saisie, ligne par ligne. Même règle que rs_normaliser() en base.
     Renvoie { valeurs, erreurs: [{id, champ, message}], vide } ; valeurs ne garde que les champs renseignés. */
  function normaliser(lignes, saisie, { jauge = false } = {}) {
    const valeurs = {}, erreurs = [];
    const err = (id, champ, message) => erreurs.push({ id, champ, message });
    const num = (l, champ, v, { max = null, libelle, dec = 2 }) => {
      const n = lireNombre(v);
      if (n === null) return null;
      if (Number.isNaN(n)) { err(l.id, champ, `${libelle} : nombre attendu`); return null; }
      if (n < 0) { err(l.id, champ, `${libelle} : valeur négative`); return null; }
      if (Math.round(n * 10 ** dec) / 10 ** dec !== n) { err(l.id, champ, `${libelle} : ${dec} décimales au maximum`); return null; }
      if (max !== null && n > max) { err(l.id, champ, `${libelle} : ${litres(n)} L dépasse la capacité (${litres(max)} L)`); return null; }
      return n;
    };
    const texte = (v, max) => { const s = String(v ?? '').trim().replace(/\s+/g, ' '); return s ? s.slice(0, max) : null; };
    lignes.forEach(l => {
      const s = saisie[l.id] || {}, v = {};
      const lib = libelleLigne(l);
      if (l.type === 'camion') {
        const immat = texte(s.immat, 20); if (immat) v.immat = immat.toUpperCase();
        PRODUITS_CAMION.forEach(p => { const n = num(l, p, s[p], { libelle: `Camion ${immat || ''} ${PRODUITS[p].court}`.replace(/\s+/g, ' ') }); if (n !== null) v[p] = n; });
        // Camion rattaché au dépôt P (achat-revente, 11/12/2026) : compté dans P, pas dans le dépôt
        if (Object.keys(v).length && (s.p === true || s.p === '1' || s.p === 'on' || s.p === 'true')) v.p = true;
      } else {
        const n = num(l, 'litres', s.litres, { max: capaciteLitres(l), libelle: lib }); if (n !== null) v.litres = n;
        if (l.prix) { const p = num(l, 'prix', s.prix, { libelle: `${lib} · prix moyen`, dec: 4 }); if (p !== null) v.prix = p; }
        if (jauge && l.type !== 'divers') { const j = texte(s.jauge, 20); if (j) v.jauge = j; }
      }
      const o = texte(s.obs, 140); if (o) v.obs = o;
      if (Object.keys(v).length) valeurs[l.id] = v;
    });
    return { valeurs, erreurs, vide: !Object.keys(valeurs).length };
  }

  function libelleLigne(l) {
    if (l.type === 'camion') return 'Camion';
    if (l.type === 'divers') return l.libelle;
    const p = PRODUITS[l.produit];
    return l.cuve ? `${p.nom} · ${l.cuve}` : p.nom;
  }

  /* Totaux en litres par produit (cuves + cuves reliées + camions). Les lignes « divers » sont à part.
     Un camion « achat-revente (P) » n'entre pas dans les totaux du dépôt (même règle que rs_totaux, SQL 54a). */
  function totaux(lignes, valeurs) {
    const t = {}, add = (p, n) => { if (typeof n === 'number') t[p] = (t[p] || 0) + n; };
    lignes.forEach(l => {
      const v = valeurs[l.id]; if (!v) return;
      if (l.type === 'camion') { if (!v.p) PRODUITS_CAMION.forEach(p => add(p, v[p])); }
      else if (l.type !== 'divers') add(l.produit, v.litres);
    });
    return t;
  }
  /* Litres des camions rattachés au dépôt P (achat-revente), par produit */
  function totauxP(lignes, valeurs) {
    const t = {};
    (lignes || []).forEach(l => { const v = (valeurs || {})[l.id]; if (l.type !== 'camion' || !v || !v.p) return;
      PRODUITS_CAMION.forEach(p => { if (typeof v[p] === 'number') t[p] = (t[p] || 0) + v[p]; }); });
    return t;
  }
  /* Stock en cuve uniquement (hors camions), par produit, avec la capacité correspondante */
  function remplissage(lignes, valeurs) {
    return lignes.filter(l => l.type === 'cuve' || l.type === 'jumelles').map(l => {
      const v = valeurs[l.id], cap = capaciteLitres(l);
      const n = v && typeof v.litres === 'number' ? v.litres : null;
      return { ligne: l, litres: n, capacite: cap, taux: n !== null && cap ? n / cap : null };
    });
  }

  /* Décision de clôture « où livrer le prochain camion » (05/12/2026).
     Pour chaque cuve des dépôts actifs, au dernier relevé du dépôt :
       creux = capacité − stock ; camions = nombre de camions complets que la cuve peut recevoir ;
       seuil = seuil propre de la ligne (m³) ou, à défaut, seuilPct % de la capacité.
     Statut : 'seuil' (stock au seuil ou dessous : à livrer en priorité), 'camion' (peut recevoir au moins
     un camion complet), 'plein' (moins d'un camion de place), 'inconnu' (pas de mesure ou capacité inconnue).
     releveDe(code) renvoie le dernier relevé du dépôt (ou null). */
  const RANG_STATUT = { seuil: 0, camion: 1, plein: 2, inconnu: 3 };
  function reappro(fiches, releveDe, { volume = 30, seuilPct = 20 } = {}) {
    const volL = volume * 1000, rows = [];
    fiches.forEach(f => {
      const r = releveDe(f.code);
      f.lignes.filter(l => l.type === 'cuve' || l.type === 'jumelles').forEach(l => {
        const cap = capaciteLitres(l), v = r && r.valeurs && r.valeurs[l.id];
        const litres = v && typeof v.litres === 'number' ? v.litres : null;
        const seuilPropre = typeof l.seuil === 'number' && l.seuil > 0;
        const seuil = seuilPropre ? l.seuil * 1000 : cap ? cap * seuilPct / 100 : null;
        const row = { fiche: f, ligne: l, releve: r || null, litres, capacite: cap, seuil, seuilPropre,
                      creux: null, camions: 0, taux: null, statut: 'inconnu' };
        if (litres !== null && cap) {
          row.creux = Math.max(0, cap - litres);
          row.camions = volL > 0 ? Math.floor(row.creux / volL + 1e-9) : 0;
          row.taux = litres / cap;
          row.statut = seuil !== null && litres <= seuil ? 'seuil' : row.camions >= 1 ? 'camion' : 'plein';
        }
        rows.push(row);
      });
    });
    return rows.sort((a, b) => RANG_STATUT[a.statut] - RANG_STATUT[b.statut]
      || (a.statut === 'seuil' ? a.taux - b.taux : 0)
      || (b.creux || 0) - (a.creux || 0));
  }
  /* Synthèse par produit : nombre de cuves sous le seuil, creux total, camions complets possibles */
  function syntheseReappro(rows) {
    const out = {};
    rows.forEach(x => {
      const p = x.ligne.produit, o = out[p] = out[p] || { produit: p, sousSeuil: 0, creux: 0, camions: 0, cuves: 0 };
      o.cuves++; if (x.statut === 'seuil') o.sousSeuil++;
      o.creux += x.creux || 0; o.camions += x.camions;
    });
    return ORDRE_PRODUITS.filter(p => out[p]).map(p => out[p]);
  }

  /* ---------- Immatriculations des camions (liste déroulante de la partie Camions, table rs_camions) ---------- */
  /* Même mise en forme que la base (rs_immat) : majuscules, tirets typographiques ramenés à « - », espaces réduits. */
  const formeImmat = t => String(t ?? '').replace(/[\u2010-\u2014_]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  const IMMAT_RE = /^[A-Z0-9]([A-Z0-9 -]{0,18}[A-Z0-9])?$/;
  const immatValide = t => IMMAT_RE.test(formeImmat(t));
  /* Clé de recherche : sans tiret ni espace, pour que « ej6 » trouve « EJ-664-PX ». */
  const cleImmat = t => formeImmat(t).replace(/[\s-]/g, '');
  /* Immatriculations qui commencent par la saisie ; à défaut, celles qui la contiennent. Ordre alphabétique conservé. */
  function filtrerImmat(liste, saisie) {
    const q = cleImmat(saisie), l = (liste || []).slice();
    if (!q) return { items: l, mode: 'tout' };
    const debut = l.filter(v => cleImmat(v).startsWith(q));
    if (debut.length) return { items: debut, mode: 'debut' };
    return { items: l.filter(v => cleImmat(v).includes(q)), mode: 'contient' };
  }
  /* Longueur (en caractères de l'immatriculation affichée) de la partie qui correspond à la saisie, pour la surligner. */
  function surligneImmat(immat, saisie) {
    const q = cleImmat(saisie); if (!q) return null;
    const k = cleImmat(immat), d = k.indexOf(q); if (d < 0) return null;
    let i = 0, n = 0, debut = -1, fin = -1;
    for (const ch of immat) { if (/[\s-]/.test(ch)) { i++; continue; } if (n === d) debut = i; n++; i++; if (n === d + q.length) { fin = i; break; } }
    return debut < 0 || fin < 0 ? null : [debut, fin];
  }

  /* ---------- Clôture mensuelle (tableaux de bord comptables, onglet Données) ---------- */
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  /* Mois de clôture d'un relevé, en n° de mois absolu (année × 12 + mois - 1).
     Relevé du 30 : un relevé fait jusqu'au 5 compte pour la clôture du mois précédent. */
  function moisCloture(iso) { const [a, m, j] = String(iso).slice(0, 10).split('-').map(Number); const k = a * 12 + (m - 1); return j <= 5 ? k - 1 : k; }
  const libelleMois = k => `${MOIS[((k % 12) + 12) % 12]} ${Math.floor(k / 12)}`;
  /* Stock de clôture du mois k : pour chaque dépôt, le dernier relevé qui compte pour ce mois ; totaux par produit (litres,
     cuves et camions). Les dépôts sans relevé pour le mois sont signalés : la clôture est alors incomplète. */
  function cloture(fiches, releves, k) {
    const lignes = fiches.map(f => {
      const r = releves.filter(x => x.depot_code === f.code && moisCloture(x.date_stock) === k).sort((a, b) => a.date_stock < b.date_stock ? 1 : -1)[0] || null;
      const tot = {}; if (r) Object.entries(r.totaux || {}).forEach(([p, n]) => { if (+n) tot[p] = +n; });
      return { fiche: f, releve: r, totaux: tot, total: Object.values(tot).reduce((a, b) => a + b, 0), totauxP: r ? totauxP(r.lignes, r.valeurs) : {} };
    });
    const totaux = {}; lignes.forEach(l => Object.entries(l.totaux).forEach(([p, n]) => totaux[p] = (totaux[p] || 0) + n));
    return { mois: k, lignes, totaux, total: Object.values(totaux).reduce((a, b) => a + b, 0),
      manquants: lignes.filter(l => !l.releve).map(l => l.fiche), complet: lignes.every(l => l.releve) };
  }
  /* Mois de clôture qui ont au moins un relevé, du plus récent au plus ancien. */
  const moisDisponibles = releves => [...new Set(releves.map(r => moisCloture(r.date_stock)))].sort((a, b) => b - a);
  /* Consommation interne et lignes « divers » : prix en €/L (saisi en €/m³), valeur = litres × prix au litre quand les deux sont notés. */
  function consoValorisee(releves, filtre) {
    const rows = [];
    releves.filter(filtre || (() => true)).forEach(r => (r.lignes || []).forEach(l => {
      const v = (r.valeurs || {})[l.id];
      if (l.type !== 'divers' || !v || (typeof v.litres !== 'number' && typeof v.prix !== 'number')) return;
      const prix = typeof v.prix === 'number' ? prixLitre(v.prix) : null;
      rows.push({ releve: r, ligne: l, litres: typeof v.litres === 'number' ? v.litres : null, prixM3: typeof v.prix === 'number' ? v.prix : null, prix,
        valeur: typeof v.litres === 'number' && prix !== null ? Math.round(v.litres * prix * 100) / 100 : null });
    }));
    return rows;
  }
  /* CSV pour Excel (France) : séparateur « ; », virgule décimale, BOM UTF-8, champs entre guillemets si besoin. */
  function csv(lignes) {
    const cell = v => { if (v === null || v === undefined) return ''; if (typeof v === 'number') return String(v).replace('.', ','); const t = String(v); return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    return '﻿' + lignes.map(l => l.map(cell).join(';')).join('\r\n') + '\r\n';
  }

  const API = { moisCloture, libelleMois, cloture, moisDisponibles, consoValorisee, csv, formeImmat, immatValide, cleImmat, filtrerImmat, surligneImmat, reappro, syntheseReappro, PRODUITS, ORDRE_PRODUITS, PRODUITS_CAMION, DIVERS, FICHES, fiche, capaciteLitres, sections, aPrix, normaliser, libelleLigne, totaux, remplissage, totauxP, lireNombre, litres, litresArrondis, m3, euros, prixLitre, eurosL, dateFr };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else racine.RS_CONFIG = API;
})(typeof window !== 'undefined' ? window : globalThis);
