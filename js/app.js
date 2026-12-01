/* =====================================================================
   Relevés de stock Hympyr Energies · application
   - Connexion unique : la session supabase-js du portail Hympyr (même origine) ; sans session -> portail.
   - Droits : rôle « lecteur », « saisie » ou « admin » sur l'outil releve_stock (portail_acces), lu par rs_role().
     Masquer un bouton n'est pas une protection : la base refuse toute écriture non autorisée (RLS + fonctions).
   - Les contrôles qui font foi sont ceux de la base (rs_normaliser) ; js/config.js les reproduit pour l'aperçu.
   - Un brouillon de saisie est gardé dans ce navigateur (par dépôt et par date) jusqu'à l'enregistrement.
   ===================================================================== */
'use strict';
const C = window.RS_CONFIG;
const SB_URL = 'https://cmvkijtlkzfwnzipgstc.supabase.co', SB_KEY = 'sb_publishable_Q8HVlAGCLlpF5P3Gqsa_9g_fKDDD0bZ'; // clé publique par conception
const PORTAIL_URL = 'https://hympyr-energies.github.io/portail/', OUTIL = 'releve_stock';
let sb = null;
try { if (window.supabase) sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }); } catch (e) { sb = null; }

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, EASE = 'cubic-bezier(.22,1,.36,1)';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
const clone = o => JSON.parse(JSON.stringify(o));
Object.defineProperty(Animation.prototype, 'done', { get() { const t = this.effect && this.effect.getTiming ? this.effect.getTiming() : {}; return Promise.race([this.finished.catch(() => {}), new Promise(r => setTimeout(r, (+t.duration || 300) + (+t.delay || 0) + 150))]); } });

const I = {
  form: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  chart: '<path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/>',
  archive: '<rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4.5h6V7"/>',
  truck: '<path d="M3 6.5h11v9H3zM14 9.5h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  drop: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>'
};
const ic = (n, c = 'i') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;

/* ---------- état ---------- */
const isoJour = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const aujourdhui = () => isoJour(new Date());
const S = {
  user: null, email: '', nom: '', role: null, admin: false, saisie: false,
  fiches: [], releves: [], journal: [], frequence: 'mensuel',
  tab: 'releve', depot: store.get('rs-depot', 1), date: aujourdhui(), form: {}, par: '', commentaire: '', edit: null, apres: null, envoi: false,
  d: { periode: store.get('rs-d-periode', null), depot: store.get('rs-d-depot', 'tous'), vue: store.get('rs-d-vue', 'produit') },
  archDepot: 'tous', archAnnee: 'tout', archDate: null, histFiltre: 'tout'
};
const TABS = [['releve', 'Relevé', 'form'], ['donnees', 'Données', 'chart'], ['archives', 'Archives', 'archive'], ['historique', 'Historique', 'clock']];
const TABS_MOBILE = ['donnees', 'releve', 'archives', 'historique'];
const ROLE_L = { admin: 'Administrateur', saisie: 'Saisie des relevés', lecteur: 'Lecture seule' };
const fiche = code => S.fiches.find(f => f.code === +code) || null;
const relevesDe = code => S.releves.filter(r => r.depot_code === +code);   // triés du plus récent au plus ancien
const releveDu = (code, date) => S.releves.find(r => r.depot_code === +code && r.date_stock === date) || null;
const avant = (code, date) => S.releves.find(r => r.depot_code === +code && r.date_stock < date) || null;
function trier() { S.releves.sort((a, b) => a.date_stock < b.date_stock ? 1 : a.date_stock > b.date_stock ? -1 : a.depot_code - b.depot_code); }

/* ---------- mouvement (repris de la grille tarifaire) ---------- */
function animOut(el, y = -6, d = 180) { if (!el || el.hidden) return Promise.resolve(); el.getAnimations().forEach(a => a.cancel()); return el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${RM ? 0 : y}px)` }], { duration: RM ? 140 : d, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).done; }
function stagger(scope) { $$('[data-st]', scope).filter(k => !k.hidden && k.offsetParent !== null).slice(0, 10).forEach((k, i) => k.animate([{ opacity: 0, transform: `translateY(${RM ? 0 : 16}px)` }, { opacity: 1, transform: 'none' }], { duration: RM ? 200 : 560, delay: RM ? 0 : 60 + i * 60, easing: EASE, fill: 'backwards' })); }
function place(p, b, instant) { if (!p) return; if (!b) { p.style.opacity = 0; return; } if (instant) p.classList.add('no-tr'); p.style.width = b.offsetWidth + 'px'; p.style.height = b.offsetHeight + 'px'; p.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; p.style.opacity = 1; if (instant) { void p.offsetWidth; p.classList.remove('no-tr'); } }
function setupGlide(box) { if (box._g) { if (!box.contains(box._g)) box.prepend(box._g); return; } const g = document.createElement('span'); g.className = 'glider'; box.prepend(g); box._g = g; let shown = false;
  box.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (!b || !box.contains(b) || !FINE) return; if (b.classList.contains('on')) { g.style.opacity = 0; shown = false; return; } place(g, b, !shown); shown = true; });
  box.addEventListener('pointerleave', () => { g.style.opacity = 0; shown = false; }); }
const roInd = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => { const b = e.target; if (b._ind) place(b._ind, $('button.on', b), true); })) : null;
function setupInd(box) {
  if (!box._ind) { const p = document.createElement('span'); p.className = 'ind'; box._ind = p; if (roInd) roInd.observe(box); }
  if (!box.contains(box._ind)) box.prepend(box._ind);
  return box._ind;
}
addEventListener('resize', () => $$('.seg,.tabs').forEach(b => { if (b._ind) place(b._ind, $('button.on', b), true); }));
/* Segment animé générique : items [[clé, libellé, couleur?]] */
function seg(box, items, actif, surChoix) {
  const sig = JSON.stringify(items);
  if (box._sig === sig && box.contains(box._ind)) {   // mêmes boutons : l'indicateur glisse vers le nouveau choix au lieu de sauter
    const b = $$('button[data-k]', box).find(x => x.dataset.k === String(actif));
    $$('button[data-k]', box).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    place(box._ind, b, false);
  } else {
    box.innerHTML = items.map(([k, l, c]) => `<button type="button" data-k="${esc(k)}" class="${String(k) === String(actif) ? 'on' : ''}" role="tab" aria-selected="${String(k) === String(actif)}">${c ? `<span class="dot" style="background:${c}"></span>` : ''}${esc(l)}</button>`).join('');
    box._sig = sig; setupInd(box); setupGlide(box);
    requestAnimationFrame(() => place(box._ind, $('button.on', box), true));
  }
  box.onclick = e => { const b = e.target.closest('button[data-k]'); if (!b || b.classList.contains('on')) return;
    $$('button', box).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); place(box._ind, b, false); surChoix(b.dataset.k); };
}
let magEl = null;
if (FINE) document.addEventListener('pointermove', e => { const el = e.target.closest('.btn,.icon-btn,.mag'); if (el !== magEl) { if (magEl) magEl.style.transform = ''; magEl = el; } if (!el) return; const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; el.style.setProperty('--mx', x + 'px'); el.style.setProperty('--my', y + 'px'); if (el.classList.contains('mag') && !RM) el.style.transform = `translate(${((x / r.width - .5) * 8).toFixed(2)}px,${((y / r.height - .5) * 6).toFixed(2)}px)`; }, { passive: true });
document.addEventListener('pointerdown', e => { const b = e.target.closest('.btn,.icon-btn'); if (!b) return; b.classList.add('pressed'); const up = () => { b.classList.remove('pressed'); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); });
let toastT; function toast(m, i = 'check') { const t = $('#toast'); t.innerHTML = ic(i) + `<span>${esc(m)}</span>`; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3600); }

function syncTheme() { $('#themeBtn').setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'); }
function setTheme(next) { const apply = () => { root.dataset.theme = next; store.set('hy-theme', next); syncTheme(); if (S.tab === 'donnees') renderEvo(); };
  if (!document.startViewTransition || RM) { root.classList.add('soft-swap'); apply(); setTimeout(() => root.classList.remove('soft-swap'), 760); return; }
  const vt = document.startViewTransition(apply);
  vt.ready.then(() => { const r = Math.hypot(innerWidth, innerHeight); root.animate({ clipPath: ['circle(0px at 100% 0%)', `circle(${r}px at 100% 0%)`] }, { duration: 950, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }); }).catch(() => {});
  vt.finished.catch(() => {}); }
$('#themeBtn').onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');

/* ---------- formats ---------- */
const L = n => C.litres(n) + ' L';
const dateHeure = iso => { const d = new Date(iso); return { j: d.toLocaleDateString('fr-FR'), h: d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') }; };
const ajouterJours = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoJour(d); };
const ecartJours = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const age = iso => { const n = ecartJours(iso, aujourdhui()); return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`; };
const ms = iso => new Date(iso + 'T12:00:00').getTime();
const dateCourte = (t, an) => new Date(t).toLocaleDateString('fr-FR', an ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: 'short' });
const somme = o => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);
function msgErreur(e, defaut) { const m = (e && (e.message || e.error_description)) || ''; if (/JWT|session/i.test(m)) return 'Session expirée : rechargez la page pour vous reconnecter.'; return m && !/fetch|network/i.test(m) ? m : defaut; }
const couleurLigne = l => l.type === 'divers' || l.type === 'camion' ? C.DIVERS.couleur : C.PRODUITS[l.produit].couleur;
const sousLigne = l => {
  if (l.type === 'jumelles') return `${l.capacites.length} cuves de ${l.capacites[0]} m³ reliées · jauge commune`;
  const cap = l.capacite === null ? 'capacité à compléter' : l.capacite !== undefined ? `${l.capacite} m³` : '';
  return [l.cuve, cap].filter(Boolean).join(' · ');
};
const nomLigne = l => l.type === 'divers' ? l.libelle : l.type === 'camion' ? 'Camion' : C.PRODUITS[l.produit].nom;

/* =====================================================================
   NAVIGATION
   ===================================================================== */
let viewTok = 0;
function renderNav() {
  const t = $('#tabs');
  t.innerHTML = TABS.map(([k, l, i]) => `<button type="button" data-tab="${k}" class="${k === S.tab ? 'on' : ''}">${ic(i)}<span>${l}</span></button>`).join('');
  setupInd(t); setupGlide(t); requestAnimationFrame(() => place(t._ind, $('button.on', t), true));
  t.onclick = e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); };
  const bb = $('#bottombar');
  bb.innerHTML = TABS_MOBILE.map(k => { const [, l, i] = TABS.find(x => x[0] === k); return `<button type="button" class="bb ${k === 'releve' ? 'main' : ''} ${k === S.tab ? 'on' : ''}" data-tab="${k}">${ic(i)}<span>${l}</span></button>`; }).join('');
  bb.onclick = e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); };
}
function syncNav() {
  const t = $('#tabs');
  $$('button[data-tab]', t).forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  place(t._ind, $('button.on', t), false);
  $$('#bottombar .bb').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  $$('.scene').forEach(s => s.classList.toggle('on', s.dataset.scene === S.tab));
}
async function go(tab, { instant, force } = {}) {
  if (!TABS.some(t => t[0] === tab)) tab = 'releve';
  if (tab === S.tab && !instant && !force) return;
  const prev = S.tab; S.tab = tab; const tok = ++viewTok; syncNav();
  history.replaceState(null, '', '#' + tab);
  const from = $('#v-' + prev); if (!instant) await animOut(from);
  if (tok !== viewTok) return;
  renderTab(tab);
  $$('main > .view').forEach(v => v.hidden = v.dataset.view !== tab);
  scrollTo({ top: 0, behavior: 'instant' });
  const to = $('#v-' + tab); to.getAnimations().forEach(a => a.cancel());
  requestAnimationFrame(() => $$('.seg', to).forEach(b => { if (b._ind) place(b._ind, $('button.on', b), true); }));
  stagger(to);
}
$$('[data-tab-link]').forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.tabLink); });
function renderTab(tab) {
  if (tab === 'releve') renderReleve();
  else if (tab === 'donnees') renderDonnees();
  else if (tab === 'archives') renderArchives();
  else if (tab === 'historique') renderHistorique();
}

/* =====================================================================
   ONGLET RELEVÉ : saisie par dépôt et par date
   ===================================================================== */
const cleBrouillon = () => `rs-brouillon-${S.depot}-${S.date}`;
const lignesForm = () => S.edit ? S.edit.lignes : (fiche(S.depot) || { lignes: [] }).lignes;
const jaugeForm = () => S.edit ? S.edit.jauge : !!(fiche(S.depot) || {}).jauge;
/* Valeurs enregistrées -> champs de saisie (texte au format français) */
function versForm(valeurs) {
  const f = {};
  Object.entries(valeurs || {}).forEach(([id, v]) => { f[id] = {}; Object.entries(v).forEach(([k, x]) => { f[id][k] = typeof x === 'number' ? (k === 'prix' ? C.euros(x) : C.litres(x)) : x; }); });
  return f;
}
function chargerBrouillon() {
  const b = store.get(cleBrouillon(), null);
  S.form = b && b.form ? b.form : {}; S.par = b && b.par != null ? b.par : S.nom; S.commentaire = b && b.commentaire || '';
}
function sauverBrouillon() {
  if (S.edit) return;
  const vide = !Object.values(S.form).some(v => Object.values(v || {}).some(x => String(x ?? '').trim()));
  if (vide && !S.commentaire) store.del(cleBrouillon()); else store.set(cleBrouillon(), { form: S.form, par: S.par, commentaire: S.commentaire, le: Date.now() });
}

function renderReleve() {
  const v = $('#v-releve');
  if (S.apres) { renderApres(v); return; }
  const f = fiche(S.depot);
  if (!f) { v.innerHTML = `<div class="empty glass panel"><span class="ic">${ic('alert')}</span><h3>Aucune fiche de dépôt</h3><p>Les fiches des dépôts ne sont pas encore installées : exécutez le script 20_releve_stock.sql dans Supabase.</p></div>`; return; }
  const lecture = !S.saisie && !S.edit, ed = S.edit;
  v.innerHTML = `
    <div class="head glass" data-st>
      <div class="txt"><span class="label">${ed ? `Modification · relevé n° ${ed.id}` : 'Nouveau relevé'}</span>
        <h1 style="margin-top:8px">${ed ? `Relevé du ${C.dateFr(ed.date_stock)}` : 'Relevé de stock'}</h1>
        <p>${ed ? `Dépôt de ${esc(f.nom)}. La fiche de ce jour-là est conservée : les lignes ne changent pas, seules les valeurs se corrigent. L'ancienne version reste dans l'historique.` : 'À cette date, il reste combien de litres de chaque produit dans chaque cuve ? Notez le litrage restant, ligne par ligne, comme sur la fiche papier.'}</p></div>
      <div class="btn-row"><button class="btn ghost sm mag" data-act="vierge">${ic('down')}Fiche vierge (PDF)</button></div>
    </div>
    ${lecture ? `<div class="tile note-ro" data-st>${ic('key')}<div><b>Accès en lecture seule</b><span>Vous pouvez consulter les relevés et télécharger les fiches vierges. Pour enregistrer un relevé, demandez le rôle « Saisie des relevés » à un administrateur du portail.</span></div></div>` : ''}
    <div class="panel glass" data-st>
      <div class="panel-h"><div><h2>Dépôt et date</h2><p id="rInfo"></p></div></div>
      ${ed ? '' : `<div class="seg glass glide depots-seg" id="rDepot" aria-label="Dépôt"></div>`}
      <div class="fields three" style="margin-top:20px">
        <label class="field">Stock au<input class="in" type="date" id="rDate" value="${esc(S.date)}" max="${ajouterJours(aujourdhui(), 1)}" ${lecture ? 'disabled' : ''}></label>
        <label class="field">Relevé effectué par<input class="in" id="rPar" maxlength="80" value="${esc(S.par)}" placeholder="Nom de la personne" ${lecture ? 'disabled' : ''}></label>
        <label class="field">Commentaire<input class="in" id="rCom" maxlength="500" value="${esc(S.commentaire)}" placeholder="Livraison en cours, jauge en panne…" ${lecture ? 'disabled' : ''}></label>
      </div>
      <div id="rExiste"></div>
    </div>
    <div id="rSecs">${sectionsHTML()}</div>
    <div class="calc-bar glass" id="rBar">
      <span id="rBarTxt"></span>
      <div class="btn-row">${ed ? `<button class="btn ghost sm mag" data-act="annuler-edit">Annuler</button>` : `<button class="btn ghost sm mag" data-act="vider" ${lecture ? 'disabled' : ''}>Vider la fiche</button>`}
        <button class="btn sm mag" id="rSave" ${lecture ? 'disabled' : ''}>${ic('check')}${ed ? 'Enregistrer la modification' : 'Enregistrer le relevé'}</button></div>
    </div>`;
  if (!ed) seg($('#rDepot'), S.fiches.map(x => [x.code, `${x.code} · ${x.court}`]), S.depot, k => { S.depot = +k; store.set('rs-depot', S.depot); chargerBrouillon(); changerFiche(); });
  $('#rDate').onchange = e => { if (!e.target.value) return; S.date = e.target.value; if (!S.edit) chargerBrouillon(); changerFiche(); };
  $('#rPar').oninput = e => { S.par = e.target.value; sauverBrouillon(); };
  $('#rCom').oninput = e => { S.commentaire = e.target.value; sauverBrouillon(); };
  $('#rSave').onclick = enregistrer;
  $('#rSecs').addEventListener('input', surSaisie);
  infoDepot(); majTout();
}
/* Sections de la fiche du dépôt (ou du relevé en cours de modification) */
function sectionsHTML() {
  const lignes = lignesForm(), jauge = jaugeForm(), lecture = !S.saisie && !S.edit;
  return C.sections(lignes).map(s => `<div class="panel glass sec-r" data-st><div class="sec-t"><h2>${esc(s.titre)}</h2>${s.titre === 'Camions' ? '<span class="s">Immatriculation et litres par produit dans la cuve du camion</span>' : ''}</div>
      <div class="flist">${s.lignes.map(l => ligneForm(l, { jauge, prix: C.aPrix(s.lignes), lecture })).join('')}</div></div>`).join('');
}
/* Changement de dépôt, de date ou fiche vidée : l'en-tête et le sélecteur restent en place ; les sections s'effacent,
   la nouvelle fiche arrive en cascade et la hauteur de page suit sans à-coup. Des clics rapprochés n'appliquent que le dernier. */
let ficheJob = 0;
async function changerFiche() {
  const job = ++ficheJob, box = $('#rSecs'); if (!box) { renderReleve(); return; }
  const h = box.offsetHeight; box.style.minHeight = h + 'px';
  await Promise.all([...box.children].map((k, i) => { k.getAnimations().forEach(a => a.cancel());
    return k.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${RM ? 0 : -6}px)` }],
      { duration: RM ? 120 : 200, delay: RM ? 0 : Math.min(i, 4) * 25, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {}); }));
  if (job !== ficheJob) return;
  $('#rPar').value = S.par; $('#rCom').value = S.commentaire;
  box.innerHTML = sectionsHTML(); infoDepot(); majTout();
  $$('.sec-r', box).forEach((k, i) => k.animate([{ opacity: 0, transform: `translateY(${RM ? 0 : 14}px)` }, { opacity: 1, transform: 'none' }],
    { duration: RM ? 180 : 520, delay: RM ? 0 : 40 + Math.min(i, 5) * 70, easing: EASE, fill: 'backwards' }));
  const ex = $('#rExiste > *'); if (ex) ex.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 150 : 420, easing: EASE });
  const info = $('#rInfo'); if (info) info.animate([{ opacity: 0 }, { opacity: 1 }], { duration: RM ? 120 : 360, easing: EASE });
  box.style.minHeight = '';
  const nh = box.offsetHeight;
  if (!RM && nh < h) box.animate([{ minHeight: h + 'px' }, { minHeight: nh + 'px' }], { duration: 480, easing: EASE });
}

function ligneForm(l, { jauge, prix, lecture }) {
  const v = S.form[l.id] || {}, dis = lecture ? 'disabled' : '', coul = couleurLigne(l);
  const inp = (champ, ph, cls = '', lib = '') => `<input class="in ${cls}" data-id="${l.id}" data-champ="${champ}" value="${esc(v[champ] ?? '')}" placeholder="${esc(ph)}" ${['litres', 'prix', 'FOD', 'GO', 'GNR'].includes(champ) ? 'inputmode="decimal" autocomplete="off"' : ''} aria-label="${esc(lib || ph)}" ${dis}>`;
  if (l.type === 'camion') return `<div class="fl cam" data-id="${l.id}">
      <div class="fl-p div"><span class="ico">${ic('truck')}</span><div class="fl-t"><b>Camion</b><span>Immatriculation écrite à la main</span></div></div>
      <label class="fl-f">Immatriculation${inp('immat', 'AB-123-CD', 'immat', 'Immatriculation du camion')}</label>
      ${C.PRODUITS_CAMION.map(p => { const pr = C.PRODUITS[p]; return `<label class="fl-f prod" style="--c:${pr.couleur}"><span><i class="dot" style="background:${pr.couleur}"></i>${esc(pr.court)}</span><span class="u-wrap">${inp(p, '0', 'num', `${pr.court}, litres`)}<em>L</em></span></label>`; }).join('')}
      <div class="fl-err" data-err="${l.id}"></div></div>`;
  const cap = C.capaciteLitres(l), divers = l.type === 'divers';
  return `<div class="fl ${divers ? 'dv' : ''} ${jauge && !divers ? 'j' : ''} ${prix ? 'p' : ''}" data-id="${l.id}" style="--c:${coul}">
    <div class="fl-p ${divers ? 'div' : ''}" ${divers ? '' : `style="background:${coul};color:${estClair(coul) ? '#1D2226' : '#fff'}"`}>
      <div class="fl-t"><b>${esc(nomLigne(l))}</b><span>${esc(sousLigne(l))}</span></div></div>
    <label class="fl-f lit">${l.type === 'jumelles' ? `Total des ${l.capacites.length} cuves` : 'Stock restant'}<span class="u-wrap">${inp('litres', cap ? `max ${C.litres(cap)}` : 'litres', 'num big', 'Stock restant en litres')}<em>L</em></span>
      ${cap ? `<span class="jb"><i data-jb="${l.id}"></i></span>` : ''}<span class="fl-info" data-info="${l.id}"></span></label>
    ${jauge && !divers ? `<label class="fl-f">Relevé jauge${inp('jauge', l.note || 'Valeur lue', '', 'Relevé jauge')}</label>` : ''}
    ${prix ? (l.prix ? `<label class="fl-f">Prix moyen<span class="u-wrap">${inp('prix', '0,0000', 'num', 'Prix moyen en euros')}<em>€</em></span></label>` : '<span class="fl-f vide" aria-hidden="true"></span>') : ''}
    <label class="fl-f obs">Observation${inp('obs', 'Facultatif', '', 'Observation')}</label>
    <div class="fl-err" data-err="${l.id}"></div></div>`;
}
const estClair = h => { const [r, g, b] = h.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255); return .2126 * r + .7152 * g + .0722 * b > .42; };

function surSaisie(e) {
  const t = e.target.closest('input[data-id]'); if (!t) return;
  const id = t.dataset.id; (S.form[id] = S.form[id] || {})[t.dataset.champ] = t.value;
  sauverBrouillon(); majLigne(id); majBarre();
}
function majTout() { lignesForm().forEach(l => majLigne(l.id)); majBarre(); }
/* Contrôle en direct d'une ligne : erreurs, jauge de remplissage, écart avec le relevé précédent */
function majLigne(id) {
  const l = lignesForm().find(x => x.id === id); if (!l) return;
  const R = C.normaliser([l], { [id]: S.form[id] || {} }, { jauge: jaugeForm() });
  const errBox = $(`[data-err="${id}"]`);
  $$(`input[data-id="${id}"]`).forEach(i => i.classList.toggle('bad', R.erreurs.some(x => x.champ === i.dataset.champ)));
  if (errBox) errBox.textContent = R.erreurs.map(x => x.message).join(' · ');
  if (l.type === 'camion') return;
  const n = R.valeurs[id] && typeof R.valeurs[id].litres === 'number' ? R.valeurs[id].litres : null, cap = C.capaciteLitres(l);
  const jb = $(`[data-jb="${id}"]`); if (jb) { const p = n !== null && cap ? Math.min(1, n / cap) : 0; jb.style.width = (p * 100).toFixed(1) + '%'; jb.classList.toggle('bas', p > 0 && p < .15); }
  const info = $(`[data-info="${id}"]`); if (!info) return;
  const prec = avant(S.depot, S.date), pv = prec && prec.valeurs[id] && typeof prec.valeurs[id].litres === 'number' ? prec.valeurs[id].litres : null;
  const parts = [];
  if (n !== null && cap) parts.push(`${Math.round(n / cap * 100)} %`);
  if (pv !== null) parts.push(`le ${C.dateFr(prec.date_stock)} : ${L(pv)}${n !== null ? ` (${n - pv >= 0 ? '+' : '−'}${C.litres(Math.abs(n - pv))})` : ''}`);
  info.textContent = parts.join(' · ');
}
function majBarre() {
  const lignes = lignesForm(), R = C.normaliser(lignes, S.form, { jauge: jaugeForm() });
  const n = Object.keys(R.valeurs).length, tot = somme(C.totaux(lignes, R.valeurs));
  const t = $('#rBarTxt'); if (!t) return;
  t.innerHTML = R.erreurs.length ? `<span style="color:var(--err)">${ic('alert')} ${esc(R.erreurs[0].message)}${R.erreurs.length > 1 ? ` (+${R.erreurs.length - 1})` : ''}</span>`
    : n ? `<b>${n}</b> ligne${n > 1 ? 's' : ''} renseignée${n > 1 ? 's' : ''} sur ${lignes.length}${tot ? ` · <b>${C.litresArrondis(tot)} L</b> en cuves et camions` : ''}` : 'Aucune ligne renseignée';
}
function infoDepot() {
  const f = fiche(S.depot), info = $('#rInfo'), box = $('#rExiste'); if (!info) return;
  const der = relevesDe(S.depot).find(r => !S.edit || r.id !== S.edit.id);
  info.textContent = S.edit ? `Dépôt n° ${f.code} · ${f.nom}` : der ? `Dernier relevé de ${f.nom} : ${C.dateFr(der.date_stock)} (${age(der.date_stock)}).` : `Aucun relevé enregistré pour ${f.nom}.`;
  const deja = !S.edit && releveDu(S.depot, S.date);
  box.innerHTML = deja ? `<div class="trouve tile hors" style="margin-top:20px"><div class="trouve-t"><b>Un relevé existe déjà pour ce dépôt le ${C.dateFr(S.date)}</b>
      <span class="s">Enregistré par ${esc(deja.cree_par_email)} le ${dateHeure(deja.cree_le).j}. ${S.admin ? 'Vous pouvez le modifier.' : 'Seul un administrateur peut le modifier.'}</span></div>
      <div class="btn-row"><button class="btn ghost sm mag" data-act="voir" data-id="${deja.id}">${ic('eye')}Voir</button>${S.admin ? `<button class="btn sm mag" data-act="modifier" data-id="${deja.id}">${ic('edit')}Modifier</button>` : ''}</div></div>` : '';
  const save = $('#rSave'); if (save && !S.edit) save.disabled = !S.saisie || !!deja;
}

async function enregistrer() {
  if (S.envoi) return;
  const lignes = lignesForm(), R = C.normaliser(lignes, S.form, { jauge: jaugeForm() });
  if (R.erreurs.length) { majTout(); const b = $('input.bad'); if (b) b.focus(); toast(R.erreurs[0].message, 'alert'); return; }
  if (R.vide) { toast('Le relevé est vide : saisissez au moins une ligne', 'alert'); return; }
  if (!S.date) { toast('Indiquez la date du relevé', 'alert'); return; }
  const btn = $('#rSave'); S.envoi = true; btn.disabled = true; btn.innerHTML = '<span class="spin" style="border-top-color:#fff"></span>Enregistrement';
  const args = { p_date: S.date, p_valeurs: R.valeurs, p_releve_par: S.par || null, p_commentaire: S.commentaire || null };
  const { data, error } = S.edit ? await sb.rpc('rs_modifier_releve', { p_id: S.edit.id, ...args }) : await sb.rpc('rs_enregistrer_releve', { p_depot: S.depot, ...args });
  S.envoi = false;
  if (error) { btn.disabled = false; btn.innerHTML = ic('check') + (S.edit ? 'Enregistrer la modification' : 'Enregistrer le relevé'); toast(msgErreur(error, 'Enregistrement impossible : vérifiez votre connexion puis réessayez.'), 'alert'); return; }
  const r = Array.isArray(data) ? data[0] : data;
  const i = S.releves.findIndex(x => x.id === r.id); if (i >= 0) S.releves[i] = r; else S.releves.push(r); trier();
  if (!S.edit) store.del(cleBrouillon());
  S.apres = { releve: r, modifie: !!S.edit }; S.edit = null; S.form = {};
  chargerJournal();
  renderReleve(); scrollTo({ top: 0, behavior: 'instant' }); stagger($('#v-releve'));
}
function renderApres(v) {
  const { releve: r, modifie } = S.apres, f = fiche(r.depot_code), tot = r.totaux || {};
  const chips = C.ORDRE_PRODUITS.filter(p => tot[p]).map(p => `<span class="pchip" style="--c:${C.PRODUITS[p].couleur}"><i></i>${esc(C.PRODUITS[p].court)} <b>${C.litresArrondis(tot[p])} L</b></span>`).join('');
  v.innerHTML = `<div class="done-card glass" data-st>
      <span class="ok-c">${ic('check')}</span>
      <span class="label">${modifie ? 'Modification enregistrée' : 'Relevé enregistré'}</span>
      <h1>${esc(f ? f.nom : 'Dépôt ' + r.depot_code)} · ${C.dateFr(r.date_stock)}</h1>
      <p>Relevé n° ${r.id}${r.releve_par ? `, effectué par ${esc(r.releve_par)}` : ''}. Il est archivé et sa fiche PDF se reconstruit à l'identique depuis les archives.</p>
      ${chips ? `<div class="pchips">${chips}</div>` : ''}
      <div class="btn-row" style="justify-content:center;margin-top:8px">
        <button class="btn mag" data-act="pdf" data-id="${r.id}">${ic('down')}Télécharger la fiche remplie</button>
        <button class="btn ghost mag" data-act="nouveau">${ic('plus')}Nouveau relevé</button>
        <button class="btn ghost mag" data-act="vers-archives">${ic('archive')}Voir les archives</button></div>
    </div>`;
}
function ouvrirModification(r) {
  if (!S.admin) return;
  fermerToutes();
  S.edit = r; S.apres = null; S.depot = r.depot_code; S.date = r.date_stock; S.form = versForm(r.valeurs); S.par = r.releve_par || ''; S.commentaire = r.commentaire || '';
  if (S.tab === 'releve') { renderReleve(); scrollTo({ top: 0, behavior: 'instant' }); stagger($('#v-releve')); } else go('releve');
}
function nouveauReleve() { S.apres = null; S.edit = null; S.date = aujourdhui(); chargerBrouillon(); renderReleve(); scrollTo({ top: 0, behavior: 'instant' }); stagger($('#v-releve')); }

/* =====================================================================
   ONGLET DONNÉES
   ===================================================================== */
/* Rythme de relevé choisi par la direction (réglage partagé, modifiable par un administrateur).
   Il fixe les périodes proposées, la période par défaut, l'objectif annuel des archives et la règle de fraîcheur. */
const FREQUENCES = {
  hebdomadaire: { libelle: 'Hebdomadaire', court: 'hebdomadaire', parAn: 52, defaut: '3m',
    periodes: [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['6m', '6 mois', 183], ['1a', '1 an', 366], ['tout', 'Tout', null]] },
  mensuel: { libelle: 'Mensuel (fin de mois)', court: 'mensuel', parAn: 12, defaut: '1a',
    periodes: [['3m', '3 mois', 92], ['6m', '6 mois', 183], ['1a', '1 an', 366], ['2a', '2 ans', 731], ['tout', 'Tout', null]] }
};
const freq = () => FREQUENCES[S.frequence] || FREQUENCES.mensuel;
let PERIODES = freq().periodes;
/* Remet la période choisie dans les bornes du rythme en vigueur. */
function caleFrequence() {
  PERIODES = freq().periodes;
  if (!PERIODES.some(p => p[0] === S.d.periode)) S.d.periode = freq().defaut;
}
let chEvo = null;
function fenetreDebut() { const p = PERIODES.find(x => x[0] === S.d.periode) || PERIODES.find(x => x[0] === freq().defaut); return p[2] ? ajouterJours(aujourdhui(), -p[2]) : null; }
/* Rythme de relevé : choix d'un administrateur (enregistré en base, journalisé), affiché pour tous. */
function renderFrequence() {
  const f = freq();
  $('#dFreqTxt').textContent = S.frequence === 'hebdomadaire'
    ? 'Rythme hebdomadaire : pastille verte jusqu\'à 7 jours, orange jusqu\'à 14, rouge au-delà.'
    : 'Rythme mensuel : un relevé du 26 au 5 du mois suivant compte pour la clôture du mois ; orange avec un mois de retard, rouge au-delà.';
  if (!S.admin) { $('#dFreq').innerHTML = `<span class="chip">${ic('clock')}Relevé ${esc(f.court)}</span>`; return; }
  if (!$('#dFreq .seg')) $('#dFreq').innerHTML = '<div class="seg glass glide" id="dFreqSeg" aria-label="Rythme de relevé"></div>';
  seg($('#dFreqSeg'), Object.entries(FREQUENCES).map(([k, v]) => [k, v.libelle]), S.frequence, changerFrequence);
}
async function changerFrequence(k) {
  if (k === S.frequence) return;
  const avant = S.frequence;
  S.frequence = k; caleFrequence(); renderDonnees();
  const { error } = await sb.rpc('rs_definir_frequence', { p_frequence: k });
  if (error) { S.frequence = avant; caleFrequence(); renderDonnees(); toast(error.message || 'Rythme non enregistré', 'alert'); return; }
  toast(`Rythme de relevé : ${FREQUENCES[k].libelle.toLowerCase()}`); chargerJournal();
}
function renderDonnees() {
  renderFrequence();
  seg($('#dPeriode'), PERIODES.map(p => [p[0], p[1]]), S.d.periode, k => { S.d.periode = k; store.set('rs-d-periode', k); renderDonneesCorps(true); });
  if (S.d.depot !== 'tous' && !fiche(S.d.depot)) S.d.depot = 'tous';
  renderDonneesCorps();
}
/* Fondu doux : les blocs s'effacent, se mettent à jour, puis reviennent en cascade (aucun changement brutal) */
function fondu(els, maj) {
  els = els.filter(e => e && e.offsetParent !== null);
  if (RM || !els.length) { maj(); return; }
  Promise.all(els.map(e => { e.getAnimations().forEach(a => a.cancel()); return e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {}); }))
    .then(() => { maj(); els.forEach((e, i) => { e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 50, easing: EASE, fill: 'backwards' }); }); });
}
let fonduJob = 0;
function renderDonneesCorps(doux) {
  if (doux) { const j = ++fonduJob; fondu(['#dEtat', '#dRemp', '#dVar', '#dConso', '#dRempSous', '#dVarSous'].map(s => $(s)), () => { if (j === fonduJob) renderDonneesCorps(); }); return; }
  seg($('#dDepot'), [['tous', 'Tous'], ...S.fiches.map(f => [f.code, f.court])], S.d.depot, k => { S.d.depot = k === 'tous' ? 'tous' : +k; store.set('rs-d-depot', S.d.depot); renderDonneesCorps(true); });
  const vues = S.d.depot === 'tous' ? [['produit', 'Par produit'], ['depot', 'Par dépôt']] : [['produit', 'Par produit'], ['cuve', 'Par cuve']];
  if (!vues.some(v => v[0] === S.d.vue)) S.d.vue = 'produit';
  seg($('#dVue'), vues, S.d.vue, k => { S.d.vue = k; store.set('rs-d-vue', k); renderEvo(); });
  renderEtat(); renderEvo(); renderRemplissage(); renderVariations(); renderConso();
}
/* Taux de remplissage d'un relevé : stock en cuve / capacité connue (cuves et cuves reliées) */
function tauxReleve(r) {
  const rows = C.remplissage(r.lignes, r.valeurs).filter(x => x.capacite && x.litres !== null);
  const st = rows.reduce((a, x) => a + x.litres, 0), cap = rows.reduce((a, x) => a + x.capacite, 0);
  return { stock: st, capacite: cap, taux: cap ? st / cap : null };
}
/* Fraîcheur du dernier relevé d'un dépôt, selon le rythme en vigueur.
   Hebdomadaire : vert jusqu'à 7 jours, orange jusqu'à 14, rouge au-delà.
   Mensuel (fin de mois) : un relevé fait entre le 26 et le 5 du mois suivant compte pour la clôture du mois ;
   vert si la dernière clôture attendue est relevée (mois précédent, ou mois en cours à partir du 26), orange avec un mois de retard, rouge au-delà. */
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function moisCloture(iso) {
  const [a, m, j] = iso.split('-').map(Number);
  const k = a * 12 + (m - 1);
  return j <= 5 ? k - 1 : k;
}
function fraicheur(iso) {
  const t = aujourdhui();
  if (S.frequence === 'hebdomadaire') { const n = ecartJours(iso, t); return n <= 7 ? 'ok' : n <= 14 ? 'warn' : 'err'; }
  const attendu = +t.slice(8, 10) >= 26 ? moisCloture(t) : moisCloture(t.slice(0, 8) + '01');
  const retard = attendu - moisCloture(iso);
  return retard <= 0 ? 'ok' : retard === 1 ? 'warn' : 'err';
}
const libelleFraicheur = iso => S.frequence === 'hebdomadaire' ? age(iso) : 'clôture ' + MOIS_FR[moisCloture(iso) % 12];
function renderEtat() {
  $('#dEtat').innerHTML = S.fiches.map(f => {
    const r = relevesDe(f.code)[0];
    if (!r) return `<button type="button" class="tile dep-t vide" data-dep="${f.code}"><span class="num-d">${f.code}</span><div><b>${esc(f.nom)}</b><span class="s">Aucun relevé</span></div></button>`;
    const cls = fraicheur(r.date_stock), t = tauxReleve(r), tot = r.totaux || {};
    return `<button type="button" class="tile dep-t ${S.d.depot === f.code ? 'on' : ''}" data-dep="${f.code}">
      <div class="dep-h"><span class="num-d">${f.code}</span><div><b>${esc(f.nom)}</b><span class="s">${C.dateFr(r.date_stock)} <span class="chip ${cls}" title="Relevé ${age(r.date_stock)}">${libelleFraicheur(r.date_stock)}</span></span></div></div>
      <div class="dep-v"><b>${t.taux === null ? '—' : Math.round(t.taux * 100) + ' %'}</b><span class="s">${C.m3(t.stock)} m³ en cuve sur ${C.m3(t.capacite)} m³ relevés</span></div>
      <span class="jb big"><i style="width:${t.taux === null ? 0 : Math.min(100, t.taux * 100).toFixed(1)}%"></i></span>
      <div class="pchips sm">${C.ORDRE_PRODUITS.filter(p => tot[p]).map(p => `<span class="pchip" style="--c:${C.PRODUITS[p].couleur}"><i></i>${esc(C.PRODUITS[p].court)} <b>${C.m3(tot[p])} m³</b></span>`).join('')}</div></button>`;
  }).join('');
  $('#dEtat').onclick = e => { const b = e.target.closest('[data-dep]'); if (!b) return; const k = +b.dataset.dep; S.d.depot = S.d.depot === k ? 'tous' : k; store.set('rs-d-depot', S.d.depot); renderDonneesCorps(true); };
}
function couleursTheme() {
  const dark = root.dataset.theme === 'dark';
  return { dark, txt: dark ? 'rgba(245,244,240,.72)' : '#5B636A', grid: dark ? 'rgba(255,255,255,.08)' : 'rgba(29,34,38,.08)',
    tip: { backgroundColor: dark ? '#0d1f17' : '#073D27', titleFont: { family: 'Poppins', weight: '600' }, bodyFont: { family: 'Poppins' }, padding: 12, cornerRadius: 12 } };
}
const COUL_DEPOTS = ['#073D27', '#28CB88', '#1E5FB4', '#E07A12', '#C62828', '#7A4A24', '#6A3D9A'];
/* Séries de la courbe, selon le dépôt et l'angle choisis. Points : { t, y (litres), r (relevé) } */
function series() {
  const debut = fenetreDebut(), dansFen = r => !debut || r.date_stock >= debut;
  if (S.d.depot === 'tous') {
    if (S.d.vue === 'depot') return S.fiches.map((f, i) => ({ label: f.nom, couleur: COUL_DEPOTS[i % COUL_DEPOTS.length],
      pts: relevesDe(f.code).filter(dansFen).reverse().map(r => ({ t: ms(r.date_stock), y: somme(r.totaux), r })) })).filter(s => s.pts.length);
    // Tous dépôts, par produit : à chaque date de relevé, somme des derniers relevés connus de chaque dépôt
    const dates = [...new Set(S.releves.filter(dansFen).map(r => r.date_stock))].sort();
    const points = dates.map(d => { const tot = {}, dep = []; S.fiches.forEach(f => { const r = relevesDe(f.code).find(x => x.date_stock <= d); if (r) { dep.push(f.court); Object.entries(r.totaux || {}).forEach(([p, n]) => tot[p] = (tot[p] || 0) + +n); } }); return { d, tot, dep }; });
    return C.ORDRE_PRODUITS.filter(p => points.some(x => x.tot[p])).map(p => ({ label: C.PRODUITS[p].nom, couleur: C.PRODUITS[p].couleur, tirets: p === 'GNRXTL',
      pts: points.map(x => ({ t: ms(x.d), y: x.tot[p] || 0, note: `${x.dep.length} dépôt${x.dep.length > 1 ? 's' : ''} : ${x.dep.join(', ')}` })) }));
  }
  const rs = relevesDe(S.d.depot).filter(dansFen).reverse();
  if (S.d.vue === 'cuve') {
    const f = fiche(S.d.depot);
    return f.lignes.filter(l => l.type === 'cuve' || l.type === 'jumelles').map((l, i) => ({ label: `${nomLigne(l)}${l.cuve ? ' · ' + l.cuve : ''}`, couleur: C.PRODUITS[l.produit].couleur, tirets: i % 2 === 1,
      pts: rs.filter(r => r.valeurs[l.id] && typeof r.valeurs[l.id].litres === 'number').map(r => ({ t: ms(r.date_stock), y: r.valeurs[l.id].litres, r })) })).filter(s => s.pts.length);
  }
  return C.ORDRE_PRODUITS.filter(p => rs.some(r => (r.totaux || {})[p])).map(p => ({ label: C.PRODUITS[p].nom, couleur: C.PRODUITS[p].couleur, tirets: p === 'GNRXTL',
    pts: rs.map(r => ({ t: ms(r.date_stock), y: +(r.totaux || {})[p] || 0, r })) }));
}
function renderEvo() {
  const ss = series(), nPts = new Set(ss.flatMap(s => s.pts.map(p => p.t))).size, vide = nPts < 2;
  const f = S.d.depot === 'tous' ? null : fiche(S.d.depot), per = (PERIODES.find(p => p[0] === S.d.periode) || [])[1];
  $('#dEvoSous').textContent = (f ? `${f.nom} · ` : 'Tous les dépôts · ') + (per === 'Tout' ? 'tout l\'historique' : `sur ${per}`) + ' · stock en m³ (cuves et camions)' +
    (!f && S.d.vue === 'produit' ? '. Pour chaque date, on additionne le dernier relevé connu de chaque dépôt.' : '.');
  $('#dEvoVide').hidden = !vide; $('#chartEvo').parentElement.hidden = vide;
  if (vide || !window.Chart) { if (chEvo) { chEvo.destroy(); chEvo = null; } if (!window.Chart && !vide) toast('Graphique indisponible : vérifiez votre connexion internet', 'alert'); return; }
  const T = couleursTheme(), tous = ss.flatMap(s => s.pts.map(p => p.t)), t0 = Math.min(...tous), t1 = Math.max(...tous), an = t1 - t0 > 200 * 864e5;
  const datasets = ss.map(s => ({ label: s.label, borderColor: s.couleur, backgroundColor: s.couleur, borderWidth: 2.5, borderDash: s.tirets ? [6, 4] : [], cubicInterpolationMode: 'monotone',
    pointRadius: s.pts.length > 45 ? 0 : 3.5, pointHoverRadius: 6, data: s.pts.map(p => ({ x: p.t, y: p.y / 1000, note: p.note })) }));
  const cfg = { type: 'line', data: { datasets },
    options: { responsive: true, maintainAspectRatio: false, animation: { duration: RM ? 0 : 700, easing: 'easeOutQuart' }, interaction: { mode: 'nearest', axis: 'x', intersect: false },
      plugins: { legend: { display: true, position: 'bottom', labels: { color: T.txt, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, font: { family: 'Poppins', size: 12 } } },
        tooltip: { ...T.tip, callbacks: { title: it => new Date(it[0].parsed.x).toLocaleDateString('fr-FR'), label: c => ` ${c.dataset.label} : ${C.litresArrondis(c.parsed.y * 1000)} L`, afterBody: it => { const n = it[0].raw.note; return n ? [n] : []; } } } },
      scales: { x: { type: 'linear', min: t0, max: t1, grid: { display: false }, ticks: { color: T.txt, font: { family: 'Poppins', size: 12 }, maxTicksLimit: 8, maxRotation: 0, callback: v => dateCourte(v, an) } },
        y: { beginAtZero: true, grid: { color: T.grid }, border: { display: false }, ticks: { color: T.txt, font: { family: 'Poppins', size: 12 }, callback: v => C.m3(v * 1000) + ' m³' } } } } };
  if (chEvo) { chEvo.data = cfg.data; chEvo.options = cfg.options; chEvo.update(); } else chEvo = new Chart($('#chartEvo'), cfg);
}
function barreRemp(x) {
  const l = x.ligne, coul = C.PRODUITS[l.produit].couleur, p = x.taux === null ? 0 : Math.min(1, x.taux);
  return `<div class="remp-l"><div class="remp-t"><span><i class="dot" style="background:${coul}"></i>${esc(nomLigne(l))}${l.cuve ? ` · ${esc(l.cuve)}` : ''}${l.type === 'jumelles' ? ' · cuves reliées' : ''}</span>
    <b>${x.litres === null ? '<span class="s">non relevé</span>' : x.capacite ? Math.round(x.taux * 100) + ' %' : C.litresArrondis(x.litres) + ' L'}</b></div>
    <span class="jb"><i class="${p > 0 && p < .15 ? 'bas' : ''}" style="width:${(p * 100).toFixed(1)}%;background:${coul}"></i></span>
    <span class="s">${x.litres === null ? '' : `${C.litresArrondis(x.litres)} L`}${x.capacite ? ` sur ${C.m3(x.capacite)} m³` : ' · capacité à compléter'}</span></div>`;
}
function renderRemplissage() {
  const deps = S.d.depot === 'tous' ? S.fiches : [fiche(S.d.depot)];
  const blocs = deps.map(f => { const r = relevesDe(f.code)[0]; if (!r) return ''; return `<div class="remp-d">${deps.length > 1 ? `<h3>${esc(f.nom)} <span class="s">· ${C.dateFr(r.date_stock)}</span></h3>` : ''}${C.remplissage(r.lignes, r.valeurs).map(barreRemp).join('')}</div>`; }).join('');
  const r0 = S.d.depot === 'tous' ? null : relevesDe(S.d.depot)[0];
  $('#dRempSous').textContent = S.d.depot === 'tous' ? 'Au dernier relevé de chaque dépôt. Rouge sous 15 %.' : r0 ? `Relevé du ${C.dateFr(r0.date_stock)}. Rouge sous 15 %.` : '';
  $('#dRemp').innerHTML = blocs || `<div class="empty"><span class="ic">${ic('drop')}</span><h3>Aucun relevé</h3><p>Le remplissage de chaque cuve apparaît dès le premier relevé du dépôt.</p></div>`;
}
/* Écart entre les deux derniers relevés, ligne par ligne (dépôt choisi) ou en total (tous les dépôts) */
function renderVariations() {
  const box = $('#dVar');
  if (S.d.depot === 'tous') {
    const l = S.fiches.map(f => { const [a, b] = relevesDe(f.code); return a && b ? { f, a, b, d: somme(a.totaux) - somme(b.totaux) } : null; }).filter(Boolean);
    $('#dVarSous').textContent = 'Stock total de chaque dépôt, dernier relevé comparé au précédent.';
    box.innerHTML = l.length ? l.map(x => varLigne(x.f.nom, `${C.dateFr(x.b.date_stock)} → ${C.dateFr(x.a.date_stock)}`, x.d)).join('') : videVar(); return;
  }
  const [a, b] = relevesDe(S.d.depot);
  if (!a || !b) { $('#dVarSous').textContent = ''; box.innerHTML = videVar(); return; }
  $('#dVarSous').textContent = `Relevé du ${C.dateFr(a.date_stock)} comparé à celui du ${C.dateFr(b.date_stock)} (${ecartJours(b.date_stock, a.date_stock)} jours).`;
  const rows = [];
  a.lignes.forEach(l => {
    if (l.type === 'camion') return;
    const va = a.valeurs[l.id], vb = b.valeurs[l.id];
    const na = va && typeof va.litres === 'number' ? va.litres : null, nb = vb && typeof vb.litres === 'number' ? vb.litres : null;
    if (na === null || nb === null) return;
    rows.push({ l, d: na - nb, na });
  });
  rows.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  box.innerHTML = rows.length ? rows.map(x => varLigne(`${nomLigne(x.l)}${x.l.cuve ? ' · ' + x.l.cuve : ''}`, `${L(x.na)} au ${C.dateFr(a.date_stock)}`, x.d, couleurLigne(x.l))).join('') : videVar();
}
const videVar = () => `<div class="empty"><span class="ic">${ic('chart')}</span><h3>Pas encore de comparaison</h3><p>Il faut deux relevés du même dépôt pour voir ce qui a bougé.</p></div>`;
function varLigne(titre, sous, d, coul) {
  const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'eq';
  return `<div class="var-l">${coul ? `<i class="dot" style="background:${coul}"></i>` : ''}<div><b>${esc(titre)}</b><span class="s">${esc(sous)}</span></div>
    <span class="delta ${cls}">${d > 0 ? '+' : d < 0 ? '−' : ''}${C.litresArrondis(Math.abs(d))} L</span></div>`;
}
function renderConso() {
  const debut = fenetreDebut();
  const rs = S.releves.filter(r => (!debut || r.date_stock >= debut) && (S.d.depot === 'tous' || r.depot_code === S.d.depot));
  const rows = [];
  rs.forEach(r => r.lignes.forEach(l => { const v = r.valeurs[l.id]; if (l.type === 'divers' && v && (typeof v.litres === 'number' || typeof v.prix === 'number')) rows.push({ r, l, v }); }));
  $('#dConsoPanel').hidden = !rows.length && !S.releves.some(r => r.lignes.some(l => l.type === 'divers'));
  $('#dConso').innerHTML = rows.length ? `<table class="g t-conso"><thead><tr><th>Date</th><th>Dépôt</th><th>Ligne</th><th class="r">Litres</th><th class="r">Prix moyen</th></tr></thead><tbody>
    ${rows.slice(0, 200).map(x => `<tr><td>${C.dateFr(x.r.date_stock)}</td><td>${esc((fiche(x.r.depot_code) || {}).court || x.r.depot_code)}</td><td>${esc(x.l.libelle)}</td><td class="r num">${typeof x.v.litres === 'number' ? C.litres(x.v.litres) : ''}</td><td class="r num">${typeof x.v.prix === 'number' ? C.euros(x.v.prix) + ' €' : ''}</td></tr>`).join('')}</tbody></table>`
    : `<p class="muted" style="padding:8px 4px">Aucune valeur sur la période.</p>`;
}

/* =====================================================================
   ONGLET ARCHIVES
   ===================================================================== */
function renderArchives() {
  const n = S.releves.length;
  $('#archCount').textContent = n; $('#archRing').style.strokeDashoffset = 263.9 * (1 - Math.min(1, n / (S.fiches.length * freq().parAn || 1))); // objectif : un an de relevés au rythme en vigueur
  seg($('#archDepot'), [['tous', 'Tous'], ...S.fiches.map(f => [f.code, f.court])], S.archDepot, k => { S.archDepot = k === 'tous' ? 'tous' : +k; fondu([$('#archList')], () => listeArchives(false)); });
  const annees = [...new Set(S.releves.map(r => r.date_stock.slice(0, 4)))].sort().reverse();
  if (S.archAnnee !== 'tout' && !annees.includes(S.archAnnee)) S.archAnnee = 'tout';
  seg($('#archAnnee'), [['tout', 'Toutes'], ...annees.map(a => [a, a])], S.archAnnee, k => { S.archAnnee = k; fondu([$('#archList')], () => listeArchives(false)); });
  const inp = $('#archDate'); inp.value = S.archDate || '';
  inp.oninput = () => { S.archDate = inp.value || null; bandeauDate(); };
  $('#archDateForm').onsubmit = e => e.preventDefault();
  $('#archDateEff').onclick = () => { inp.value = ''; S.archDate = null; bandeauDate(); inp.focus(); };
  bandeauDate(); listeArchives(false);
}
/* Stocks à une date J : pour chaque dépôt, le dernier relevé fait ce jour-là ou avant */
function bandeauDate() {
  const j = S.archDate, box = $('#archTrouve'); $('#archDateEff').hidden = !j;
  if (!j) { box.innerHTML = ''; return; }
  const l = S.fiches.map(f => ({ f, r: relevesDe(f.code).find(r => r.date_stock <= j) || null }));
  box.innerHTML = `<div class="list">${l.map(({ f, r }) => r ? ligneArchive(r, { note: r.date_stock === j ? `relevé le ${C.dateFr(j)}` : `dernier relevé avant le ${C.dateFr(j)}, ${ecartJours(r.date_stock, j)} jours plus tôt` })
    : `<div class="tile row arch vide"><div class="nom"><span class="num-d">${f.code}</span><div><b>${esc(f.nom)}</b><span class="s">Aucun relevé avant le ${C.dateFr(j)}</span></div></div></div>`).join('')}</div>`;
}
function ligneArchive(r, { note } = {}) {
  const f = fiche(r.depot_code) || { code: r.depot_code, nom: 'Dépôt ' + r.depot_code }, { j, h } = dateHeure(r.cree_le), tot = somme(r.totaux);
  return `<div class="tile row arch" data-id="${r.id}">
    <div class="nom"><span class="num-d">${f.code}</span><div><b>${C.dateFr(r.date_stock)} · ${esc(f.nom)}</b><span class="s">${note ? `<span class="chip">${esc(note)}</span> ` : ''}enregistré le ${j} à ${h}${r.modifie_le ? ' · modifié le ' + dateHeure(r.modifie_le).j : ''}</span></div></div>
    <div class="c2"><b class="num">${C.litresArrondis(tot)} L</b><span class="s">${r.releve_par ? 'relevé par ' + esc(r.releve_par) : 'par ' + esc(r.cree_par_email)}</span></div>
    <div class="c3"><span class="s">${r.commentaire ? esc(r.commentaire) : `${Object.keys(r.valeurs).length} ligne${Object.keys(r.valeurs).length > 1 ? 's' : ''} renseignée${Object.keys(r.valeurs).length > 1 ? 's' : ''}`}</span></div>
    <div class="act"><button class="icon-btn sm mag" data-act="voir" data-id="${r.id}" aria-label="Voir le relevé" title="Voir le relevé">${ic('eye')}</button>
      <button class="icon-btn sm mag" data-act="pdf" data-id="${r.id}" aria-label="Télécharger la fiche PDF" title="Télécharger la fiche PDF">${ic('down')}</button>
      ${S.admin ? `<button class="icon-btn sm mag" data-act="modifier" data-id="${r.id}" aria-label="Modifier le relevé" title="Modifier">${ic('edit')}</button>
      <button class="icon-btn sm mag danger" data-act="supprimer" data-id="${r.id}" aria-label="Supprimer le relevé" title="Supprimer">${ic('trash')}</button>` : ''}</div></div>`;
}
function listeArchives(anim) {
  const box = $('#archList');
  const l = S.releves.filter(r => (S.archDepot === 'tous' || r.depot_code === S.archDepot) && (S.archAnnee === 'tout' || r.date_stock.startsWith(S.archAnnee)));
  if (!l.length) { box.innerHTML = `<div class="empty"><span class="ic">${ic('archive')}</span><h3>Aucun relevé archivé</h3><p>Chaque relevé enregistré apparaîtra ici, avec sa fiche PDF.</p></div>`; return; }
  let mois = '';
  box.innerHTML = l.slice(0, 400).map(r => { const m = r.date_stock.slice(0, 7), t = m !== mois ? `<h3 class="mois">${new Date(r.date_stock + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3>` : ''; mois = m; return t + ligneArchive(r); }).join('')
    + (l.length > 400 ? `<p class="muted">Les 400 relevés les plus récents sont affichés : filtrez par dépôt ou par année.</p>` : '');
  if (anim) $$('.row', box).slice(0, 12).forEach((r, i) => r.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 120 : 380, delay: RM ? 0 : i * 30, easing: EASE, fill: 'backwards' }));
}
/* Fiche d'un relevé en lecture : mêmes sections et lignes que la fiche PDF */
function voirReleve(r) {
  const f = fiche(r.depot_code) || { nom: 'Dépôt ' + r.depot_code }, { j, h } = dateHeure(r.cree_le);
  $('#vLabel').textContent = `Relevé n° ${r.id}`;
  $('#vTitle').textContent = `${f.nom} · stock au ${C.dateFr(r.date_stock)}`;
  $('#vSous').textContent = `Enregistré le ${j} à ${h} par ${r.cree_par_email}${r.releve_par ? `, relevé effectué par ${r.releve_par}` : ''}${r.modifie_le ? `. Modifié le ${dateHeure(r.modifie_le).j} par ${r.modifie_par_email}` : ''}.`;
  const cell = (l, v) => {
    if (l.type === 'camion') return `<td>${esc(v.immat || '')}</td><td class="r num" colspan="2">${C.PRODUITS_CAMION.filter(p => typeof v[p] === 'number').map(p => `${C.PRODUITS[p].court} ${C.litres(v[p])} L`).join(' · ')}</td>`;
    return `<td>${esc(sousLigne(l))}</td><td class="r num">${typeof v.litres === 'number' ? L(v.litres) : ''}</td><td class="r num">${typeof v.prix === 'number' ? C.euros(v.prix) + ' €' : v.jauge ? 'jauge ' + esc(v.jauge) : ''}</td>`;
  };
  $('#vCorps').innerHTML = `${r.commentaire ? `<div class="tile note-ro">${ic('edit')}<div><b>Commentaire</b><span>${esc(r.commentaire)}</span></div></div>` : ''}
    <div class="table-wrap"><table class="g t-voir"><thead><tr><th>Ligne</th><th>Cuve</th><th class="r">Stock</th><th class="r">Prix · jauge</th><th>Observation</th></tr></thead><tbody>
    ${C.sections(r.lignes).map(s => `<tr class="sec"><td colspan="5">${esc(s.titre)}</td></tr>` + s.lignes.map(l => { const v = r.valeurs[l.id] || {}; return `<tr class="${Object.keys(v).length ? '' : 'vide'}"><td><i class="dot" style="background:${couleurLigne(l)}"></i>${esc(nomLigne(l))}</td>${cell(l, v)}<td>${esc(v.obs || '')}</td></tr>`; }).join('')).join('')}
    </tbody></table></div>
    <div class="btn-row" style="justify-content:flex-end">
      ${S.admin ? `<button class="btn ghost sm mag danger" data-act="supprimer" data-id="${r.id}">${ic('trash')}Supprimer</button><button class="btn ghost sm mag" data-act="modifier" data-id="${r.id}">${ic('edit')}Modifier</button>` : ''}
      <button class="btn sm mag" data-act="pdf" data-id="${r.id}">${ic('down')}Fiche PDF</button></div>`;
  ouvrir($('#voirOverlay'));
}
function demanderSuppression(r) {
  const f = fiche(r.depot_code) || { nom: 'Dépôt ' + r.depot_code };
  $('#sTexte').textContent = `Relevé n° ${r.id} de ${f.nom}, stock au ${C.dateFr(r.date_stock)} (${C.litresArrondis(somme(r.totaux))} L). Il disparaîtra des données et des archives.`;
  $('#sOk').dataset.id = r.id; fermerToutes(); ouvrir($('#supprOverlay'));
}
async function supprimer(id) {
  const b = $('#sOk'); b.disabled = true;
  const { error } = await sb.rpc('rs_supprimer_releve', { p_id: id });
  b.disabled = false;
  if (error) { toast(msgErreur(error, 'Suppression impossible : vérifiez votre connexion puis réessayez.'), 'alert'); return; }
  S.releves = S.releves.filter(r => r.id !== id);
  await fermer($('#supprOverlay')); toast('Relevé supprimé · copie conservée dans l\'historique');
  chargerJournal(); renderTab(S.tab);
}

/* =====================================================================
   ONGLET HISTORIQUE
   ===================================================================== */
function renderHistorique() {
  seg($('#histFiltre'), [['tout', 'Tout'], ['releve', 'Relevés'], ['acces', 'Accès et réglages']], S.histFiltre, k => { S.histFiltre = k; fondu([$('#histList')], () => listeHistorique(false)); });
  listeHistorique(false);
}
function decrireJournal(e) {
  const d = e.detail || {}, f = fiche(d.depot), nom = d.depot_nom || (f && f.nom) || (d.depot ? 'dépôt ' + d.depot : '');
  const tot = o => C.ORDRE_PRODUITS.filter(p => o && o[p]).map(p => `${C.PRODUITS[p].court} ${C.litresArrondis(o[p])} L`).join(' · ');
  switch (e.action) {
    case 'releve_enregistre': return { i: 'check', c: '', t: `Relevé enregistré · ${nom}, stock au ${C.dateFr(d.date_stock)}`, p: `Relevé n° ${d.releve_id}`, l: d.totaux && Object.keys(d.totaux).length ? [tot(d.totaux)] : [] };
    case 'releve_modifie': {
      const l = [];
      if (d.date_avant) l.push(`Date : ${C.dateFr(d.date_avant)} → ${C.dateFr(d.date_stock)}`);
      const ids = new Set([...Object.keys(d.avant || {}), ...Object.keys(d.apres || {})]);
      const r = S.releves.find(x => x.id === d.releve_id), lignes = r ? r.lignes : [];
      ids.forEach(id => { const a = (d.avant || {})[id] || {}, b = (d.apres || {})[id] || {}; if (JSON.stringify(a) === JSON.stringify(b)) return;
        const lg = lignes.find(x => x.id === id), lib = lg ? `${nomLigne(lg)}${lg.cuve ? ' · ' + lg.cuve : ''}` : id;
        const fmt = v => Object.entries(v).map(([k, x]) => k === 'litres' ? L(x) : k === 'prix' ? C.euros(x) + ' €' : k === 'obs' ? `« ${x} »` : `${k} ${typeof x === 'number' ? C.litres(x) : x}`).join(', ') || 'vide';
        l.push(`${lib} : ${fmt(a)} → ${fmt(b)}`); });
      if (d.releve_par_avant !== undefined) l.push(`Relevé effectué par : ${d.releve_par_avant || 'vide'} → modifié`);
      if (d.commentaire_avant !== undefined) l.push('Commentaire modifié');
      return { i: 'edit', c: '', t: `Relevé modifié · ${nom}, stock au ${C.dateFr(d.date_stock)}`, p: `Relevé n° ${d.releve_id}`, l: l.slice(0, 20) };
    }
    case 'releve_supprime': return { i: 'trash', c: 'err', t: `Relevé supprimé · ${nom}, stock au ${C.dateFr(d.date_stock)}`, p: `Relevé n° ${d.releve_id} · copie complète conservée`, l: d.copie && d.copie.totaux ? [tot(d.copie.totaux)] : [] };
    case 'frequence_modifiee': return { i: 'clock', c: '', t: `Rythme de relevé · ${(FREQUENCES[d.apres] || {}).libelle || d.apres}`, p: d.avant ? `Avant : ${((FREQUENCES[d.avant] || {}).libelle || d.avant).toLowerCase()}` : '', l: [] };
    case 'acces_ajoute': return { i: 'key', c: 'acces', t: `Accès ajouté · ${d.email || ''}`, p: `Rôle : ${ROLE_L[d.role] || d.role}${d.expire_le ? ` jusqu'au ${dateHeure(d.expire_le).j}` : ''}`, l: [] };
    case 'acces_modifie': return { i: 'key', c: 'acces', t: `Accès modifié · ${d.email || ''}`, p: `${ROLE_L[d.role_avant] || d.role_avant || ''} → ${ROLE_L[d.role] || d.role}${d.expire_le ? ` jusqu'au ${dateHeure(d.expire_le).j}` : ''}`, l: [] };
    case 'acces_retire': return { i: 'key', c: 'acces', t: `Accès retiré · ${d.email || ''}`, p: `Rôle retiré : ${ROLE_L[d.role_avant] || d.role_avant || ''}`, l: [] };
    default: return { i: 'clock', c: '', t: e.action, p: '', l: [] };
  }
}
function listeHistorique(anim) {
  const box = $('#histList');
  const fl = { tout: () => true, releve: e => e.action.startsWith('releve'), acces: e => e.action.startsWith('acces') || e.action === 'frequence_modifiee' }[S.histFiltre];
  const l = S.journal.filter(fl);
  if (!l.length) { box.innerHTML = `<div class="empty"><span class="ic">${ic('clock')}</span><h3>Rien pour le moment</h3><p>Chaque relevé et chaque changement d'accès sera consigné ici, avec sa date et son heure.</p></div>`; return; }
  box.innerHTML = l.map(e => { const x = decrireJournal(e), { j, h } = dateHeure(e.le);
    return `<div class="tile ev"><span class="ico ${x.c}">${ic(x.i)}</span><div><b>${esc(x.t)}</b><p>${esc(x.p)}</p>${x.l.length ? `<ul>${x.l.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <p style="margin-top:6px">par ${esc(e.par_email || 'la base de données (SQL Editor)')}</p></div><time datetime="${esc(e.le)}"><b>${j}</b><br>${h}</time></div>`; }).join('');
  if (anim) $$('.ev', box).slice(0, 12).forEach((r, i) => r.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 120 : 380, delay: RM ? 0 : i * 30, easing: EASE, fill: 'backwards' }));
}

/* =====================================================================
   ACTIONS COMMUNES (délégation)
   ===================================================================== */
async function telechargerPdf(b, fn) {
  b.disabled = true;
  try { RS_PDF.telecharger(await fn()); }
  catch (err) { toast('PDF impossible à créer : vérifiez votre connexion internet puis réessayez', 'alert'); }
  b.disabled = false;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const r = b.dataset.id ? S.releves.find(x => String(x.id) === b.dataset.id) : null;
  switch (b.dataset.act) {
    case 'voir': if (r) voirReleve(r); break;
    case 'modifier': if (r) ouvrirModification(r); break;
    case 'supprimer': if (r) demanderSuppression(r); break;
    case 'pdf': if (r) telechargerPdf(b, () => RS_PDF.releve(fiche(r.depot_code) || { code: r.depot_code, nom: 'Dépôt ' + r.depot_code, court: '', jauge: r.jauge, lignes: r.lignes }, r)); break;
    case 'vierge': { const f = S.edit ? { ...fiche(S.depot), lignes: S.edit.lignes, jauge: S.edit.jauge } : fiche(S.depot); if (f) telechargerPdf(b, () => RS_PDF.vierge([f])); break; }
    case 'vierges': telechargerPdf(b, () => RS_PDF.vierge(S.fiches)); break;
    case 'nouveau': nouveauReleve(); break;
    case 'vers-archives': S.apres = null; go('archives'); break;
    case 'annuler-edit': S.edit = null; S.date = aujourdhui(); chargerBrouillon(); renderReleve(); stagger($('#v-releve')); break;
    case 'vider': S.form = {}; sauverBrouillon(); changerFiche(); toast('Fiche vidée'); break;
  }
});

/* ---------- fenêtres ---------- */
let lastFocus = null;
function ouvrir(ov) { lastFocus = document.activeElement; ov.hidden = false; ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE }); $('.modal', ov).animate([{ opacity: 0, transform: 'translateY(16px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 150 : 480, easing: EASE }); setTimeout(() => { const f = $('input,select,textarea,[data-close]', ov); if (f) f.focus(); }, 60); }
async function fermer(ov) { if (ov.hidden) return; await Promise.all([ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE, fill: 'forwards' }).done, $('.modal', ov).animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 200, easing: EASE, fill: 'forwards' }).done]); ov.hidden = true; ov.getAnimations().forEach(a => a.cancel()); $('.modal', ov).getAnimations().forEach(a => a.cancel()); if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); }
function fermerToutes() { $$('.overlay').filter(o => !o.hidden).forEach(o => { o.hidden = true; o.getAnimations().forEach(a => a.cancel()); }); }
$('#sOk').onclick = () => supprimer(+$('#sOk').dataset.id);
$$('.overlay').forEach(ov => { ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) fermer(ov); }); });
addEventListener('keydown', e => { if (e.key === 'Escape') $$('.overlay').filter(o => !o.hidden).forEach(fermer); });

/* ---------- ticket -> portail_tickets (Administration > Tickets du portail) ---------- */
$('#ticketBtn').onclick = () => ouvrir($('#ticketOverlay'));
$('#ticketForm').onsubmit = async e => {
  e.preventDefault();
  const s = $('#tSubject'), b = $('#tBody'), btn = $('#tSend');
  s.classList.toggle('bad', s.value.trim().length < 3); b.classList.toggle('bad', b.value.trim().length < 5);
  if (s.value.trim().length < 3 || b.value.trim().length < 5) { toast('Indiquez un sujet et un message', 'alert'); return; }
  const f = fiche(S.depot);
  const message = `${b.value.trim()}\n\nOnglet : ${S.tab}${f ? ` · dépôt ${f.code} ${f.nom}` : ''}`;
  btn.disabled = true; btn.textContent = 'Envoi en cours';
  const { error } = await sb.from('portail_tickets').insert({ type: $('#tType').value, sujet: s.value.trim().slice(0, 140), message: message.slice(0, 4000), outil_slug: OUTIL, user_id: S.user.id, auteur_email: S.user.email });
  btn.disabled = false; btn.textContent = 'Envoyer le ticket';
  if (error) { toast('Envoi impossible pour le moment. Vérifiez votre connexion puis réessayez.', 'alert'); return; }
  s.value = ''; b.value = ''; fermer($('#ticketOverlay')); toast('Ticket envoyé à l\'administration Hympyr');
};

/* =====================================================================
   DONNÉES ET CONNEXION
   ===================================================================== */
async function chargerTout() {
  const [f, r, j, q] = await Promise.all([
    sb.from('rs_fiches').select('*').order('ordre'),
    sb.from('rs_releves').select('*').order('date_stock', { ascending: false }).limit(5000),
    sb.from('rs_journal').select('*').order('le', { ascending: false }).limit(500),
    sb.from('rs_parametres').select('valeur').eq('cle', 'frequence').maybeSingle()
  ]);
  if (f.error || r.error) throw f.error || r.error;
  S.fiches = (f.data || []).map(x => ({ code: x.code, nom: x.nom, court: x.court, jauge: x.jauge, lignes: x.lignes }));
  S.releves = r.data || []; S.journal = j.data || []; trier();
  // Table absente (SQL 22 pas encore exécuté) ou valeur inconnue : rythme mensuel.
  S.frequence = !q.error && q.data && FREQUENCES[q.data.valeur] ? q.data.valeur : 'mensuel';
  caleFrequence();
  if (!fiche(S.depot) && S.fiches.length) S.depot = S.fiches[0].code;
}
async function chargerJournal() {
  const j = await sb.from('rs_journal').select('*').order('le', { ascending: false }).limit(500);
  if (!j.error) S.journal = j.data || [];
  if (S.tab === 'historique') listeHistorique(false);
}
const versPortail = (params = {}) => { const u = new URL(PORTAIL_URL); Object.entries(params).forEach(([k, v]) => { if (v) u.searchParams.set(k, v); }); return u.href; };
/* Sans session : direction le portail, qui ramène ici une fois connecté. Anti-boucle de 20 s. */
function allerAuPortail() {
  const k = 'hym.redirection.' + OUTIL; let d = 0;
  try { d = +sessionStorage.getItem(k) || 0; sessionStorage.setItem(k, String(Date.now())); } catch (e) {}
  if (Date.now() - d < 20000) return false;
  location.replace(versPortail({ retour: location.href, outil: OUTIL })); return true;
}
function porte(titre, msg, lien) {
  $('#gate').hidden = false; $('#app').hidden = true; $('#gateSpin').hidden = true;
  $('#gateTitle').textContent = titre; $('#gateMsg').textContent = msg;
  const a = $('#gateBtn'); a.hidden = !lien; if (lien) a.href = lien;
}
async function entrer(session) {
  S.user = session.user; S.email = (session.user.email || '').toLowerCase();
  const { data: role, error } = await sb.rpc('rs_role');
  if (error) { porte('Outil pas encore installé', 'La base de données des relevés de stock n\'est pas encore prête. Exécutez le script 20_releve_stock.sql dans Supabase.', PORTAIL_URL); return; }
  if (!role) { location.replace(versPortail({ outil: OUTIL, refus: '1' })); return; }
  S.role = role; S.admin = role === 'admin'; S.saisie = role === 'admin' || role === 'saisie';
  try { await chargerTout(); }
  catch (e) { porte('Chargement impossible', 'Les relevés n\'ont pas pu être lus. Vérifiez votre connexion puis rechargez la page.', location.href); return; }
  const { data: moi } = await sb.rpc('portail_moi').then(r => r, () => ({ data: null }));
  const m = Array.isArray(moi) ? moi[0] : moi;
  S.nom = (m && m.nom) || '';
  $('#whoName').textContent = S.nom || S.email; $('#whoRole').textContent = ROLE_L[S.role] || S.role;
  chargerBrouillon();
  const gate = $('#gate');
  await gate.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], { duration: RM ? 100 : 320, easing: EASE, fill: 'forwards' }).done;
  gate.hidden = true; $('#app').hidden = false;
  const h = location.hash.replace('#', '');
  S.tab = TABS.some(t => t[0] === h) ? h : (S.saisie ? 'releve' : 'donnees');
  renderNav(); syncNav(); renderTab(S.tab);
  $$('main > .view').forEach(v => v.hidden = v.dataset.view !== S.tab);
  $('.topbar').animate([{ opacity: 0, transform: 'translate(-50%,-14px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 620, easing: EASE });
  $('#ticketBtn').animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 300, easing: EASE, fill: 'backwards' });
  stagger($('#v-' + S.tab));
  if (window.HYM_NOM_OUTIL) $$('[data-nom-outil]').forEach(x => x.textContent = HYM_NOM_OUTIL());
}
(async function boot() {
  syncTheme();
  $('#gateLogo').src = root.dataset.theme === 'dark' ? 'assets/hympyr-energies-clair.svg' : 'assets/hympyr-energies-fonce.svg';
  const hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get('type') === 'recovery' && hp.get('access_token')) { location.replace(PORTAIL_URL + location.hash); return; }
  if (!sb) { porte('Service indisponible', 'Le service de connexion ne répond pas. Vérifiez votre connexion internet puis rechargez la page.', location.href); return; }
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && S.user) { S.user = null; if (!allerAuPortail()) porte('Session fermée', 'Vous êtes déconnecté. Reconnectez-vous au portail Hympyr.', versPortail({ retour: location.href, outil: OUTIL })); } });
  const { data } = await sb.auth.getSession();
  if (!data.session) { if (!allerAuPortail()) porte('Connexion requise', 'Connectez-vous au portail Hympyr : vous reviendrez ici automatiquement.', versPortail({ retour: location.href, outil: OUTIL })); return; }
  await entrer(data.session);
})();
