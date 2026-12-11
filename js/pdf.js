/* =====================================================================
   Relevés de stock · fiche PDF (A4 portrait, texte vectoriel, Poppins)
   Mise en page validée le 01/12/2026 (fiches papier des dépôts, gabarit de la grille tarifaire) :
   logo, mention confidentielle, encadré du dépôt et « Stock au », une ligne par cuve, sections en bandeaux,
   couleurs produits, blocs espacés de 2 mm (jamais collés), une seule page par dépôt.
   - Fiche vierge : à imprimer et remplir à la main.
   - Fiche remplie : reconstruite à l'identique depuis l'archive (fiche du jour + valeurs).
   La hauteur des lignes s'adapte au nombre de lignes du dépôt (15 mm au plus) pour tenir sur une page ;
   chaque texte est réduit si besoin pour tenir dans sa case (aucun débord).
   ===================================================================== */
(function () {
  'use strict';
  const C = window.RS_CONFIG;
  const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  const FONTS = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/poppins/';
  const TITRE = 'Relevé de stock - Hympyr Energies';
  const K = { deep: '#073D27', action: '#1F704F', accent: '#28CB88', sauge: '#D5E7DC', graphite: '#1D2226', gris: '#5B636A',
    clair: '#8A9096', filet: '#DEDCD5', craie: '#F5F4F0', blanc: '#FFFFFF', hachure: '#E4E1D9' };
  const W = 210, H = 297, M = 12, GAP = 2;

  const cache = {};
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const charger = src => new Promise((ok, ko) => { if (window.jspdf) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('jsPDF')); document.head.appendChild(s); });
  async function police(fichier) {
    if (cache[fichier] !== undefined) return cache[fichier];
    try { const r = await fetch(FONTS + fichier); if (!r.ok) throw 0; cache[fichier] = b64(await r.arrayBuffer()); } catch (e) { cache[fichier] = null; }
    return cache[fichier];
  }
  /* Logo SVG -> PNG haute définition (jsPDF n'intègre pas le SVG) */
  function logo(url) {
    if (cache[url] !== undefined) return Promise.resolve(cache[url]);
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        try {
          const r = 2647 / 415, w = 1600, h = Math.round(w / r);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(im, 0, 0, w, h);
          cache[url] = { data: c.toDataURL('image/png'), r };
        } catch (e) { cache[url] = null; }
        res(cache[url]);
      };
      im.onerror = () => { cache[url] = null; res(null); };
      im.src = url;
    });
  }
  const rgb = h => h.replace('#', '').match(/../g).map(x => parseInt(x, 16));
  const teinte = (h, p) => '#' + rgb(h).map(v => Math.round(255 - (255 - v) * p).toString(16).padStart(2, '0')).join('');
  const estClair = h => { const [r, g, b] = rgb(h).map(v => v / 255); return .2126 * r + .7152 * g + .0722 * b > .42; };
  const txt = s => String(s ?? '').replace(/[  ]/g, ' ');

  /* ---------- géométrie de la page (même calcul pour fiche vierge et remplie) ---------- */
  function colonnes(f) {
    const larg = W - 2 * M;
    const fixes = f.jauge ? [58, 24, 26, 40] : C.aPrix(f.lignes) ? [60, 24, 40, 30] : [62, 26, 50];
    const reste = larg - fixes.reduce((a, b) => a + b, 0) - fixes.length * GAP;
    const w = [...fixes, reste];
    const cles = f.jauge ? ['prod', 'cap', 'jauge', 'lit', 'obs'] : C.aPrix(f.lignes) ? ['prod', 'cap', 'lit', 'prix', 'obs'] : ['prod', 'cap', 'lit', 'obs'];
    let x = M; const out = {};
    cles.forEach((k, i) => { out[k] = { x, w: w[i] }; x += w[i] + GAP; });
    return out;
  }
  const hauteurLigne = l => l.type === 'jumelles' ? l.capacites.length : 1;

  async function construire(pages) {
    await charger(JSPDF);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const remplies = pages.some(p => p.releve);
    doc.setProperties({ title: TITRE, subject: remplies ? 'Relevé de stock · document interne et confidentiel' : 'Fiche de relevé de stock vierge · document interne et confidentiel', author: 'Hympyr Energies', creator: 'Relevés de stock Hympyr' });

    let F = 'helvetica';
    const [r, md, sb, b] = await Promise.all(['Poppins-Regular.ttf', 'Poppins-Medium.ttf', 'Poppins-SemiBold.ttf', 'Poppins-Bold.ttf'].map(police));
    if (r && md && sb && b) {
      doc.addFileToVFS('P-r.ttf', r); doc.addFont('P-r.ttf', 'Poppins', 'normal');
      doc.addFileToVFS('P-m.ttf', md); doc.addFont('P-m.ttf', 'Poppins', 'medium');
      doc.addFileToVFS('P-sb.ttf', sb); doc.addFont('P-sb.ttf', 'Poppins', 'semibold');
      doc.addFileToVFS('P-b.ttf', b); doc.addFont('P-b.ttf', 'Poppins', 'bold');
      F = 'Poppins';
    }
    const lg = await logo(new URL('assets/hympyr-energies-fonce.svg', location.href).href);
    const outils = { doc, F, lg };
    pages.forEach((p, i) => { if (i) doc.addPage(); page(outils, p.fiche, p.releve || null); });
    return doc;
  }

  function page({ doc, F, lg }, f, rel) {
    const font = (style, size, color) => { const s = F === 'helvetica' ? (style === 'semibold' || style === 'bold' ? 'bold' : 'normal') : style; doc.setFont(F, s); doc.setFontSize(size); doc.setTextColor(...rgb(color || K.graphite)); };
    const fill = c => doc.setFillColor(...rgb(c));
    const stroke = (c, w = .25) => { doc.setDrawColor(...rgb(c)); doc.setLineWidth(w); };
    const box = (x, y, w, h, rr, c, line) => { fill(c); if (line) { stroke(line[0], line[1]); doc.roundedRect(x, y, w, h, rr, rr, 'FD'); } else doc.roundedRect(x, y, w, h, rr, rr, 'F'); };
    const tw = (t, cs = 0) => doc.getTextWidth(t) + cs * Math.max(0, t.length - 1);
    /* Réduit la taille jusqu'à ce que le texte tienne sur une ligne de largeur w */
    const tient = (t, w, taille, min, style, cs = 0) => { let s = taille; font(style, s); while (tw(t, cs) > w && s > min) { s -= .2; font(style, s); } return s; };
    /* Texte sur n lignes au plus dans une largeur w (réduction puis coupe en dernier recours) */
    const bloc = (t, w, taille, min, n, style) => { let s = taille, l; do { font(style, s); l = doc.splitTextToSize(txt(t), w); s -= .2; } while (l.length > n && s > min); if (l.length > n) { l = l.slice(0, n); l[n - 1] = l[n - 1].replace(/.?$/, '…'); } return { l, s: s + .2 }; };
    /* Hachures d'une case sans objet (diagonales clippées au rectangle, calcul exact) */
    function hachures(x, y, w, h) {
      box(x, y, w, h, 2.6, '#F1EFEA');
      stroke(K.hachure, .5);
      const pas = 2.2;
      for (let k = -h; k < w; k += pas) {
        // droite x = x0 + k + t, y = y0 + h - t (t de 0 à h), limitée au rectangle
        let t0 = Math.max(0, -k), t1 = Math.min(h, w - k);
        if (t1 - t0 < .3) continue;
        t0 += .6; t1 -= .6; if (t1 <= t0) continue;
        doc.line(x + k + t0, y + h - t0, x + k + t1, y + h - t1);
      }
    }
    const lignes = f.lignes, secs = C.sections(lignes), cols = colonnes(f);
    const nbLignes = lignes.reduce((n, l) => n + hauteurLigne(l), 0), dense = nbLignes >= 12;
    const val = id => (rel && rel.valeurs && rel.valeurs[id]) || {};

    // fond Craie et halo vert, comme la grille tarifaire
    fill(K.craie); doc.rect(0, 0, W, H, 'F');
    fill(teinte(K.accent, .10)); doc.circle(-6, -10, 60, 'F');
    fill(teinte(K.accent, .16)); doc.circle(-14, -18, 44, 'F');

    /* ---------- 1. en-tête : à gauche logo, mention, titre ; à droite dépôt et date ---------- */
    const lh = 10.4, lw = lg ? lh * lg.r : 66;
    if (lg) doc.addImage(lg.data, 'PNG', M, M, lw, lh);
    else { font('bold', 16, K.deep); doc.text('HYMPYR ENERGIES', M, M + 8); }
    let y = M + lh + 3;
    const conf = 'DOCUMENT INTERNE · CONFIDENTIEL', chH = dense ? 5 : 5.6;
    font('semibold', 5.6, K.blanc);
    const cw = tw(conf, .28) + 10;
    box(M, y, cw, chH, chH / 2, K.deep);
    fill(K.accent); doc.circle(M + 3.6, y + chH / 2, .9, 'F');
    doc.text(conf, M + 5.8, y + chH / 2 + .95, { charSpace: .28 });
    y += chH;

    const xD = W - M - 60, wGauche = xD - 4 - M;
    y += dense ? 3.5 : 5;
    const sT = tient(TITRE, wGauche, dense ? 15.5 : 17, 12, 'bold');
    y += sT * .3528 * .82; font('bold', sT, K.deep); doc.text(TITRE, M, y);
    const sous = `STOCK RESTANT PAR CUVE · DÉPÔT DE ${f.nom.toUpperCase()}`;
    y += 1.6; const sS = tient(sous, wGauche, 7.6, 5.6, 'semibold', .2);
    y += sS * .3528 * .9; font('semibold', sS, K.action); doc.text(sous, M, y, { charSpace: .2 });
    // phrase de rappel, en pastille Sauge
    y += 2.4;
    const ph1 = 'À cette date, il reste … litres de produit dans ma cuve de … m³.', ph2 = ' Une ligne par cuve, en litres.';
    let sP = 7; font('normal', sP); while (tw(ph1) + tw(ph2) + 7 > wGauche && sP > 5.6) { sP -= .2; font('normal', sP); }
    const phH = sP * .3528 + (dense ? 2 : 3.2);
    box(M, y, tw(ph1) + tw(ph2) + 7, phH, 2.6, K.sauge);
    font('normal', sP, K.deep); doc.text(ph1, M + 3.5, y + phH / 2 + sP * .3528 * .36);
    font('normal', sP, K.gris); doc.text(ph2, M + 3.5 + tw(ph1), y + phH / 2 + sP * .3528 * .36);
    const basGauche = y + phH;

    // encadré du dépôt
    let yd = M;
    const nomS = tient(f.nom, 60 - 8, f.nom.length > 16 ? 9.4 : 12, 7, 'bold');
    const aH = 3 + 2.2 + 1 + nomS * .3528 + 2.8, bH = 5.4;
    box(xD, yd, 60, aH + bH, 4, K.deep);
    fill(K.action); doc.roundedRect(xD, yd + aH, 60, bH, 4, 4, 'F'); doc.rect(xD, yd + aH, 60, 2, 'F');
    font('semibold', 5.6, K.accent); doc.text(`DÉPÔT N° ${f.code}`, xD + 30, yd + 5, { align: 'center', charSpace: .4 });
    font('bold', nomS, K.blanc); doc.text(f.nom, xD + 30, yd + 6.2 + nomS * .3528, { align: 'center' });
    font('normal', 6, K.blanc); doc.text('Hympyr Energies', xD + 30, yd + aH + bH / 2 + 1, { align: 'center' });
    yd += aH + bH + 3;
    // « Stock au » : traits à remplir, ou date du relevé
    const sH = 11;
    box(xD, yd, 60, sH, 3.5, K.blanc, [K.filet, .25]);
    font('semibold', 6, K.action); doc.text('STOCK AU', xD + 3.5, yd + sH / 2 + 1, { charSpace: .4 });
    if (rel) {
      const [a, m, j] = rel.date_stock.split('-');
      font('bold', 12.5, K.deep); doc.text(`${j} / ${m} / ${a}`, xD + 60 - 3.5, yd + sH / 2 + 1.6, { align: 'right' });
    } else {
      stroke(K.deep, .35); font('semibold', 13, K.deep);
      let xx = xD + 60 - 3.5 - 12; doc.line(xx, yd + 8, xx + 12, yd + 8); xx -= 3.2; doc.text('/', xx + .6, yd + 7.6);
      xx -= 7.4; doc.line(xx, yd + 8, xx + 7, yd + 8); xx -= 3.2; doc.text('/', xx + .6, yd + 7.6);
      xx -= 7.4; doc.line(xx, yd + 8, xx + 7, yd + 8);
    }
    const basDroite = yd + sH;

    /* ---------- 2. tableau ---------- */
    let yt = Math.max(basGauche, basDroite) + (dense ? 3 : 5);
    font('semibold', 5.8, K.gris);
    const th = [['prod', 'PRODUIT · CUVE', 'l'], ['cap', 'CAPACITÉ', 'c'], ['jauge', 'RELEVÉ JAUGE', 'c'], ['lit', 'STOCK RESTANT', 'c'], ['prix', 'PRIX MOYEN', 'c'], ['obs', 'OBSERVATIONS', 'c']];
    th.forEach(([k, t, al]) => { const c = cols[k]; if (!c) return; doc.text(t, al === 'c' ? c.x + c.w / 2 : c.x, yt + 2, { align: al === 'c' ? 'center' : 'left', charSpace: .3 }); });
    yt += 2 + 1.4 + .6;

    // bas du tableau : zone de signature et pied de page
    const piedY = H - M, filetY = piedY - 4.2, signH = dense ? 9.5 : 13, signY = filetY - (dense ? 3 : 4) - signH;
    const secH = dense ? 5.2 : 6.6, secMb = dense ? 1.8 : 2, secMt = dense ? 1.6 : 2.2, rowG = dense ? 1.8 : 2;
    const fixe = secs.length * (secMt + secH + secMb) + (nbLignes - 0) * rowG;
    const rh = Math.min(15, (signY - 2 - yt - fixe) / nbLignes);

    const sNom = dense ? 8.2 : 8.6, sSous = dense ? 6.2 : 6.6, sCap = dense ? 11.5 : 13;
    secs.forEach(s => {
      yt += secMt;
      box(M, yt, W - 2 * M, secH, 2.6, K.deep);
      font('bold', 7.6, K.blanc); doc.text(s.titre.toUpperCase(), M + 4, yt + secH / 2 + 1, { charSpace: .45 });
      yt += secH + secMb;
      s.lignes.forEach(l => { const n = hauteurLigne(l), h = n * rh + (n - 1) * rowG; ligne(l, yt, h); yt += h + rowG; });
    });

    function carteProduit(x, y, w, h, coul, nom, sous) {
      const fg = estClair(coul) ? K.graphite : K.blanc;
      box(x, y, w, h, 2.6, coul);
      const s1 = tient(nom, w - 8, sNom, 6, 'bold'), s2 = sous ? tient(sous, w - 8, sSous, 5, 'medium') : 0;
      const hTxt = s1 * .3528 + (sous ? s2 * .3528 + .5 : 0), y0 = y + (h - hTxt) / 2 + s1 * .3528 * .78;
      font('bold', s1, fg); doc.text(nom, x + 4, y0);
      if (sous) { font('medium', s2, fg); doc.text(sous, x + 4, y0 + .5 + s2 * .3528); }
    }
    function carteDivers(x, y, w, h, nom) {
      box(x, y, w, h, 2.6, K.action); box(x + 1.3, y, w - 1.3, h, 2.2, K.sauge); fill(K.sauge); doc.rect(x + 1.3, y, 3, h, 'F');
      const s1 = tient(nom, w - 9, sNom, 6, 'bold');
      font('bold', s1, K.deep); doc.text(nom, x + 5.3, y + h / 2 + s1 * .3528 * .36);
    }
    function caseCapacite(x, y, w, h, coul, fond, cap) {
      box(x, y, w, h, 2.6, fond);
      fill(coul); doc.roundedRect(x + 1.3, y + Math.min(2, h * .18), 1.1, h - 2 * Math.min(2, h * .18), .55, .55, 'F');
      const cx = x + w / 2 + .8;
      if (cap === undefined) { font('normal', 11, K.clair); doc.text('—', cx, y + h / 2 + 1.4, { align: 'center' }); return; }
      const lib = cap === null ? 'à compléter' : 'capacité';
      const bloc1 = cap === null ? null : String(cap);
      font('bold', sCap); const wN = bloc1 ? tw(bloc1) : 9; font('semibold', 7.4); const wU = tw('m³');
      const total = wN + 1 + wU, hV = sCap * .3528 * .74, hL = 5.6 * .3528, yV = y + (h - hV - hL - .6) / 2 + hV;
      const x0 = cx - total / 2;
      if (bloc1) { font('bold', sCap, K.deep); doc.text(bloc1, x0, yV); }
      else { stroke(K.gris, .3); doc.line(x0, yV, x0 + 9, yV); }
      font('semibold', 7.4, K.deep); doc.text('m³', x0 + wN + 1, yV);
      font('normal', 5.6, K.gris); doc.text(lib, cx, yV + .6 + hL, { align: 'center', charSpace: .2 });
    }
    function caseSaisie(x, y, w, h, { unite, valeur, note } = {}) {
      box(x, y, w, h, 2.6, K.blanc, [K.filet, .25]);
      if (note) { font('medium', 5.6, K.clair); doc.text(note, x + 3, y + 1.6 + 5.6 * .3528); }
      const uW = unite ? (font('semibold', 6.6), tw(unite)) : 0;
      if (unite) { font('semibold', 6.6, K.clair); doc.text(unite, x + w - 3, y + h - 1.6, { align: 'right' }); }
      if (valeur !== undefined && valeur !== null && valeur !== '') {
        const s = tient(valeur, w - 6 - uW - 2, 11, 6, 'bold');
        font('bold', s, K.deep); doc.text(valeur, x + 3, y + h / 2 + s * .3528 * .36 + (note ? .9 : 0));
      }
    }
    function caseObs(x, y, w, h, t) {
      box(x, y, w, h, 2.6, K.blanc, [K.filet, .25]);
      if (!t) return;
      const nMax = Math.max(1, Math.floor((h - 2) / 2.6));
      const b = bloc(t, w - 5, 6.6, 4.6, Math.min(3, nMax), 'normal');
      font('normal', b.s, K.graphite);
      const lH = b.s * .3528 * 1.15, y0 = y + (h - b.l.length * lH) / 2 + b.s * .3528 * .8;
      b.l.forEach((ln, i) => doc.text(ln, x + 2.5, y0 + i * lH));
    }

    function ligne(l, y, h) {
      const v = val(l.id);
      if (l.type === 'camion') {
        const c = cols.prod, xs = c.x + c.w + GAP, nP = C.PRODUITS_CAMION.length, ws = (W - M - xs - (nP - 1) * GAP) / nP;
        // immatriculation : écrite à la main (fiche vierge) ou saisie
        box(c.x, y, c.w, h, 2.6, K.action); box(c.x + 1.3, y, c.w - 1.3, h, 2.2, K.sauge); fill(K.sauge); doc.rect(c.x + 1.3, y, 3, h, 'F');
        font('semibold', 6, K.deep); doc.text('Immatriculation', c.x + 5.3, y + 1.6 + 6 * .3528, { charSpace: .2 });
        if (v.p) {   // camion « achat-revente (P) » : mention à droite du libellé, seulement si elle tient sans le toucher
          font('semibold', 6, K.deep); const finLib = c.x + 5.3 + tw('Immatriculation', .2) + 2, droite = c.x + c.w - 2;
          const t = ['ACHAT-REVENTE (P)', '(P)'].find(x => { font('bold', 5.6); return droite - tw(x) >= finLib; });
          if (t) { font('bold', 5.6, '#8A5A12'); doc.text(t, droite, y + 1.6 + 6 * .3528, { align: 'right' }); }
        }
        const yL = y + h - Math.min(2.4, h * .22);
        if (v.immat) {   // valeur sous le libellé, sans chevauchement : la taille suit la hauteur libre de la case
          const libre = h - (1.6 + 6 * .3528) - .8 - 1.3, sMax = Math.min(9.5, libre / (.3528 * .72));
          const s = tient(v.immat, c.w - 10, Math.max(5.5, sMax), 5.5, 'bold'); font('bold', s, K.deep); doc.text(v.immat, c.x + 5.3, y + h - 1.3);
        }
        else { stroke(K.action, .3); doc.line(c.x + 5.3, yL, c.x + c.w - 4, yL); }
        C.PRODUITS_CAMION.forEach((p, i) => {
          const pr = C.PRODUITS[p], x = xs + i * (ws + GAP);
          box(x, y, ws, h, 2.6, teinte(pr.couleur, .09), [K.filet, .25]);
          fill(pr.couleur); doc.roundedRect(x + 1.3, y + 1.6, 1.1, h - 3.2, .55, .55, 'F');
          // Zone de texte de la case : de x + 4 (après la barre de couleur) à x + ws - 1.5. Rien ne doit en sortir ni se superposer.
          const lw = ws - 5.5;
          const sl = tient(pr.court, lw, 6.6, 4, 'bold'); font('bold', sl, estClair(pr.couleur) ? '#6B5300' : pr.couleur);
          const yLib = y + 1.3 + sl * .3528; doc.text(pr.court, x + 4, yLib);
          if (typeof v[p] === 'number') {
            // Valeur saisie : elle remplace le mot « litres » (jamais les deux sur la même ligne) ; unité « L » collée si elle tient.
            // Taille plafonnée par la hauteur libre sous le libellé, puis réduite pour tenir dans la largeur.
            const libre = (y + h - 1.6) - yLib - .8, sMax = Math.max(4, Math.min(10.5, libre / (.3528 * .72)));
            let t = C.litres(v[p]) + ' L', s = tient(t, lw, sMax, 4, 'bold');
            if (tw(t) > lw) { t = C.litres(v[p]); s = tient(t, lw, sMax, 4, 'bold'); }
            font('bold', s, K.deep); doc.text(t, x + 4, y + h - 1.6);
          } else { font('semibold', Math.min(6.6, tient('litres', lw, 6.6, 4, 'semibold')), K.clair); doc.text('litres', x + ws - 1.5, y + h - 1.4, { align: 'right' }); }
        });
        return;
      }
      const prix = cols.prix, jauge = cols.jauge;
      if (l.type === 'jumelles') {
        const pr = C.PRODUITS[l.produit], n = l.capacites.length, hh = (h - (n - 1) * rowG) / n;
        l.capacites.forEach((cap, i) => {
          const yy = y + i * (hh + rowG);
          carteProduit(cols.prod.x, yy, cols.prod.w, hh, pr.couleur, pr.nom, 'Cuve reliée · jauge commune');
          caseCapacite(cols.cap.x, yy, cols.cap.w, hh, pr.couleur, teinte(pr.couleur, .09), cap);
        });
        if (jauge) caseSaisie(jauge.x, y, jauge.w, h, { valeur: v.jauge });
        caseSaisie(cols.lit.x, y, cols.lit.w, h, { unite: 'litres', valeur: C.litres(v.litres), note: `Total des ${n} cuves` });
        if (prix) hachures(prix.x, y, prix.w, h);
        caseObs(cols.obs.x, y, cols.obs.w, h, v.obs);
        return;
      }
      if (l.type === 'divers') {
        carteDivers(cols.prod.x, y, cols.prod.w, h, l.libelle);
        caseCapacite(cols.cap.x, y, cols.cap.w, h, K.action, K.blanc, l.capacite === undefined ? undefined : l.capacite);
      } else {
        const pr = C.PRODUITS[l.produit];
        carteProduit(cols.prod.x, y, cols.prod.w, h, pr.couleur, pr.nom, l.cuve);
        caseCapacite(cols.cap.x, y, cols.cap.w, h, pr.couleur, teinte(pr.couleur, .09), l.capacite);
      }
      if (jauge) caseSaisie(jauge.x, y, jauge.w, h, { valeur: v.jauge, note: l.note });
      caseSaisie(cols.lit.x, y, cols.lit.w, h, { unite: 'litres', valeur: C.litres(v.litres) });
      if (prix) { if (l.prix) caseSaisie(prix.x, y, prix.w, h, typeof v.prix === 'number' ? { unite: '€/L', valeur: C.eurosL(C.prixLitre(v.prix)) } : { unite: '€/m³' }); else hachures(prix.x, y, prix.w, h); }
      caseObs(cols.obs.x, y, cols.obs.w, h, v.obs);
    }

    /* ---------- 3. signature et pied de page ---------- */
    const sw = (W - 2 * M - 4) / 2;
    [['RELEVÉ EFFECTUÉ PAR', rel && rel.releve_par], ['SIGNATURE', null]].forEach(([t, v], i) => {
      const x = M + i * (sw + 4);
      box(x, signY, sw, signH, 3, K.blanc, [K.filet, .25]);
      font('semibold', 5.8, K.action); doc.text(t, x + 3.5, signY + 2 + 5.8 * .3528, { charSpace: .3 });
      if (v) { const s = tient(v, sw - 7, 10, 6, 'bold'); font('bold', s, K.deep); doc.text(v, x + 3.5, signY + signH - 2.2); }
    });
    stroke(K.filet, .3); doc.line(M, filetY, W - M, filetY);
    fill(K.deep); doc.roundedRect(M, piedY - 2.4, 2.6, 2.6, .6, .6, 'F');
    font('semibold', 6.4, K.deep); doc.text('Document interne et confidentiel', M + 4.2, piedY - .3);
    const wConf = tw('Document interne et confidentiel');
    const droite = rel ? `Hympyr Energies · dépôt n° ${f.code} · relevé n° ${rel.id}` : `Hympyr Energies · dépôt n° ${f.code}`;
    font('normal', 6.4, K.gris); const wDr = tw(droite);
    const milieu = ' · réservé aux équipes Hympyr Energies';
    if (M + 4.2 + wConf + tw(milieu) + 4 < W - M - wDr) doc.text(milieu, M + 4.2 + wConf + .4, piedY - .3);
    doc.text(droite, W - M, piedY - .3, { align: 'right' });
    return rh;
  }

  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const jjmmaaaa = iso => iso.split('-').reverse().join('');

  /* Interface publique
     GT : RS_PDF.vierge(fiches[])         -> { blob, nom }  fiches vierges, une page par dépôt
          RS_PDF.releve(fiche, releve)     -> { blob, nom }  fiche remplie (archive) */
  async function vierge(fiches) {
    const doc = await construire(fiches.map(f => ({ fiche: f })));
    const nom = fiches.length === 1 ? `fiche_releve_stock_${fiches[0].code}_${slug(fiches[0].nom)}.pdf` : 'fiches_releve_stock_tous_depots.pdf';
    return { blob: doc.output('blob'), nom };
  }
  async function releve(fiche, rel) {
    // la fiche du jour du relevé fait foi (lignes archivées), pas la fiche actuelle du dépôt
    const f = { ...fiche, lignes: rel.lignes || fiche.lignes, jauge: rel.jauge !== undefined ? rel.jauge : fiche.jauge };
    const doc = await construire([{ fiche: f, releve: rel }]);
    return { blob: doc.output('blob'), nom: `releve_stock_${f.code}_${slug(f.nom)}_${jjmmaaaa(rel.date_stock)}.pdf` };
  }
  function telecharger({ blob, nom }) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  window.RS_PDF = { vierge, releve, telecharger, TITRE };
})();
