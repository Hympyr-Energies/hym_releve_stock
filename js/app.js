/* =====================================================================
   Relevés de stock Hympyr Energies · application
   - Connexion unique : la session supabase-js du portail Hympyr (même origine) ; sans session -> portail.
   - Droits : rôle « lecteur », « saisie » ou « admin » sur l'outil releve_stock (portail_acces), lu par rs_role().
     Masquer un bouton n'est pas une protection : la base refuse toute écriture non autorisée (RLS + fonctions).
   - Les contrôles qui font foi sont ceux de la base (rs_normaliser) ; js/config.js les reproduit pour l'aperçu.
   - Un brouillon de saisie est gardé dans ce navigateur (par dépôt et par date) jusqu'à l'enregistrement.
   - Import de l'export ALX (js/alx.js) : il préremplit ces brouillons avec le « Stock mesuré » des cuves
     rattachées ; rien n'est enregistré en base tant que chaque relevé n'est pas validé.
   - Dépôts (onglet Dépôts) : ajout, modification, n° de cuve ALX, suppression ou désactivation, par un
     administrateur, via rs_enregistrer_depot / rs_supprimer_depot / rs_reactiver_depot (script SQL 27).
   ===================================================================== */
'use strict';
const C = window.RS_CONFIG, A = window.RS_ALX, G = window.RS_LOGI;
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
  drop: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
  depot: '<path d="M3.5 20V9.5L12 4l8.5 5.5V20"/><path d="M8 20v-6h8v6M8 17h8"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  dn: '<path d="m6 9 6 6 6-6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  ledger: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M9 3.5v17M12.5 8h3.5M12.5 12h3.5M12.5 16h2"/>',
  euro: '<path d="M17.5 6.5A6.5 6.5 0 1 0 17.5 17.5"/><path d="M4.5 10.5h9M4.5 13.5h9"/>',
  coins: '<ellipse cx="9" cy="7" rx="5.5" ry="2.5"/><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7"/><path d="M9.5 16.5c-.2 0-.3 0-.5 0-3 0-5.5-1.1-5.5-2.5v-3"/><ellipse cx="15" cy="14" rx="5.5" ry="2.5"/><path d="M9.5 14v3.5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V14"/>'
};
const ic = (n, c = 'i') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;

/* ---------- état ---------- */
const isoJour = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const aujourdhui = () => isoJour(new Date());
const S = {
  user: null, email: '', nom: '', role: null, admin: false, saisie: false,
  fiches: [], depots: [], releves: [], journal: [], frequence: 'mensuel', sql27: true, logi: [], sql52: true,
  tab: 'releve', depot: store.get('rs-depot', 1), date: aujourdhui(), form: {}, alx: {}, par: '', commentaire: '', edit: null, apres: null, envoi: false,
  d: { periode: store.get('rs-d-periode', null), depot: store.get('rs-d-depot', 'tous'), vue: store.get('rs-d-vue', 'produit'), prodRea: store.get('rs-d-rea', 'tous'), board: store.get('rs-d-board', 'livraisons'), mois: null, arrete: null },
  reappro: { volume: 30, seuilPct: 20, sql30: false }, camions: [], sql34: true,
  archDepot: 'tous', archAnnee: 'tout', archDate: null, histFiltre: 'tout'
};
const TABS = [['releve', 'Relevé', 'form'], ['donnees', 'Données', 'chart'], ['archives', 'Archives', 'archive'], ['depots', 'Dépôts', 'depot'], ['historique', 'Historique', 'clock']];
const TABS_MOBILE = ['donnees', 'archives', 'releve', 'depots', 'historique'];
const ROLE_L = { admin: 'Administrateur', saisie: 'Saisie des relevés', lecteur: 'Lecture seule' };
/* S.depots : tous les dépôts, y compris désactivés (archives, historique) ; S.fiches : dépôts actifs (saisie, données) */
const fiche = code => S.depots.find(f => f.code === +code) || null;
/* Dépôts à proposer dans les archives : actifs, ou désactivés mais avec des relevés */
const depotsArchives = () => S.depots.filter(f => f.actif || S.releves.some(r => r.depot_code === f.code));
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
function setTheme(next) { const apply = () => { root.dataset.theme = next; store.set('hy-theme', next); syncTheme(); if (S.tab === 'donnees' && S.d.board === 'tendances') renderEvo(); };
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
function msgErreur(e, defaut) { const m = (e && (e.message || e.error_description)) || ''; if (/JWT|session/i.test(m)) return 'Session expirée : rechargez la page pour vous reconnecter.'; if (/Could not find the function|schema cache/i.test(m)) return 'Fonction absente : exécutez le script 27_releve_depots_alx.sql dans Supabase.'; return m && !/fetch|network/i.test(m) ? m : defaut; }
const couleurLigne = l => l.type === 'divers' || l.type === 'camion' ? C.DIVERS.couleur : C.PRODUITS[l.produit].couleur;
const sousLigne = l => {
  if (l.type === 'jumelles') return `${l.capacites.length} cuves de ${l.capacites[0]} m³ reliées · jauge commune${l.alx ? ` · ALX ${l.alx}` : ''}`;
  const cap = l.capacite === null ? 'capacité à compléter' : l.capacite !== undefined ? `${l.capacite} m³` : '';
  return [l.cuve, cap, l.alx ? `ALX ${l.alx}` : ''].filter(Boolean).join(' · ');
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
  else if (tab === 'depots') renderDepots();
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
  S.form = b && b.form ? b.form : {}; S.alx = b && b.alx ? b.alx : {}; S.par = b && b.par != null ? b.par : S.nom; S.commentaire = b && b.commentaire || '';
}
function sauverBrouillon() {
  if (S.edit) return;
  const vide = !Object.values(S.form).some(v => Object.values(v || {}).some(x => String(x ?? '').trim()));
  if (vide && !S.commentaire) store.del(cleBrouillon()); else store.set(cleBrouillon(), { form: S.form, alx: S.alx, par: S.par, commentaire: S.commentaire, le: Date.now() });
}

function renderReleve() {
  const v = $('#v-releve');
  if (S.apres) { renderApres(v); return; }
  const f = fiche(S.depot);
  if (!f || (!f.actif && !S.edit)) { v.innerHTML = `<div class="empty glass panel"><span class="ic">${ic('alert')}</span><h3>Aucun dépôt actif</h3><p>${S.depots.length ? 'Tous les dépôts sont désactivés : un administrateur peut en ajouter ou en réactiver dans l\'onglet Dépôts.' : 'Les fiches des dépôts ne sont pas encore installées : exécutez le script 20_releve_stock.sql dans Supabase.'}</p></div>`; return; }
  const lecture = !S.saisie && !S.edit, ed = S.edit;
  v.innerHTML = `
    <div class="head glass" data-st>
      <div class="txt"><span class="label">${ed ? `Modification · relevé n° ${ed.id}` : 'Nouveau relevé'}</span>
        <h1 style="margin-top:8px">${ed ? `Relevé du ${C.dateFr(ed.date_stock)}` : 'Relevé de stock'}</h1>
        <p>${ed ? `Dépôt de ${esc(f.nom)}. La fiche de ce jour-là est conservée : les lignes ne changent pas, seules les valeurs se corrigent. L'ancienne version reste dans l'historique.` : 'À cette date, il reste combien de litres de chaque produit dans chaque cuve ? Notez le litrage restant, ligne par ligne, comme sur la fiche papier.'}</p></div>
      <div class="btn-row">${!ed && S.saisie ? `<button class="btn sm mag" data-act="import-alx">${ic('upload')}Importer l'export ALX</button>` : ''}<button class="btn ghost sm mag" data-act="vierge">${ic('down')}Fiche vierge (PDF)</button></div>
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
  if (!ed) seg($('#rDepot'), S.fiches.map(x => [x.code, `${x.code} · ${x.court}`, aBrouillonAlx(x.code) ? 'var(--accent)' : '']), S.depot, k => { S.depot = +k; store.set('rs-depot', S.depot); chargerBrouillon(); changerFiche(); });
  $('#rDate').onchange = e => { if (!e.target.value) return; S.date = e.target.value; if (!S.edit) chargerBrouillon(); changerFiche(); };
  $('#rPar').oninput = e => { S.par = e.target.value; sauverBrouillon(); };
  $('#rCom').oninput = e => { S.commentaire = e.target.value; sauverBrouillon(); };
  $('#rSave').onclick = enregistrer;
  $('#rSecs').addEventListener('input', surSaisie);
  $('#rSecs').addEventListener('click', basculerP);
  infoDepot(); majTout();
}
/* Sections de la fiche du dépôt (ou du relevé en cours de modification) */
function sectionsHTML() {
  const lignes = lignesForm(), jauge = jaugeForm(), lecture = !S.saisie && !S.edit, edl = peutEditerLignes();
  return C.sections(lignes).map(s => `<div class="panel glass sec-r" data-st data-sec="${esc(s.titre)}"><div class="sec-t"><h2>${esc(s.titre)}</h2>${s.titre === 'Camions' ? '<span class="s">Immatriculation et litres par produit dans la cuve du camion</span>' : ''}</div>
      <div class="flist">${s.lignes.map(l => ligneForm(l, { jauge, prix: C.aPrix(s.lignes), lecture, edl })).join('')}</div>
      ${edl ? `<button type="button" class="add-l" data-act="ligne-ajouter" data-sec="${esc(s.titre)}">${ic('plus')}<span>Ajouter une ligne${s.titre === 'Camions' ? ' camion' : ''}</span></button>` : ''}</div>`).join('')
    + (edl ? `<button type="button" class="add-l add-p" data-act="ligne-partie" data-st>${ic('plus')}<span>Ajouter une partie à la fiche</span></button>` : '');
}
/* Lignes de la fiche modifiables depuis le Relevé : administrateurs, nouveau relevé (un relevé en modification garde sa fiche du jour). */
const peutEditerLignes = () => S.admin && S.sql27 && !S.edit && !!fiche(S.depot);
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

function ligneForm(l, { jauge, prix, lecture, edl }) {
  const v = S.form[l.id] || {}, dis = lecture ? 'disabled' : '', coul = couleurLigne(l);
  const inp = (champ, ph, cls = '', lib = '') => `<input class="in ${cls}" data-id="${l.id}" data-champ="${champ}" value="${esc(v[champ] ?? '')}" placeholder="${esc(ph)}" ${['litres', 'prix', ...C.PRODUITS_CAMION].includes(champ) ? 'inputmode="decimal" autocomplete="off"' : ''} aria-label="${esc(lib || ph)}" ${dis}>`;
  if (l.type === 'camion') { const enP = estP(v.p); return `<div class="fl cam ${enP ? 'p' : ''}" data-id="${l.id}">
      <div class="fl-p div"><span class="ico">${ic('truck')}</span><div class="fl-t"><b>Camion</b>
        <button type="button" class="cam-p ${enP ? 'on' : ''}" data-camp="${l.id}" aria-pressed="${enP}" ${dis} title="Achat-revente : les litres de ce camion sont comptés dans le dépôt P, pas dans ce dépôt" aria-label="Camion en achat-revente, compté dans le dépôt P"><span class="bx">${ic('check')}</span>Dépôt P</button></div>${edl ? btnEdLigne(l) : ''}</div>
      <label class="fl-f">Immatriculation<span class="u-wrap cb-wrap">${inp('immat', lecture ? '' : 'Choisir…', 'immat', 'Immatriculation du camion')
        .replace('<input ', `<input role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="cbPop" autocomplete="off" spellcheck="false" `)}<em class="cb-ch">${ic('dn')}</em></span></label>
      ${C.PRODUITS_CAMION.map(p => { const pr = C.PRODUITS[p]; return `<label class="fl-f prod" style="--c:${pr.couleur}"><span><i class="dot" style="background:${pr.couleur}"></i>${esc(pr.court)}</span><span class="u-wrap">${inp(p, '0', 'num', `${pr.court}, litres`)}<em>L</em></span></label>`; }).join('')}
      <div class="fl-err" data-err="${l.id}"></div></div>`; }
  const cap = C.capaciteLitres(l), divers = l.type === 'divers';
  return `<div class="fl ${divers ? 'dv' : ''} ${jauge && !divers ? 'j' : ''} ${prix ? 'p' : ''}" data-id="${l.id}" style="--c:${coul}">
    <div class="fl-p ${divers ? 'div' : ''}" ${divers ? '' : `style="background:${coul};color:${estClair(coul) ? '#1D2226' : '#fff'}"`}>
      <div class="fl-t"><b>${esc(nomLigne(l))}</b><span>${esc(sousLigne(l))}</span></div>${edl ? btnEdLigne(l) : ''}</div>
    <label class="fl-f lit">${l.type === 'jumelles' ? `Total des ${l.capacites.length} cuves` : 'Stock restant'}<span class="u-wrap">${inp('litres', cap ? `max ${C.litres(cap)}` : 'litres', 'num big', 'Stock restant en litres')}<em>L</em></span>
      ${cap ? `<span class="jb"><i data-jb="${l.id}"></i></span>` : ''}<span class="fl-info" data-info="${l.id}"></span>${S.alx[l.id] && !S.edit ? `<span class="chip alx" data-alx="${l.id}" title="Valeur reprise du « Stock mesuré » de l'export ALX">${ic('upload')}Export ALX · cuve ${esc(S.alx[l.id].cuve)}</span>` : ''}</label>
    ${jauge && !divers ? `<label class="fl-f">Relevé jauge${inp('jauge', l.note || 'Valeur lue', '', 'Relevé jauge')}</label>` : ''}
    ${prix ? (l.prix ? `<label class="fl-f">Prix facturé<span class="u-wrap">${inp('prix', '0,00', 'num prix-m3', 'Prix facturé en euros par mètre cube')}<em>€/m³</em></span></label>` : '<span class="fl-f vide" aria-hidden="true"></span>') : ''}
    <label class="fl-f obs">Observation${inp('obs', 'Facultatif', '', 'Observation')}</label>
    <div class="fl-err" data-err="${l.id}"></div></div>`;
}
const btnEdLigne = l => `<button type="button" class="fl-ed" data-act="ligne-modifier" data-lid="${esc(l.id)}" aria-label="Modifier la ligne ${esc(nomLigne(l))}" title="Modifier ou retirer la ligne">${ic('edit')}</button>`;
const estClair = h => { const [r, g, b] = h.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255); return .2126 * r + .7152 * g + .0722 * b > .42; };

/* Camion « achat-revente (P) » (11/12/2026) : ses litres sont comptés dans le dépôt P, pas dans le dépôt du relevé */
const estP = x => x === true || x === '1' || x === 'true';
function basculerP(e) {
  const b = e.target.closest('[data-camp]'); if (!b || b.disabled) return;
  const id = b.dataset.camp, f = S.form[id] = S.form[id] || {}, on = !estP(f.p);
  if (on) f.p = '1'; else delete f.p;
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.closest('.fl').classList.toggle('p', on);
  sauverBrouillon(); majLigne(id); majBarre();
  if (on) toast('Camion compté dans le dépôt P (achat-revente), pas dans ce dépôt');
}
function surSaisie(e) {
  const t = e.target.closest('input[data-id]'); if (!t) return;
  const id = t.dataset.id; (S.form[id] = S.form[id] || {})[t.dataset.champ] = t.value;
  if (t.dataset.champ === 'litres' && S.alx[id]) { delete S.alx[id]; const ch = $(`[data-alx="${id}"]`); if (ch) ch.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.then(() => ch.remove(), () => ch.remove()); }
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
  const n = Object.keys(R.valeurs).length, tot = somme(C.totaux(lignes, R.valeurs)), totP = somme(C.totauxP(lignes, R.valeurs));
  const t = $('#rBarTxt'); if (!t) return;
  t.innerHTML = R.erreurs.length ? `<span style="color:var(--err)">${ic('alert')} ${esc(R.erreurs[0].message)}${R.erreurs.length > 1 ? ` (+${R.erreurs.length - 1})` : ''}</span>`
    : n ? `<b>${n}</b> ligne${n > 1 ? 's' : ''} renseignée${n > 1 ? 's' : ''} sur ${lignes.length}${tot ? ` · <b>${C.litresArrondis(tot)} L</b> en cuves et camions` : ''}${totP ? ` · <b>${C.litresArrondis(totP)} L</b> en achat-revente (P)` : ''}` : 'Aucune ligne renseignée';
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
  S.alx = {};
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
/* =====================================================================
   TABLEAUX DE BORD (07/12/2026) : une question de décision par tableau, deux publics.
   Direction : livraisons, dépôts, tendances. Comptabilité : clôture du mois, valeur du stock (Logimatique), consommation interne.
   Navigation : barre latérale d'icônes (ordinateur), panneau défilant (mobile).
   ===================================================================== */
const BOARDS = [
  { k: 'livraisons', g: 'direction', i: 'truck', t: 'Livraisons', q: 'Où livrer le prochain camion ?', p: 'Après le relevé du 30 : les cuves classées de la plus urgente à la moins urgente, et le nombre de camions complets que chacune peut recevoir.' },
  { k: 'depots', g: 'direction', i: 'depot', t: 'Dépôts', q: 'Tous les dépôts ont-ils fait leur relevé ?', p: 'Quel dépôt relancer, et quelles cuves sont basses. Touchez un dépôt pour ne voir que ses cuves.' },
  { k: 'tendances', g: 'direction', i: 'chart', t: 'Tendances', q: 'Comment évoluent nos stocks ?', p: 'La tendance sur plusieurs mois pour anticiper les achats, et ce qui a bougé depuis le relevé précédent.' },
  { k: 'cloture', g: 'compta', i: 'ledger', t: 'Clôture', q: 'Quel stock retenir à la clôture du mois ?', p: 'Stock de fin de mois par dépôt et par produit, en litres, comparé au mois précédent. Exportable pour la comptabilité.' },
  { k: 'valeur', g: 'compta', i: 'coins', t: 'Valeur du stock', q: 'Quelle valeur de stock retenir à la clôture ?', p: 'Stock de Logimatique au prix moyen d\'achat (HT), par dépôt et par produit, rapproché des relevés du même mois : les écarts à justifier avant de retenir la valeur. Exportable.' },
  { k: 'conso', g: 'compta', i: 'euro', t: 'Conso interne', q: 'Combien refacture-t-on en consommation interne ?', p: 'Volume et prix facturés notés sur les fiches, montant refacturé (litres × prix facturé), relevé par relevé. Exportable.' }
];
const GROUPES = [['direction', 'Direction', 'Direction'], ['compta', 'Comptabilité', 'Compta']];
const board = () => BOARDS.find(b => b.k === S.d.board) || BOARDS[0];
function renderDonnees() {
  if (S.d.depot !== 'tous' && !fiche(S.d.depot)) S.d.depot = 'tous';
  if (!BOARDS.some(b => b.k === S.d.board)) S.d.board = 'livraisons';
  renderRail(); renderMenuMobile();
  $$('#v-donnees .board').forEach(b => b.hidden = b.dataset.board !== S.d.board);
  renderHead(); renderBoard(S.d.board);
}
/* Barre latérale : icône seule ; au survol, le fond se déploie, l'icône grossit, le titre apparaît ; fond « magnétique » */
function renderRail() {
  const r = $('#dRail');
  r.innerHTML = GROUPES.map(([g, , court]) => `<div class="rail-g" role="group" aria-label="${esc(court)}"><span class="rail-cap" aria-hidden="true">${esc(court)}</span>
    ${BOARDS.filter(b => b.g === g).map(b => `<button type="button" class="rail-i mag" data-board="${b.k}" aria-label="${esc(b.t)}"><span class="rail-bg"></span><span class="rail-ic">${ic(b.i)}</span><span class="rail-t">${esc(b.t)}</span></button>`).join('')}</div>`).join('');
  // largeur du titre, pour que le fond se déploie exactement jusqu'au bout du texte
  // et gouttière réservée à droite de la barre : le titre déployé ne recouvre jamais le contenu (consigne du 07/12/2026)
  requestAnimationFrame(() => { let max = 0; $$('.rail-i', r).forEach(b => { const w = $('.rail-t', b).scrollWidth; max = Math.max(max, w); b.style.setProperty('--tw', w + 'px'); });
    r.closest('.dash').style.setProperty('--rail-x', max + 'px'); });
  r.onclick = e => { const b = e.target.closest('[data-board]'); if (b) allerBoard(b.dataset.board); };
  majNavBoards();
}
function majNavBoards() {
  $$('#dRail .rail-i').forEach(b => { const on = b.dataset.board === S.d.board; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  const b = board(), grp = GROUPES.find(g => g[0] === b.g)[1];
  $('#dMenuBtn').innerHTML = `<span class="dm-ic">${ic(b.i)}</span><span class="dm-t"><small>${esc(grp)}</small><b>${esc(b.t)}</b></span><span class="dm-ch">Changer${ic('dn')}</span>`;
  $$('#dSheet .sh-i').forEach(x => { const on = x.dataset.board === S.d.board; x.classList.toggle('on', on); x.setAttribute('aria-current', on ? 'page' : 'false'); });
}
/* Mobile : bouton du tableau en cours, qui ouvre un panneau défilant depuis le bas */
function renderMenuMobile() {
  const sh = $('#dSheet');
  sh.innerHTML = `<div class="sh-h"><span class="sh-grip" aria-hidden="true"></span><b>Tableaux de bord</b><button type="button" class="icon-btn sm" data-sh-close aria-label="Fermer">${ic('x')}</button></div>
    <div class="sh-l">${GROUPES.map(([g, lib]) => `<div class="sh-g"><span class="sh-cap">${esc(lib)}</span>${BOARDS.filter(b => b.g === g).map(b => `<button type="button" class="sh-i tile" data-board="${b.k}"><span class="dm-ic">${ic(b.i)}</span><span><b>${esc(b.t)}</b><small>${esc(b.q)}</small></span>${ic('check', 'i sh-ok')}</button>`).join('')}</div>`).join('')}</div>`;
  sh.onclick = e => { if (e.target.closest('[data-sh-close]')) { fermerSheet(); return; } const b = e.target.closest('[data-board]'); if (b) allerBoard(b.dataset.board); };
  $('#dSheetOv').onclick = fermerSheet;
  $('#dMenuBtn').onclick = ouvrirSheet;
  majNavBoards();
}
function ouvrirSheet() {
  const sh = $('#dSheet'), ov = $('#dSheetOv'); if (!sh.hidden) return;
  lastFocus = document.activeElement; ov.hidden = false; sh.hidden = false; root.classList.add('sheet-open'); $('#dMenuBtn').setAttribute('aria-expanded', 'true');
  ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE });
  sh.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: RM ? 120 : 460, easing: EASE });
  const on = $('.sh-i.on', sh); if (on) on.scrollIntoView({ block: 'nearest' });
  setTimeout(() => (on || $('.sh-i', sh)).focus({ preventScroll: true }), 80);
}
function fermerSheet() {
  const sh = $('#dSheet'), ov = $('#dSheetOv'); if (sh.hidden) return;
  root.classList.remove('sheet-open'); $('#dMenuBtn').setAttribute('aria-expanded', 'false');
  ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: EASE, fill: 'forwards' }).finished.then(() => { ov.hidden = true; ov.getAnimations().forEach(a => a.cancel()); }, () => {});
  sh.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: RM ? 100 : 300, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.then(() => { sh.hidden = true; sh.getAnimations().forEach(a => a.cancel()); }, () => {});
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#dSheet').hidden) { e.stopPropagation(); fermerSheet(); } }, true);
function renderHead() {
  const b = board(), grp = GROUPES.find(g => g[0] === b.g)[1];
  $('#dHeadLabel').textContent = `Tableau de bord · ${grp}`; $('#dHeadTitre').textContent = b.q; $('#dHeadSous').textContent = b.p;
}
/* Changement de tableau : l'ancien s'efface, le nouveau arrive en cascade ; des clics rapprochés n'appliquent que le dernier. */
let boardJob = 0;
function allerBoard(k) {
  if (!BOARDS.some(b => b.k === k)) return;
  const avant = S.d.board; fermerSheet();
  if (k === avant) return;
  S.d.board = k; store.set('rs-d-board', k); majNavBoards();
  const job = ++boardJob, anc = $(`#v-donnees .board[data-board="${avant}"]`), neu = $(`#v-donnees .board[data-board="${k}"]`), head = $('#dHead');
  const montrer = () => {
    if (job !== boardJob) return;
    $$('#v-donnees .board').forEach(b => { b.getAnimations().forEach(a => a.cancel()); b.hidden = b !== neu; });
    head.getAnimations().forEach(a => a.cancel());
    renderHead(); renderBoard(k);
    if (!RM) head.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE });
    stagger(neu);
    const v = $('#v-donnees').getBoundingClientRect().top + scrollY - 100; if (scrollY > v + 40) scrollTo({ top: Math.max(0, v), behavior: RM ? 'auto' : 'smooth' });
  };
  if (RM || !anc || anc.hidden) { montrer(); return; }
  Promise.all([anc, head].map(e => e.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px)' }], { duration: 170, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {}))).then(montrer);
}
function renderBoard(k) {
  if (k === 'livraisons') renderReappro();
  else if (k === 'depots') { renderFrequence(); renderEtat(); renderRemplissage(); }
  else if (k === 'tendances') renderTendances();
  else if (k === 'cloture') renderCloture();
  else if (k === 'valeur') renderValeur();
  else if (k === 'conso') renderConso();
}
/* Fondu doux : les blocs s'effacent, se mettent à jour, puis reviennent en cascade (aucun changement brutal) */
function fondu(els, maj) {
  els = els.filter(e => e && e.offsetParent !== null);
  if (RM || !els.length) { maj(); return; }
  Promise.all(els.map(e => { e.getAnimations().forEach(a => a.cancel()); return e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {}); }))
    .then(() => { maj(); els.forEach((e, i) => { e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 50, easing: EASE, fill: 'backwards' }); }); });
}
let fonduJob = 0;
/* Mise à jour douce du tableau affiché après un filtre (dépôt, période) */
function renderDonneesCorps(doux) {
  const k = S.d.board, blocs = { depots: ['#dEtat', '#dRemp', '#dRempSous'], tendances: ['#dVar', '#dVarSous'], conso: ['#dConso', '#dConsoKpi', '#dConsoSous'] }[k];
  if (!blocs) { renderBoard(k); return; }
  const maj = () => { if (k === 'depots') { renderEtat(); renderRemplissage(); } else if (k === 'tendances') { renderEvo(); renderVariations(); } else renderConsoCorps(); };
  if (!doux) { maj(); return; }
  if (k === 'tendances') renderEvo();
  const j = ++fonduJob; fondu(blocs.map(s => $(s)), () => { if (j === fonduJob) { if (k === 'tendances') renderVariations(); else maj(); } });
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
const moisCloture = iso => C.moisCloture(iso);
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
    tip: { backgroundColor: dark ? '#0d1f17' : '#073D27', titleFont: { family: "'Poppins', system-ui, sans-serif", weight: '600' }, bodyFont: { family: "'Poppins', system-ui, sans-serif" }, padding: 12, cornerRadius: 12 } };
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
    return C.ORDRE_PRODUITS.filter(p => points.some(x => x.tot[p])).map(p => ({ label: C.PRODUITS[p].nom, couleur: C.PRODUITS[p].couleur, tirets: p === 'GNRXTL' || p === 'GOXTL',
      pts: points.map(x => ({ t: ms(x.d), y: x.tot[p] || 0, note: `${x.dep.length} dépôt${x.dep.length > 1 ? 's' : ''} : ${x.dep.join(', ')}` })) }));
  }
  const rs = relevesDe(S.d.depot).filter(dansFen).reverse();
  if (S.d.vue === 'cuve') {
    const f = fiche(S.d.depot);
    return f.lignes.filter(l => l.type === 'cuve' || l.type === 'jumelles').map((l, i) => ({ label: `${nomLigne(l)}${l.cuve ? ' · ' + l.cuve : ''}`, couleur: C.PRODUITS[l.produit].couleur, tirets: i % 2 === 1,
      pts: rs.filter(r => r.valeurs[l.id] && typeof r.valeurs[l.id].litres === 'number').map(r => ({ t: ms(r.date_stock), y: r.valeurs[l.id].litres, r })) })).filter(s => s.pts.length);
  }
  return C.ORDRE_PRODUITS.filter(p => rs.some(r => (r.totaux || {})[p])).map(p => ({ label: C.PRODUITS[p].nom, couleur: C.PRODUITS[p].couleur, tirets: p === 'GNRXTL' || p === 'GOXTL',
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
      plugins: { legend: { display: true, position: 'bottom', labels: { color: T.txt, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 18, font: { family: "'Poppins', system-ui, sans-serif", size: 12 } } },
        tooltip: { ...T.tip, callbacks: { title: it => new Date(it[0].parsed.x).toLocaleDateString('fr-FR'), label: c => ` ${c.dataset.label} : ${C.litresArrondis(c.parsed.y * 1000)} L`, afterBody: it => { const n = it[0].raw.note; return n ? [n] : []; } } } },
      scales: { x: { type: 'linear', min: t0, max: t1, grid: { display: false }, ticks: { color: T.txt, font: { family: "'Poppins', system-ui, sans-serif", size: 12 }, maxTicksLimit: 8, maxRotation: 0, callback: v => dateCourte(v, an) } },
        y: { beginAtZero: true, grid: { color: T.grid }, border: { display: false }, ticks: { color: T.txt, font: { family: "'Poppins', system-ui, sans-serif", size: 12 }, callback: v => C.m3(v * 1000) + ' m³' } } } } };
  if (chEvo) { chEvo.data = cfg.data; chEvo.options = cfg.options; chEvo.update(); } else chEvo = new Chart($('#chartEvo'), cfg);
}
function barreRemp(x) {
  const l = x.ligne, coul = C.PRODUITS[l.produit].couleur, p = x.taux === null ? 0 : Math.min(1, x.taux);
  return `<div class="remp-l"><div class="remp-t"><span><i class="dot" style="background:${coul}"></i>${esc(nomLigne(l))}${l.cuve ? ` · ${esc(l.cuve)}` : ''}${l.type === 'jumelles' ? ' · cuves reliées' : ''}</span>
    <b>${x.litres === null ? '<span class="s">non relevé</span>' : x.capacite ? Math.round(x.taux * 100) + ' %' : C.litresArrondis(x.litres) + ' L'}</b></div>
    <span class="jb"><i class="${p > 0 && p < .15 ? 'bas' : ''}" style="width:${(p * 100).toFixed(1)}%;background:${coul}"></i></span>
    <span class="s">${x.litres === null ? '' : `${C.litresArrondis(x.litres)} L`}${x.capacite ? ` sur ${C.m3(x.capacite)} m³` : ' · capacité à compléter'}</span></div>`;
}
/* Remplissage : un volet dépliable par dépôt (demande de Quentin, 07/12/2026). L'en-tête résume le dépôt même replié :
   taux global (litres ÷ capacité des cuves relevées), cuves sous 15 %, date du relevé. Volets ouverts retenus sur l'appareil. */
const REMP_BAS = .15;
function resumeRemp(rows) {
  const ok = rows.filter(x => x.litres !== null && x.capacite);
  const lit = ok.reduce((a, x) => a + x.litres, 0), cap = ok.reduce((a, x) => a + x.capacite, 0);
  return { taux: cap ? lit / cap : null, bas: rows.filter(x => x.taux !== null && x.taux < REMP_BAS).length, n: rows.length };
}
function renderRemplissage() {
  const deps = S.d.depot === 'tous' ? S.fiches : [fiche(S.d.depot)], seul = deps.length === 1;
  const ouverts = new Set(store.get('rs-d-remp', []));
  const blocs = deps.map(f => {
    const r = relevesDe(f.code)[0]; if (!r) return '';
    const rows = C.remplissage(r.lignes, r.valeurs), m = resumeRemp(rows), corps = `<div class="remp-g">${rows.map(barreRemp).join('')}</div>`;
    if (seul) return `<div class="remp-d">${corps}</div>`;
    const on = ouverts.has(f.code), pc = m.taux === null ? null : Math.round(m.taux * 100);
    return `<div class="remp-acc ${on ? 'on' : ''}" data-code="${f.code}">
      <button type="button" class="remp-h" aria-expanded="${on}" aria-controls="rempB${f.code}">
        <span class="remp-ch">${ic('dn')}</span>
        <span class="remp-n"><b>${esc(f.nom)}</b><span class="s">relevé du ${C.dateFr(r.date_stock)} · ${m.n} cuve${m.n > 1 ? 's' : ''}</span></span>
        ${m.bas ? `<span class="remp-chip bas">${m.bas} sous 15 %</span>` : `<span class="remp-chip ok">aucune sous 15 %</span>`}
        <span class="remp-m"><span class="jb"><i class="${m.taux !== null && m.taux < REMP_BAS ? 'bas' : ''}" style="width:${pc === null ? 0 : Math.min(100, pc)}%"></i></span><b>${pc === null ? '—' : pc + ' %'}</b></span>
      </button>
      <div class="remp-b" id="rempB${f.code}" role="region" aria-label="Cuves de ${esc(f.nom)}"><div class="remp-bi">${corps}</div></div></div>`;
  }).join('');
  const r0 = seul ? relevesDe(deps[0].code)[0] : null;
  $('#dRempSous').textContent = seul ? (r0 ? `Relevé du ${C.dateFr(r0.date_stock)}. Rouge sous 15 %.` : '') : 'Au dernier relevé de chaque dépôt. Dépliez un dépôt pour voir ses cuves ; rouge sous 15 %.';
  const box = $('#dRemp');
  box.innerHTML = blocs || `<div class="empty"><span class="ic">${ic('drop')}</span><h3>Aucun relevé</h3><p>Le remplissage de chaque cuve apparaît dès le premier relevé du dépôt.</p></div>`;
  const tout = $('#dRempTout'); tout.hidden = !$('.remp-acc', box);
  const majTout = () => { const n = $$('.remp-acc', box), o = n.filter(x => x.classList.contains('on')).length; tout.textContent = n.length && o === n.length ? 'Tout replier' : 'Tout déplier'; };
  const basculer = (acc, on) => { acc.classList.toggle('on', on); $('.remp-h', acc).setAttribute('aria-expanded', on); };
  const sauver = () => store.set('rs-d-remp', $$('.remp-acc.on', box).map(x => +x.dataset.code));
  box.onclick = e => { const h = e.target.closest('.remp-h'); if (!h) return; const acc = h.closest('.remp-acc'); basculer(acc, !acc.classList.contains('on')); sauver(); majTout(); };
  tout.onclick = () => { const n = $$('.remp-acc', box), on = n.some(x => !x.classList.contains('on')); n.forEach(x => basculer(x, on)); sauver(); majTout(); };
  majTout();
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
/* ---------- Tendances : filtres partagés (période, dépôt, angle) ---------- */
function renderTendances() {
  seg($('#dPeriode'), PERIODES.map(p => [p[0], p[1]]), S.d.periode, k => { S.d.periode = k; store.set('rs-d-periode', k); renderEvo(); });
  seg($('#dDepot'), [['tous', 'Tous'], ...S.fiches.map(f => [f.code, f.court])], S.d.depot, k => { S.d.depot = k === 'tous' ? 'tous' : +k; store.set('rs-d-depot', S.d.depot); majVues(); renderDonneesCorps(true); });
  majVues(); renderEvo(); renderVariations();
}
function majVues() {
  const vues = S.d.depot === 'tous' ? [['produit', 'Par produit'], ['depot', 'Par dépôt']] : [['produit', 'Par produit'], ['cuve', 'Par cuve']];
  if (!vues.some(v => v[0] === S.d.vue)) S.d.vue = 'produit';
  seg($('#dVue'), vues, S.d.vue, k => { S.d.vue = k; store.set('rs-d-vue', k); renderEvo(); });
}

/* ---------- Comptabilité : téléchargement CSV ---------- */
function telecharger(nom, texte) {
  const url = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`${nom} téléchargé`, 'down');
}
const kpi = (lib, val, sous, cls = '') => `<div class="kpi tile ${cls}"><span class="s">${esc(lib)}</span><b>${val}</b>${sous ? `<span class="s">${sous}</span>` : ''}</div>`;
const capit = t => t.charAt(0).toUpperCase() + t.slice(1);
const deltaHTML = d => d === null ? '<span class="s">—</span>' : `<span class="delta ${d > 0 ? 'up' : d < 0 ? 'down' : 'eq'}">${d > 0 ? '+' : d < 0 ? '−' : ''}${C.litresArrondis(Math.abs(d))} L</span>`;

/* ---------- Comptabilité : stock de clôture du mois ---------- */
function renderCloture() {
  const mois = C.moisDisponibles(S.releves), sel = $('#dClotMois');
  sel.closest('.btn-row').hidden = !mois.length;
  if (!mois.length) { $('#dClotTitre').textContent = 'Stock de clôture'; $('#dClotSous').textContent = ''; $('#dClotEtat').innerHTML = $('#dClotKpi').innerHTML = '';
    $('#dClot').innerHTML = `<div class="empty"><span class="ic">${ic('ledger')}</span><h3>Aucune clôture</h3><p>Le stock de clôture apparaît dès le premier relevé de fin de mois.</p></div>`; return; }
  if (!mois.includes(S.d.mois)) S.d.mois = mois[0];
  sel.innerHTML = mois.map(k => `<option value="${k}" ${k === S.d.mois ? 'selected' : ''}>${esc(capit(C.libelleMois(k)))}</option>`).join('');
  sel.onchange = () => { S.d.mois = +sel.value; const j = ++fonduJob; fondu(['#dClot', '#dClotKpi', '#dClotEtat', '#dClotSous', '#dClotTitre'].map(x => $(x)), () => { if (j === fonduJob) renderClotureCorps(); }); };
  $('#dClotCsv').onclick = exporterCloture;
  renderClotureCorps();
}
function donneesCloture() {
  const c = C.cloture(S.fiches, S.releves, S.d.mois), p = C.cloture(S.fiches, S.releves, S.d.mois - 1);
  const prods = C.ORDRE_PRODUITS.filter(x => c.totaux[x] || p.totaux[x]);
  return { c, p, prods, avecP: p.lignes.some(l => l.releve) };
}
function renderClotureCorps() {
  const { c, p, prods, avecP } = donneesCloture(), nom = capit(C.libelleMois(S.d.mois)), nOk = c.lignes.length - c.manquants.length;
  $('#dClotTitre').textContent = `Stock de clôture · ${nom}`;
  $('#dClotSous').textContent = 'En litres, cuves et camions compris. Pour chaque dépôt : le relevé qui compte pour ce mois (fait entre le 26 et le 5 du mois suivant), le plus récent s\'il y en a plusieurs.';
  $('#dClotEtat').innerHTML = c.complet
    ? `<div class="tile note-ok">${ic('check')}<div><b>Clôture complète</b><span>Les ${c.lignes.length} dépôts actifs ont un relevé pour ${esc(C.libelleMois(S.d.mois))}.</span></div></div>`
    : `<div class="tile note-ro">${ic('alert')}<div><b>Clôture incomplète : ${c.manquants.length} dépôt${c.manquants.length > 1 ? 's' : ''} sans relevé</b><span>${esc(c.manquants.map(f => f.nom).join(', '))}. Leur stock n'est pas compté dans le total : à relever avant de retenir ce chiffre.</span></div></div>`;
  const dTot = avecP ? c.total - p.total : null;
  $('#dClotKpi').innerHTML = kpi('Stock total à la clôture', `${C.litresArrondis(c.total)} L`, `soit ${C.m3(c.total)} m³`)
    + kpi(`Variation depuis ${C.libelleMois(S.d.mois - 1)}`, avecP ? `${dTot > 0 ? '+' : dTot < 0 ? '−' : ''}${C.litresArrondis(Math.abs(dTot))} L` : '—', avecP && p.total ? `${dTot >= 0 ? '+' : '−'}${Math.abs(dTot / p.total * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : 'pas de clôture précédente', avecP ? (dTot < 0 ? 'down' : dTot > 0 ? 'up' : '') : '')
    + kpi('Dépôts relevés', `${nOk} / ${c.lignes.length}`, c.complet ? 'clôture complète' : 'clôture incomplète', c.complet ? 'ok' : 'warn');
  if (!prods.length) { $('#dClot').innerHTML = `<p class="muted" style="padding:8px 4px">Aucun stock relevé pour ce mois.</p>`; return; }
  const th = prods.map(x => `<th class="r"><i class="dot" style="background:${C.PRODUITS[x].couleur}"></i>${esc(C.PRODUITS[x].court)}</th>`).join('');
  const lp = code => (p.lignes.find(l => l.fiche.code === code) || {});
  $('#dClot').innerHTML = `<table class="g t-clot"><thead><tr><th>Dépôt</th>${th}<th class="r">Total</th><th class="r">Variation</th></tr></thead><tbody>
    ${c.lignes.map(l => { const pr = lp(l.fiche.code); return `<tr class="${l.releve ? '' : 'manq'}"><td><b>${esc(l.fiche.court)}</b><span class="s">${l.releve ? 'relevé du ' + C.dateFr(l.releve.date_stock) : 'aucun relevé pour ce mois'}</span></td>
      ${prods.map(x => `<td class="r num">${l.releve ? (l.totaux[x] ? C.litresArrondis(l.totaux[x]) : '<span class="s">—</span>') : ''}</td>`).join('')}
      <td class="r num"><b>${l.releve ? C.litresArrondis(l.total) : '—'}</b></td><td class="r num">${l.releve && pr.releve ? deltaHTML(l.total - pr.total) : '<span class="s">—</span>'}</td></tr>`; }).join('')}</tbody>
    <tfoot><tr><td><b>Total</b><span class="s">${nOk} dépôt${nOk > 1 ? 's' : ''}</span></td>${prods.map(x => `<td class="r num"><b>${C.litresArrondis(c.totaux[x] || 0)}</b>${avecP ? deltaHTML((c.totaux[x] || 0) - (p.totaux[x] || 0)) : ''}</td>`).join('')}
      <td class="r num"><b>${C.litresArrondis(c.total)}</b></td><td class="r num">${deltaHTML(dTot)}</td></tr></tfoot></table>`;
}
function exporterCloture() {
  const { c, p, prods, avecP } = donneesCloture(), k = S.d.mois, mm = String(((k % 12) + 12) % 12 + 1).padStart(2, '0'), an = Math.floor(k / 12);
  const lp = code => (p.lignes.find(l => l.fiche.code === code) || {});
  const rows = [[`Stock de clôture ${C.libelleMois(k)} (litres, cuves et camions)`], [c.complet ? 'Clôture complète' : `Clôture incomplète : sans relevé ${c.manquants.map(f => f.nom).join(', ')}`], [],
    ['N° dépôt', 'Dépôt', 'Date du relevé', ...prods.map(x => C.PRODUITS[x].nom), 'Total (L)', `Variation depuis ${C.libelleMois(k - 1)} (L)`],
    ...c.lignes.map(l => [l.fiche.code, l.fiche.nom, l.releve ? C.dateFr(l.releve.date_stock) : 'aucun relevé', ...prods.map(x => l.releve && l.totaux[x] ? Math.round(l.totaux[x]) : null), l.releve ? Math.round(l.total) : null, l.releve && lp(l.fiche.code).releve ? Math.round(l.total - lp(l.fiche.code).total) : null]),
    ['', 'Total', '', ...prods.map(x => Math.round(c.totaux[x] || 0)), Math.round(c.total), avecP ? Math.round(c.total - p.total) : null]];
  telecharger(`cloture_stock_${an}-${mm}.csv`, C.csv(rows));
}

/* ---------- Comptabilité : valeur du stock (export Logimatique, 11/12/2026) ----------
   Décision : quelle valeur de stock retenir à la clôture, et quels écarts justifier avant (DAF, comptabilité).
   Source de la valeur : Logimatique (prix moyen d'achat, CMUP). Les relevés donnent les litres comptés. */
/* Unités de Logimatique, sans arrondi (demande de Quentin, 11/12/2026) : quantités en m³ à 3 décimales (0,001 m³ reste 0,001),
   prix moyen en €/m³ à 3 décimales. Les relevés (en litres) sont convertis en m³ pour la comparaison. */
const F3 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const M3 = l => F3.format(l / 1000), PM3 = v => F3.format(v) + ' €/m³';
const dM3 = l => l === null ? '<span class="s">—</span>' : `<span class="delta ${l > 0 ? 'up' : l < 0 ? 'down' : 'eq'}">${l > 0 ? '+' : l < 0 ? '−' : ''}${M3(Math.abs(l))} m³</span>`;
const arretesLogi = () => [...new Set(S.logi.map(x => x.arrete_le))].sort().reverse();
const nomDepotLogi = d => { const f = S.depots.find(x => String(x.code).toUpperCase() === d); return d === G.DEPOT_P ? 'Achat-revente (P)' : f ? f.court || f.nom : 'Dépôt ' + d; };
function renderValeur() {
  const arr = arretesLogi(), sel = $('#dValArr'), imp = $('#dValImp');
  imp.hidden = !S.admin; imp.disabled = !S.sql52; imp.onclick = ouvrirLogi;
  sel.closest('label').hidden = !arr.length; $('#dValCsv').hidden = !arr.length; $('#dValAj').hidden = true;
  if (!arr.length) {
    $('#dValTitre').textContent = 'Valeur du stock'; $('#dValSous').textContent = ''; $('#dValEtat').innerHTML = $('#dValKpi').innerHTML = '';
    $('#dVal').innerHTML = `<div class="empty"><span class="ic">${ic('coins')}</span><h3>${S.sql52 ? 'Aucun stock Logimatique importé' : 'Script SQL 52 à exécuter'}</h3><p>${S.sql52
      ? `La valeur du stock vient de Logimatique (prix moyen d'achat). ${S.admin ? 'Importez l\'export de stock de chaque dépôt (CSV) avec le bouton ci-dessus.' : 'Un administrateur de l\'outil importe l\'export de stock de chaque dépôt.'}`
      : 'Le stock Logimatique s\'enregistre après l\'exécution de 52_releve_logimatique.sql dans Supabase.'}</p></div>`;
    return;
  }
  if (!arr.includes(S.d.arrete)) S.d.arrete = arr[0];
  sel.innerHTML = arr.map(a => `<option value="${a}" ${a === S.d.arrete ? 'selected' : ''}>Arrêté au ${C.dateFr(a)}</option>`).join('');
  sel.onchange = () => { S.d.arrete = sel.value; const j = ++fonduJob; fondu(['#dVal', '#dValKpi', '#dValEtat', '#dValSous', '#dValTitre'].map(x => $(x)), () => { if (j === fonduJob) renderValeurCorps(); }); };
  $('#dValCsv').onclick = exporterValeur;
  $('#dValAj').hidden = !S.admin; $('#dValAj').onclick = () => ouvrirLigneLogi(null);
  $('#dVal').onclick = e => { const b = e.target.closest('[data-vl]'); if (b) ouvrirLigneLogi(b.dataset.vl); };
  renderValeurCorps();
}
function donneesValeur() {
  const a = S.d.arrete, k = C.moisCloture(a);
  return { a, k, res: G.rapprocher(S.logi.filter(x => x.arrete_le === a).map(x => ({ ...x, m3: +x.m3, prix_m3: x.prix_m3 === null ? null : +x.prix_m3, total_ht: x.total_ht === null ? null : +x.total_ht })),
    C.cloture(S.fiches, S.releves, k), C.ORDRE_PRODUITS) };
}
const libProduitLogi = r => r.seul ? (C.PRODUITS[r.produit] || {}).nom || r.produit : r.libelle;
function renderValeurCorps() {
  const { a, k, res } = donneesValeur(), eur = v => C.euros(Math.round(v * 100) / 100) + ' €';
  $('#dValTitre').textContent = `Valeur du stock · arrêté au ${C.dateFr(a)}`;
  $('#dValSous').textContent = `Quantités et prix moyen d'achat (HT) de Logimatique, rapprochés des relevés de clôture de ${C.libelleMois(k)} (cuves et camions). Écart = relevé − Logimatique.`;
  const notes = [];
  if (res.depotP) {
    // P devrait être à 0, sauf camions achat-revente (cochés dans les relevés) et consommation interne pas encore refacturée
    const P = res.depotP, cam = P.rows.reduce((s, r) => s + (r.connu ? r.releve || 0 : 0), 0), reste = P.litres - cam;
    const autres = P.rows.filter(r => !r.connu && !r.seul && r.litres).map(r => `${r.produit} ${M3(r.litres)} m³`);
    notes.push(`<div class="tile ${reste ? 'note-ro' : 'note-ok'}">${ic(reste ? 'alert' : 'check')}<div><b>Achat-revente (P) : ${M3(P.litres)} m³ pour ${eur(P.valeur)}${cam ? `, dont ${M3(cam)} m³ en camions achat-revente` : ''}</b><span>${reste
      ? `Reste ${M3(reste)} m³ à justifier${autres.length ? ` (${esc(autres.join(', '))} : consommation interne pas encore refacturée ?)` : ''}. Un camion chargé en achat-revente se coche « Dépôt P » dans la partie Camions du relevé.`
      : 'Tout le stock P est expliqué par les camions cochés « Dépôt P » dans les relevés.'}</span></div></div>`);
  }
  const ids = res.depotsIdentiques, tous = res.identique;
  if (ids.length) notes.push(`<div class="tile note-ro">${ic('alert')}<div><b>${tous ? 'Quantités identiques aux relevés : écarts non mesurables' : `Écarts non mesurables pour ${ids.length} dépôt${ids.length > 1 ? 's' : ''} sur ${res.depots.filter(d => d.ecart !== null && d.depot !== G.DEPOT_P).length} : ${esc(ids.map(nomDepotLogi).join(', '))}`}</b><span>Quantités égales au relevé au litre près : l'export a été fait après la saisie de l'inventaire dans Logimatique. La valeur est utilisable ; pour mesurer les écarts, il faut le stock avant inventaire ou les écritures d'écart.</span></div></div>`);
  const neg = res.depots.flatMap(d => d.rows.filter(r => r.litres < 0).map(r => `${nomDepotLogi(d.depot)} · ${r.libelle}`));
  if (neg.length) notes.push(`<div class="tile note-ro">${ic('alert')}<div><b>Quantité négative dans Logimatique</b><span>${esc(neg.join(', '))} : à corriger dans Logimatique.</span></div></div>`);
  $('#dValEtat').innerHTML = notes.join('');
  const nEc = res.depots.filter(d => d.ecart !== null).length;
  $('#dValKpi').innerHTML = kpi('Valeur du stock HT', eur(res.valeur), `${res.depots.length} dépôt${res.depots.length > 1 ? 's' : ''} importé${res.depots.length > 1 ? 's' : ''}`)
    + kpi('Stock Logimatique', `${M3(res.litres)} m³`, res.litres ? `prix moyen ${PM3(res.valeur / res.litres * 1000)}` : '')
    + kpi('Écart relevé − Logimatique', res.ecart === null ? '—' : `${res.ecart > 0 ? '+' : res.ecart < 0 ? '−' : ''}${M3(Math.abs(res.ecart))} m³`,
      res.ecart === null ? `aucun relevé de ${C.libelleMois(k)}` : `${nEc} dépôt${nEc > 1 ? 's' : ''} rapproché${nEc > 1 ? 's' : ''}`, res.ecart === null ? '' : res.ecart ? 'warn' : 'ok');
  const ed = S.admin && S.sql52, marque = r => r.ajoute ? '<span class="chip mod" title="Ligne ajoutée dans l\'outil">ajoutée</span>'
    : r.modifie ? `<span class="chip mod" title="${esc(`Import Logimatique : ${M3(r.m3_import * 1000)} m³ à ${PM3(+r.prix_import)}`)}">modifiée</span>` : '';
  const crayon = (r, d) => ed && !r.seul ? `<button type="button" class="icon-btn sm mag vl-ed" data-vl="${esc(d.depot)}|${esc(r.produit)}" aria-label="Modifier ${esc(r.produit)} · ${esc(nomDepotLogi(d.depot))}" title="Modifier ou retirer la ligne">${ic('edit')}</button>` : '';
  const ligne = (r, d) => `<tr class="${r.litres < 0 ? 'neg' : ''}"><td><span class="vl-p">${crayon(r, d)}<span class="vl-c">${r.seul ? '' : `<span class="code-l">${esc(r.produit)}</span>`}</span><span class="vl-t"><span class="vl-l">${esc(libProduitLogi(r))}</span>${marque(r)}${r.seul ? '<span class="s">relevé seulement, sans code Logimatique</span>' : !r.connu && r.designation && r.designation !== r.libelle ? `<span class="s">${esc(r.designation)}</span>` : ''}</span></span></td>
    <td class="r num">${r.litres === null ? '<span class="s">—</span>' : M3(r.litres)}</td><td class="r num">${r.releve === null ? '<span class="s">—</span>' : M3(r.releve)}</td>
    <td class="r num">${dM3(r.ecart)}</td><td class="r num">${r.prix_m3 === null || r.prix_m3 === undefined ? '' : PM3(r.prix_m3)}</td>
    <td class="r num">${r.valeur === null ? '<span class="s">—</span>' : '<b>' + C.euros(r.valeur) + ' €</b>'}</td></tr>`;
  $('#dVal').innerHTML = `<table class="g t-val"><thead><tr><th>Produit</th><th class="r">Logimatique (m³)</th><th class="r">Relevé (m³)</th><th class="r">Écart (m³)</th><th class="r">Prix moyen</th><th class="r">Valeur HT</th></tr></thead>
    ${res.depots.map(d => `<tbody><tr class="sec"><td colspan="5">${esc(d.depot)} · ${esc(nomDepotLogi(d.depot))}${d.depot !== G.DEPOT_P ? (d.releve ? ` · relevé du ${C.dateFr(d.releve.date_stock)}` : ` · aucun relevé de ${esc(C.libelleMois(k))}`) : ''}</td><td class="r num">${eur(d.valeur)}</td></tr>${d.rows.map(r => ligne(r, d)).join('')}</tbody>`).join('')}
    <tfoot><tr><td><b>Total</b></td><td class="r num"><b>${M3(res.litres)}</b></td><td></td><td class="r num">${res.ecart === null ? '' : dM3(res.ecart)}</td><td class="r num">${res.litres ? PM3(res.valeur / res.litres * 1000) : ''}</td><td class="r num"><b>${eur(res.valeur)}</b></td></tr></tfoot></table>`;
}
function exporterValeur() {
  const { a, k, res } = donneesValeur(), m3 = l => l === null || l === undefined ? null : Math.round(l) / 1000;
  const rows = [[`Valeur du stock · arrêté Logimatique au ${C.dateFr(a)} · relevés de clôture de ${C.libelleMois(k)}`], [],
    ['N° dépôt', 'Dépôt', 'Code produit', 'Produit', 'Logimatique (m³)', 'Relevé (m³)', 'Écart relevé − Logimatique (m³)', 'Prix moyen HT (€/m³)', 'Valeur HT (€)'],
    ...res.depots.flatMap(d => d.rows.map(r => [d.depot, nomDepotLogi(d.depot), r.seul ? '' : r.produit, libProduitLogi(r), m3(r.litres), m3(r.releve), m3(r.ecart), r.prix_m3 ?? null, r.valeur])),
    ['', 'Total', '', '', m3(res.litres), null, m3(res.ecart), res.litres ? Math.round(res.valeur / res.litres * 1e6) / 1000 : null, res.valeur]];
  telecharger(`valeur_stock_${a}.csv`, C.csv(rows));
}
/* Import (administrateurs) : un ou plusieurs exports CSV, un par dépôt ; l'arrêté remplace les lignes des mêmes dépôts. */
const LOGI = { fichiers: [], lignes: [], erreurs: [], date: null, envoi: false };
function ouvrirLogi() {
  if (!S.admin || !S.sql52) return;
  Object.assign(LOGI, { fichiers: [], lignes: [], erreurs: [], date: null, envoi: false });
  renderLogi(); ouvrir($('#logiOverlay'));
}
function renderLogi() {
  $('#logiCorps').innerHTML = `
    <div class="fields imp-top">
      <label class="field">Arrêté au<input class="in" type="date" id="logiDate" value="${esc(LOGI.date || '')}" max="${aujourdhui()}"><span class="hint">Proposé : la date la plus récente des fichiers. La colonne Date de Logimatique est celle du dernier mouvement.</span></label>
      <label class="drop tile" id="logiDrop" tabindex="0">
        <input type="file" id="logiFichier" accept=".csv,.txt" multiple hidden>
        <span class="ico">${ic('upload')}</span>
        <span><b>${LOGI.fichiers.length ? esc(LOGI.fichiers.map(f => f.name).join(', ')) : 'Déposez les exports de stock Logimatique ici'}</b><span class="s">${LOGI.fichiers.length ? 'Cliquez pour en ajouter d\'autres' : 'ou cliquez pour les choisir · CSV, un fichier par dépôt, plusieurs à la fois'}</span></span>
      </label>
    </div>
    <div id="logiApercu"></div>`;
  $('#logiDate').onchange = e => { LOGI.date = e.target.value || null; fondu([$('#logiApercu')], apercuLogi); };
  const inp = $('#logiFichier'), drop = $('#logiDrop');
  inp.onchange = () => { if (inp.files.length) prendreLogi([...inp.files]); };
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && [...e.dataTransfer.files]; if (f && f.length) prendreLogi(f); });
  apercuLogi();
}
async function prendreLogi(files) {
  const map = new Map(LOGI.lignes.map(l => [l.depot + '|' + l.produit, l]));
  for (const f of files) {
    if (f.size > 2e6) { LOGI.erreurs.push(`${f.name} : fichier trop volumineux (2 Mo au plus).`); continue; }
    try {
      const lu = G.lireExport(A.lireCSV(decoderTexte(await f.arrayBuffer())));
      lu.erreurs.forEach(m => LOGI.erreurs.push(`${f.name} : ${m}`));
      lu.lignes.forEach(l => map.set(l.depot + '|' + l.produit, l));   // même dépôt et produit : le dernier fichier l'emporte
      if (lu.arrete && (!LOGI.date || lu.arrete > LOGI.date)) LOGI.date = lu.arrete;
      LOGI.fichiers.push(f);
    } catch (e) { LOGI.erreurs.push(`${f.name} : fichier illisible, est-ce bien un export de stock Logimatique (CSV) ?`); }
  }
  LOGI.lignes = [...map.values()];
  const d = $('#logiDate'); if (d && LOGI.date) d.value = LOGI.date;
  const drop = $('#logiDrop'); drop.querySelector('b').textContent = LOGI.fichiers.map(f => f.name).join(', ') || 'Déposez les exports de stock Logimatique ici';
  drop.querySelector('.s').textContent = 'Cliquez pour en ajouter d\'autres';
  fondu([$('#logiApercu')], apercuLogi);
}
function apercuLogi() {
  const box = $('#logiApercu'); if (!box) return;
  const err = LOGI.erreurs.length ? `<div class="tile imp-err">${ic('alert')}<div>${LOGI.erreurs.map(m => `<span>${esc(m)}</span>`).join('')}</div></div>` : '';
  if (!LOGI.lignes.length) { box.innerHTML = err; majBoutonLogi(); return; }
  const res = G.rapprocher(LOGI.lignes, null), deja = new Set(S.logi.filter(x => x.arrete_le === LOGI.date).map(x => x.depot));
  box.innerHTML = `<div class="imp-resume"><b>${LOGI.lignes.length} ligne${LOGI.lignes.length > 1 ? 's' : ''}</b> lue${LOGI.lignes.length > 1 ? 's' : ''} pour <b>${res.depots.length}</b> dépôt${res.depots.length > 1 ? 's' : ''} · valeur HT <b>${C.euros(res.valeur)} €</b>
      <span class="s">Rien n'est modifié dans les relevés. Un dépôt déjà importé pour cet arrêté est remplacé.</span></div>${err}
    <div class="imp-deps">${res.depots.map(d => `<div class="tile imp-dep"><div class="imp-h"><span class="num-d">${esc(d.depot)}</span><b>${esc(nomDepotLogi(d.depot))}</b>${deja.has(d.depot) ? '<span class="chip warn">Remplace l\'import existant</span>' : `<span class="chip">${d.rows.length} produit${d.rows.length > 1 ? 's' : ''}</span>`}</div>
      <table class="g imp-t"><thead><tr><th>Produit</th><th class="r">Quantité (m³)</th><th class="r">Valeur HT</th></tr></thead><tbody>${d.rows.map(r => `<tr class="${r.litres < 0 ? 'neg' : ''}"><td><span class="code-l">${esc(r.produit)}</span>${esc(r.libelle)}</td><td class="r num">${M3(r.litres)}</td><td class="r num">${r.valeur === null ? '—' : C.euros(r.valeur) + ' €'}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div>`;
  majBoutonLogi();
}
function majBoutonLogi() {
  const b = $('#logiOk'); if (!b) return; const n = new Set(LOGI.lignes.map(l => l.depot)).size;
  b.disabled = !n || !LOGI.date || LOGI.envoi; b.lastChild.textContent = LOGI.envoi ? 'Import en cours…' : n ? `Importer ${n} dépôt${n > 1 ? 's' : ''}` : 'Importer';
}
async function importerLogi() {
  if (!LOGI.lignes.length || !LOGI.date || LOGI.envoi) return;
  LOGI.envoi = true; majBoutonLogi();
  const { data, error } = await sb.rpc('rs_logimatique_importer', { p_arrete: LOGI.date, p_lignes: LOGI.lignes });
  LOGI.envoi = false; majBoutonLogi();
  if (error) { toast(/Could not find the function|schema cache/i.test(error.message || '') ? 'Exécutez d\'abord 52_releve_logimatique.sql dans Supabase' : msgErreur(error, 'Import non enregistré'), 'alert'); return; }
  await rechargerLogi(); S.d.arrete = LOGI.date;
  fermer($('#logiOverlay'));
  if (S.d.board === 'valeur') fondu([$('#v-donnees .board[data-board="valeur"]')], renderValeur); else allerBoard('valeur');
  chargerJournal(); toast(`Stock Logimatique au ${C.dateFr(LOGI.date)} importé · ${data} ligne${data > 1 ? 's' : ''}`);
}
/* Correction d'une ligne Logimatique dans l'outil (11/12/2026) : quantité et prix moyen modifiables, ligne ajoutée ou retirée.
   Valeur = m³ × prix (€/m³), recalculée en base. La valeur importée d'origine est gardée et chaque correction est tracée. */
const VL = { cle: null, envoi: false };
function ouvrirLigneLogi(cle) {
  if (!S.admin) return;
  const [d, p] = cle ? cle.split('|') : [null, null];
  const x = cle ? S.logi.find(l => l.arrete_le === S.d.arrete && l.depot === d && l.produit === p) : null;
  if (cle && !x) return;
  VL.cle = cle; VL.envoi = false;
  $('#vlTitre').textContent = x ? `${nomDepotLogi(d)} · ${(G.PRODUITS_LOGI[p] || {}).libelle || x.designation || p}` : 'Ajouter une ligne';
  $('#vlSous').textContent = `Arrêté au ${C.dateFr(S.d.arrete)}. Valeur = quantité × prix moyen. La correction est tracée dans l'historique${x && x.origine !== 'saisie' ? ' et la valeur importée reste visible' : ''}.`;
  const num = v => v === null || v === undefined ? '' : String(+v).replace('.', ',');
  $('#vlDepot').value = d || ''; $('#vlProduit').value = p || ''; $('#vlDes').value = x ? x.designation || '' : '';
  $('#vlM3').value = x ? num(x.m3) : ''; $('#vlPrix').value = x ? num(x.prix_m3) : '';
  $('#vlDepot').disabled = $('#vlProduit').disabled = !!x;
  $('#vlOrig').innerHTML = x && x.m3_import !== null && x.m3_import !== undefined ? `${ic('clock')}<span>Import Logimatique : <b>${M3(x.m3_import * 1000)} m³</b> à <b>${PM3(+x.prix_import)}</b></span>` : '';
  $('#vlOrig').hidden = !$('#vlOrig').innerHTML;
  $('#vlSuppr').hidden = !x; $('#vlSuppr').dataset.confirme = ''; $('#vlSuppr').lastChild.textContent = 'Retirer la ligne';
  $('#vlErr').textContent = ''; majValeurLogi();
  ouvrir($('#vlOverlay'));
}
function lireVL() {
  const n = id => { const v = G.nombre($(id).value); return v === null || Number.isNaN(v) ? null : v; };
  return { depot: G.depot($('#vlDepot').value), produit: $('#vlProduit').value.trim().toUpperCase(), designation: $('#vlDes').value.trim(), m3: n('#vlM3'), prix: n('#vlPrix') };
}
function majValeurLogi() {
  const v = lireVL(), ok = v.m3 !== null && v.prix !== null;
  $('#vlVal').innerHTML = ok ? `<span>${M3(v.m3 * 1000)} m³ × ${PM3(v.prix)}</span><b>${C.euros(Math.round(v.m3 * v.prix * 100) / 100)} € HT</b>` : '<span>Valeur calculée</span><b>—</b>';
}
['#vlM3', '#vlPrix'].forEach(s => $(s).addEventListener('input', majValeurLogi));
$('#vlForm').onsubmit = async e => {
  e.preventDefault(); if (VL.envoi) return;
  const v = lireVL(), err = $('#vlErr');
  const m = !/^[A-Z0-9]{1,6}$/.test(v.depot) ? 'Indiquez le n° du dépôt (ou P).' : !/^[A-Z0-9]{1,20}$/.test(v.produit) ? 'Indiquez le code produit Logimatique (1, 2, 2XTL…).'
    : v.m3 === null ? 'Indiquez la quantité en m³.' : v.prix === null || v.prix < 0 ? 'Indiquez le prix moyen en €/m³.' : '';
  if (m) { err.textContent = m; return; }
  if (!VL.cle && S.logi.some(l => l.arrete_le === S.d.arrete && l.depot === v.depot && l.produit === v.produit)) { err.textContent = `Le produit ${v.produit} existe déjà pour ce dépôt : modifiez-le avec son crayon.`; return; }
  VL.envoi = true; $('#vlOk').disabled = true;
  const { error } = await sb.rpc('rs_logimatique_ligne', { p_arrete: S.d.arrete, p_depot: v.depot, p_produit: v.produit, p_designation: v.designation, p_m3: v.m3, p_prix: v.prix });
  VL.envoi = false; $('#vlOk').disabled = false;
  if (error) { err.textContent = /Could not find the function|schema cache/i.test(error.message || '') ? 'Exécutez d\'abord 54b_releve_logimatique_modifiable.sql dans Supabase.' : msgErreur(error, 'Correction non enregistrée'); return; }
  await rechargerLogi(); fermer($('#vlOverlay'));
  fondu(['#dVal', '#dValKpi', '#dValEtat'].map(x => $(x)), renderValeurCorps); chargerJournal();
  toast(VL.cle ? `Ligne ${v.produit} corrigée · ${nomDepotLogi(v.depot)}` : `Ligne ${v.produit} ajoutée · ${nomDepotLogi(v.depot)}`);
};
$('#vlSuppr').onclick = async () => {
  const b = $('#vlSuppr');
  if (!b.dataset.confirme) { b.dataset.confirme = '1'; b.lastChild.textContent = 'Confirmer le retrait'; return; }
  const [d, p] = VL.cle.split('|');
  const { error } = await sb.rpc('rs_logimatique_retirer', { p_arrete: S.d.arrete, p_depot: d, p_produit: p });
  if (error) { $('#vlErr').textContent = /Could not find the function|schema cache/i.test(error.message || '') ? 'Exécutez d\'abord 54b_releve_logimatique_modifiable.sql dans Supabase.' : msgErreur(error, 'Ligne non retirée'); return; }
  await rechargerLogi(); fermer($('#vlOverlay'));
  if (!S.logi.some(l => l.arrete_le === S.d.arrete)) renderValeur(); else fondu(['#dVal', '#dValKpi', '#dValEtat'].map(x => $(x)), renderValeurCorps);
  chargerJournal(); toast(`Ligne ${p} retirée · ${nomDepotLogi(d)}`);
};
async function rechargerLogi() { const r = await sb.from('rs_logimatique').select('*'); S.sql52 = !r.error; S.logi = r.error ? [] : r.data || []; }
$('#logiOk').onclick = importerLogi;

/* ---------- Comptabilité : consommation interne valorisée ---------- */
function renderConso() {
  seg($('#dConsoPer'), PERIODES.map(p => [p[0], p[1]]), S.d.periode, k => { S.d.periode = k; store.set('rs-d-periode', k); renderDonneesCorps(true); });
  seg($('#dConsoDep'), [['tous', 'Tous'], ...S.fiches.map(f => [f.code, f.court])], S.d.depot, k => { S.d.depot = k === 'tous' ? 'tous' : +k; store.set('rs-d-depot', S.d.depot); renderDonneesCorps(true); });
  $('#dConsoCsv').onclick = exporterConso;
  renderConsoCorps();
}
function consoRows() {
  const debut = fenetreDebut();
  return C.consoValorisee(S.releves, r => (!debut || r.date_stock >= debut) && (S.d.depot === 'tous' || r.depot_code === S.d.depot));
}
function renderConsoCorps() {
  const rows = consoRows(), per = (PERIODES.find(p => p[0] === S.d.periode) || [])[1], f = S.d.depot === 'tous' ? null : fiche(S.d.depot);
  $('#dConsoSous').textContent = `${f ? f.nom : 'Tous les dépôts'} · ${per === 'Tout' ? 'tout l\'historique' : 'sur ' + per}. Montant refacturé = volume facturé × prix facturé au litre (saisi en €/m³ sur la fiche, divisé par 1 000), quand les deux sont notés.`;
  const val = rows.filter(x => x.valeur !== null), lit = val.reduce((a, x) => a + x.litres, 0), eur = val.reduce((a, x) => a + x.valeur, 0);
  $('#dConsoKpi').innerHTML = kpi('Montant refacturé', val.length ? `${C.euros(Math.round(eur * 100) / 100)} €` : '—', `${val.length} relevé${val.length > 1 ? 's' : ''} avec prix facturé`)
    + kpi('Volume facturé', val.length ? `${C.litresArrondis(lit)} L` : '—', 'lignes avec prix facturé')
    + kpi('Prix facturé moyen', lit ? `${C.eurosL(eur / lit)} €/L` : '—', 'montant ÷ volume');
  $('#dConso').innerHTML = rows.length ? `<table class="g t-conso"><thead><tr><th>Date</th><th>Dépôt</th><th>Ligne</th><th class="r">Volume facturé</th><th class="r">Prix facturé</th><th class="r">Montant</th></tr></thead><tbody>
    ${rows.slice(0, 300).map(x => `<tr><td>${C.dateFr(x.releve.date_stock)}</td><td>${esc((fiche(x.releve.depot_code) || {}).court || x.releve.depot_code)}</td><td>${esc(x.ligne.libelle)}</td><td class="r num">${x.litres === null ? '' : C.litres(x.litres)}</td><td class="r num">${x.prix === null ? '' : C.eurosL(x.prix) + ' €/L'}</td><td class="r num">${x.valeur === null ? '<span class="s">—</span>' : '<b>' + C.euros(x.valeur) + ' €</b>'}</td></tr>`).join('')}</tbody>
    ${val.length ? `<tfoot><tr><td colspan="3"><b>Total refacturé</b></td><td class="r num"><b>${C.litres(lit)}</b></td><td class="r num">${lit ? C.eurosL(eur / lit) + ' €/L' : ''}</td><td class="r num"><b>${C.euros(Math.round(eur * 100) / 100)} €</b></td></tr></tfoot>` : ''}</table>`
    : `<div class="empty"><span class="ic">${ic('euro')}</span><h3>Aucune valeur sur la période</h3><p>Les lignes « consommation interne et divers » des fiches apparaissent ici dès qu'elles sont renseignées.</p></div>`;
}
function exporterConso() {
  const rows = consoRows(), per = (PERIODES.find(p => p[0] === S.d.periode) || [])[1], f = S.d.depot === 'tous' ? null : fiche(S.d.depot);
  const csv = C.csv([[`Consommation interne et divers · ${f ? f.nom : 'tous les dépôts'} · ${per}`], [], ['Date du relevé', 'N° dépôt', 'Dépôt', 'Ligne', 'Volume facturé (L)', 'Prix facturé saisi (€/m³)', 'Prix facturé (€/L)', 'Montant refacturé (€)'],
    ...rows.map(x => [C.dateFr(x.releve.date_stock), x.releve.depot_code, (fiche(x.releve.depot_code) || {}).nom || '', x.ligne.libelle, x.litres, x.prixM3, x.prix, x.valeur])]);
  telecharger(`conso_interne_${aujourdhui()}.csv`, csv);
}

/* =====================================================================
   DÉCISION DE CLÔTURE : où livrer le prochain camion (05/12/2026)
   Décision : vers quel dépôt et quelle cuve orienter les prochains achats, et combien.
   Qui : responsable approvisionnement, après le relevé du 30. Calcul : C.reappro (js/config.js).
   ===================================================================== */
const STATUT_REA = {
  seuil: { l: 'Sous le seuil', c: 'err', t: 'À livrer en priorité' },
  camion: { l: '', c: '', t: 'Peut recevoir au moins un camion complet' },
  plein: { l: 'Pas la place', c: 'wait', t: 'Pas la place pour un camion complet' },
  inconnu: { l: 'Non relevée', c: 'wait', t: 'Aucune mesure au dernier relevé, ou capacité à compléter' }
};
const m3s = n => C.m3(n) + ' m³';
function renderReappro() {
  const rows = C.reappro(S.fiches, code => relevesDe(code)[0] || null, S.reappro);
  const prods = C.ORDRE_PRODUITS.filter(p => rows.some(x => x.ligne.produit === p));
  if (S.d.prodRea !== 'tous' && !prods.includes(S.d.prodRea)) S.d.prodRea = 'tous';
  seg($('#dReapproProd'), [['tous', 'Tous'], ...prods.map(p => [p, C.PRODUITS[p].court, C.PRODUITS[p].couleur])], S.d.prodRea,
    k => { S.d.prodRea = k; store.set('rs-d-rea', k); fondu([$('#dReappro'), $('#dReapproSyn')], renderReapproCorps); });
  S._rea = rows;
  const dates = [...new Set(S.fiches.map(f => (relevesDe(f.code)[0] || {}).date_stock).filter(Boolean))].sort();
  $('#dReapproSous').textContent = (dates.length ? `Au dernier relevé de chaque dépôt (${dates.length === 1 ? 'le ' + C.dateFr(dates[0]) : `du ${C.dateFr(dates[0])} au ${C.dateFr(dates[dates.length - 1])}`}). ` : '')
    + `Creux = capacité − stock. Un camion complet = ${C.litres(S.reappro.volume)} m³. Seuil bas : celui de la cuve, sinon ${C.litres(S.reappro.seuilPct)} % de sa capacité.`;
  renderReapproCorps();
}
function renderReapproCorps() {
  const rows = (S._rea || []).filter(x => S.d.prodRea === 'tous' || x.ligne.produit === S.d.prodRea);
  const syn = C.syntheseReappro(rows);
  $('#dReapproSyn').innerHTML = syn.map(s => `<span class="pchip rea ${s.sousSeuil ? 'al' : ''}" style="--c:${C.PRODUITS[s.produit].couleur}"><i></i>${esc(C.PRODUITS[s.produit].court)}
    ${s.sousSeuil ? `<b>${s.sousSeuil} sous le seuil</b> · ` : ''}<b>${s.camions}</b> camion${s.camions > 1 ? 's' : ''} possible${s.camions > 1 ? 's' : ''} · creux ${m3s(s.creux)}</span>`).join('');
  if (!rows.length) { $('#dReappro').innerHTML = `<div class="empty"><span class="ic">${ic('truck')}</span><h3>Aucune cuve à afficher</h3><p>Le classement apparaît dès le premier relevé enregistré.</p></div>`; return; }
  const derniere = rows.reduce((m, x) => x.releve && x.releve.date_stock > m ? x.releve.date_stock : m, '');
  $('#dReappro').innerHTML = `<table class="g t-rea"><thead><tr><th>Dépôt</th><th>Cuve</th><th class="r">Stock</th><th>Remplissage</th><th class="r">Seuil bas</th><th class="r">Creux</th><th class="r">Camions complets</th><th>Décision</th></tr></thead><tbody>
    ${rows.map(x => { const st = STATUT_REA[x.statut], l = x.ligne, vieux = x.releve && derniere && ecartJours(x.releve.date_stock, derniere) > 20;
      return `<tr class="rea-${x.statut}"><td><b>${esc(x.fiche.court)}</b>${x.releve ? `<span class="s ${vieux ? 'vieux' : ''}">${vieux ? 'relevé ancien · ' : ''}${C.dateFr(x.releve.date_stock)}</span>` : '<span class="s">aucun relevé</span>'}</td>
        <td><i class="dot" style="background:${C.PRODUITS[l.produit].couleur}"></i>${esc(nomLigne(l))}${l.cuve ? ` · ${esc(l.cuve)}` : ''}<span class="s">${x.capacite ? m3s(x.capacite) : 'capacité à compléter'}</span></td>
        <td class="r num">${x.litres === null ? '—' : m3s(x.litres)}</td>
        <td>${x.taux === null ? '' : `<span class="jb rea-jb"><i class="${x.statut === 'seuil' ? 'bas' : ''}" style="width:${Math.min(100, x.taux * 100).toFixed(1)}%"></i>${x.seuil && x.capacite ? `<b class="mk" style="left:${Math.min(100, x.seuil / x.capacite * 100).toFixed(1)}%"></b>` : ''}</span><span class="s">${Math.round(x.taux * 100)} %</span>`}</td>
        <td class="r num">${x.seuil === null ? '—' : m3s(x.seuil)}<span class="s">${x.seuilPropre ? 'propre à la cuve' : x.seuil === null ? '' : 'par défaut'}</span></td>
        <td class="r num">${x.creux === null ? '—' : m3s(x.creux)}</td>
        <td class="r num"><b class="cam-n">${x.statut === 'inconnu' ? '—' : x.camions}</b></td>
        <td><span class="chip ${st.c}" title="${esc(st.t)}">${x.statut === 'camion' ? `Livrable · ${x.camions} camion${x.camions > 1 ? 's' : ''}` : st.l}</span></td></tr>`; }).join('')}</tbody></table>`;
}
/* =====================================================================
   ONGLET ARCHIVES
   ===================================================================== */
function renderArchives() {
  const n = S.releves.length;
  $('#archCount').textContent = n; $('#archRing').style.strokeDashoffset = 263.9 * (1 - Math.min(1, n / (S.fiches.length * freq().parAn || 1))); // objectif : un an de relevés au rythme en vigueur
  seg($('#archDepot'), [['tous', 'Tous'], ...depotsArchives().map(f => [f.code, f.actif ? f.court : f.court + ' (désactivé)'])], S.archDepot, k => { S.archDepot = k === 'tous' ? 'tous' : +k; fondu([$('#archList')], () => listeArchives(false)); });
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
  const l = depotsArchives().map(f => ({ f, r: relevesDe(f.code).find(r => r.date_stock <= j) || null }));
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
    if (l.type === 'camion') return `<td>${esc(v.immat || '')}${v.p ? ' <span class="chip p-chip">Achat-revente (P)</span>' : ''}</td><td class="r num" colspan="2">${C.PRODUITS_CAMION.filter(p => typeof v[p] === 'number').map(p => `${C.PRODUITS[p].court} ${C.litres(v[p])} L`).join(' · ')}</td>`;
    return `<td>${esc(sousLigne(l))}</td><td class="r num">${typeof v.litres === 'number' ? L(v.litres) : ''}</td><td class="r num">${typeof v.prix === 'number' ? C.eurosL(C.prixLitre(v.prix)) + ' €/L' : v.jauge ? 'jauge ' + esc(v.jauge) : ''}</td>`;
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
  seg($('#histFiltre'), [['tout', 'Tout'], ['releve', 'Relevés'], ['depot', 'Dépôts'], ['acces', 'Accès et réglages']], S.histFiltre, k => { S.histFiltre = k; fondu([$('#histList')], () => listeHistorique(false)); });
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
        const fmt = v => Object.entries(v).map(([k, x]) => k === 'litres' ? L(x) : k === 'prix' ? C.eurosL(C.prixLitre(x)) + ' €/L' : k === 'obs' ? `« ${x} »` : `${k} ${typeof x === 'number' ? C.litres(x) : x}`).join(', ') || 'vide';
        l.push(`${lib} : ${fmt(a)} → ${fmt(b)}`); });
      if (d.releve_par_avant !== undefined) l.push(`Relevé effectué par : ${d.releve_par_avant || 'vide'} → modifié`);
      if (d.commentaire_avant !== undefined) l.push('Commentaire modifié');
      return { i: 'edit', c: '', t: `Relevé modifié · ${nom}, stock au ${C.dateFr(d.date_stock)}`, p: `Relevé n° ${d.releve_id}`, l: l.slice(0, 20) };
    }
    case 'releve_supprime': return { i: 'trash', c: 'err', t: `Relevé supprimé · ${nom}, stock au ${C.dateFr(d.date_stock)}`, p: `Relevé n° ${d.releve_id} · copie complète conservée`, l: d.copie && d.copie.totaux ? [tot(d.copie.totaux)] : [] };
    case 'depot_cree': return { i: 'depot', c: '', t: `Dépôt ajouté · ${nom}`, p: `Dépôt n° ${d.depot} · ${d.lignes} ligne${d.lignes > 1 ? 's' : ''}`, l: [] };
    case 'depot_modifie': return { i: 'depot', c: '', t: `Dépôt modifié · ${nom}`, p: `Dépôt n° ${d.depot}`, l: diffDepot(d.avant || {}, d.apres || {}).slice(0, 20) };
    case 'depot_desactive': return { i: 'depot', c: 'err', t: `Dépôt désactivé · ${nom}`, p: `${d.releves} relevé${d.releves > 1 ? 's' : ''} conservé${d.releves > 1 ? 's' : ''} dans les archives`, l: [] };
    case 'depot_reactive': return { i: 'depot', c: '', t: `Dépôt réactivé · ${nom}`, p: `Dépôt n° ${d.depot}`, l: [] };
    case 'depot_supprime': return { i: 'trash', c: 'err', t: `Dépôt supprimé · ${nom}`, p: 'Aucun relevé enregistré · copie de la fiche conservée', l: [] };
    case 'reappro_modifie': return { i: 'truck', c: '', t: `Réglages de livraison · camion ${C.litres(d.volume)} m³, seuil ${C.litres(d.seuil)} %`, p: d.volume_avant ? `Avant : camion ${d.volume_avant} m³, seuil ${d.seuil_avant} %` : '', l: [] };
    case 'camion_ajoute': return { i: 'truck', c: '', t: `Immatriculation ajoutée · ${d.immat}`, p: 'Proposée dans la liste des camions', l: [] };
    case 'camion_modifie': return { i: 'truck', c: '', t: `Immatriculation modifiée · ${d.immat}`, p: `Avant : ${d.avant}`, l: [] };
    case 'camion_supprime': return { i: 'trash', c: 'err', t: `Immatriculation retirée · ${d.immat}`, p: 'Les relevés déjà enregistrés la conservent', l: [] };
    case 'logimatique_importe': return { i: 'coins', c: '', t: `Stock Logimatique importé · arrêté au ${C.dateFr(d.arrete_le)}`, p: `${d.lignes} ligne${d.lignes > 1 ? 's' : ''} · dépôt${(d.depots || []).length > 1 ? 's' : ''} ${(d.depots || []).join(', ')}`, l: [] };
    case 'logimatique_modifie': return { i: 'coins', c: '', t: `Stock Logimatique ${d.ajout ? 'complété' : 'corrigé'} · ${d.produit}, ${d.depot === 'P' ? 'achat-revente (P)' : 'dépôt ' + d.depot}`, p: `Arrêté au ${C.dateFr(d.arrete_le)}`, l: [`${d.ajout ? '' : `${C.litres(d.m3_avant)} m³ à ${C.euros(d.prix_avant)} €/m³ → `}${C.litres(d.m3)} m³ à ${C.euros(d.prix_m3)} €/m³`] };
    case 'logimatique_retire': return { i: 'trash', c: 'err', t: `Ligne Logimatique retirée · ${d.produit}, ${d.depot === 'P' ? 'achat-revente (P)' : 'dépôt ' + d.depot}`, p: `Arrêté au ${C.dateFr(d.arrete_le)} · copie conservée`, l: d.copie ? [`${C.litres(d.copie.m3)} m³ à ${C.euros(d.copie.prix_m3)} €/m³`] : [] };
    case 'logimatique_supprime': return { i: 'trash', c: 'err', t: `Stock Logimatique supprimé · arrêté au ${C.dateFr(d.arrete_le)}`, p: `${d.lignes} ligne${d.lignes > 1 ? 's' : ''}`, l: [] };
    case 'frequence_modifiee': return { i: 'clock', c: '', t: `Rythme de relevé · ${(FREQUENCES[d.apres] || {}).libelle || d.apres}`, p: d.avant ? `Avant : ${((FREQUENCES[d.avant] || {}).libelle || d.avant).toLowerCase()}` : '', l: [] };
    case 'acces_ajoute': return { i: 'key', c: 'acces', t: `Accès ajouté · ${d.email || ''}`, p: `Rôle : ${ROLE_L[d.role] || d.role}${d.expire_le ? ` jusqu'au ${dateHeure(d.expire_le).j}` : ''}`, l: [] };
    case 'acces_modifie': return { i: 'key', c: 'acces', t: `Accès modifié · ${d.email || ''}`, p: `${ROLE_L[d.role_avant] || d.role_avant || ''} → ${ROLE_L[d.role] || d.role}${d.expire_le ? ` jusqu'au ${dateHeure(d.expire_le).j}` : ''}`, l: [] };
    case 'acces_retire': return { i: 'key', c: 'acces', t: `Accès retiré · ${d.email || ''}`, p: `Rôle retiré : ${ROLE_L[d.role_avant] || d.role_avant || ''}`, l: [] };
    default: return { i: 'clock', c: '', t: e.action, p: '', l: [] };
  }
}
function listeHistorique(anim) {
  const box = $('#histList');
  const fl = { tout: () => true, releve: e => e.action.startsWith('releve'), depot: e => e.action.startsWith('depot') || e.action.startsWith('camion'), acces: e => e.action.startsWith('acces') || e.action === 'frequence_modifiee' || e.action === 'reappro_modifie' }[S.histFiltre];
  const l = S.journal.filter(fl);
  if (!l.length) { box.innerHTML = `<div class="empty"><span class="ic">${ic('clock')}</span><h3>Rien pour le moment</h3><p>Chaque relevé et chaque changement d'accès sera consigné ici, avec sa date et son heure.</p></div>`; return; }
  box.innerHTML = l.map(e => { const x = decrireJournal(e), { j, h } = dateHeure(e.le);
    return `<div class="tile ev"><span class="ico ${x.c}">${ic(x.i)}</span><div><b>${esc(x.t)}</b><p>${esc(x.p)}</p>${x.l.length ? `<ul>${x.l.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <p style="margin-top:6px">par ${esc(e.par_email || 'la base de données (SQL Editor)')}</p></div><time datetime="${esc(e.le)}"><b>${j}</b><br>${h}</time></div>`; }).join('');
  if (anim) $$('.ev', box).slice(0, 12).forEach((r, i) => r.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 120 : 380, delay: RM ? 0 : i * 30, easing: EASE, fill: 'backwards' }));
}

/* =====================================================================
   IMPORT DE L'EXPORT ALX : préremplit les fiches (brouillons) avec le « Stock mesuré » de chaque cuve rattachée
   ===================================================================== */
const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
let xlsxPromesse = null;
function chargerXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxPromesse) xlsxPromesse = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = XLSX_URL; s.onload = () => window.XLSX ? ok(window.XLSX) : ko(new Error('xlsx')); s.onerror = () => { xlsxPromesse = null; ko(new Error('xlsx')); }; document.head.appendChild(s); });
  return xlsxPromesse;
}
/* Texte d'un CSV : UTF-8 (avec ou sans BOM), sinon Windows-1252 (exports Excel français) */
function decoderTexte(buf) {
  const u = new TextDecoder('utf-8').decode(buf);
  if (!u.includes('�')) return u;
  try { return new TextDecoder('windows-1252').decode(buf); } catch (e) { return u; }
}
async function lireFichierAlx(fichier) {
  const nom = fichier.name || 'fichier', buf = await fichier.arrayBuffer();
  if (/\.(xlsx|xlsm|xls|ods)$/i.test(nom)) {
    const X = await chargerXlsx();
    const wb = X.read(buf, { type: 'array', cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]];
    return A.lireExport(X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }));
  }
  return A.lireExport(A.lireCSV(decoderTexte(buf)));
}
const aBrouillonAlx = code => { const b = store.get(`rs-brouillon-${code}-${S.date}`, null); return !!(b && b.alx && Object.keys(b.alx).length); };
const IMP = { fichier: null, lu: null, res: null, date: null };

function ouvrirImport() {
  if (!S.saisie) return;
  IMP.fichier = null; IMP.lu = null; IMP.res = null; IMP.date = S.date;
  renderImport(); ouvrir($('#importOverlay'));
}
function renderImport() {
  const corps = $('#impCorps');
  corps.innerHTML = `
    <div class="fields imp-top">
      <label class="field">Stock au<input class="in" type="date" id="impDate" value="${esc(IMP.date)}" max="${ajouterJours(aujourdhui(), 1)}"><span class="hint">Date des relevés à préremplir. L'export ALX ne date pas ses mesures.</span></label>
      <label class="drop tile" id="impDrop" tabindex="0">
        <input type="file" id="impFichier" accept=".csv,.txt,.xlsx,.xls,.xlsm,.ods" hidden>
        <span class="ico">${ic('upload')}</span>
        <span><b>${IMP.fichier ? esc(IMP.fichier.name) : 'Déposez l\'export ALX ici'}</b><span class="s">${IMP.fichier ? 'Cliquez pour choisir un autre fichier' : 'ou cliquez pour le choisir · CSV ou Excel'}</span></span>
      </label>
    </div>
    <div id="impApercu"></div>`;
  $('#impDate').onchange = e => { if (!e.target.value) return; IMP.date = e.target.value; if (IMP.lu) fondu([$('#impApercu')], apercuImport); };
  const inp = $('#impFichier'), drop = $('#impDrop');
  inp.onchange = () => { if (inp.files[0]) prendreFichier(inp.files[0]); };
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) prendreFichier(f); });
  if (IMP.lu) apercuImport();
  majBoutonImport();
}
async function prendreFichier(f) {
  if (f.size > 5e6) { toast('Fichier trop volumineux (5 Mo au plus)', 'alert'); return; }
  IMP.fichier = f; IMP.lu = null;
  const drop = $('#impDrop'); drop.querySelector('b').textContent = f.name; drop.querySelector('.s').textContent = 'Lecture du fichier…';
  try { IMP.lu = await lireFichierAlx(f); }
  catch (e) { IMP.lu = { cuves: [], erreurs: [/xlsx/.test(e.message) ? 'Lecteur Excel indisponible : vérifiez votre connexion internet, ou enregistrez le fichier en CSV.' : 'Fichier illisible : est-ce bien l\'export ALX (CSV ou Excel) ?'] }; }
  drop.querySelector('.s').textContent = 'Cliquez pour choisir un autre fichier';
  fondu([$('#impApercu')], apercuImport);
}
function apercuImport() {
  const box = $('#impApercu'); if (!box) return;
  const lu = IMP.lu;
  if (!lu) { box.innerHTML = ''; majBoutonImport(); return; }
  if (!lu.cuves.length) { IMP.res = null; box.innerHTML = `<div class="tile imp-err">${ic('alert')}<div><b>Rien à importer</b>${lu.erreurs.map(m => `<span>${esc(m)}</span>`).join('')}</div></div>`; majBoutonImport(); return; }
  const res = IMP.res = A.rapprocher(S.fiches, lu.cuves, { capacite: C.capaciteLitres });
  const nb = res.depots.reduce((n, d) => n + d.lignes.filter(x => x.litres !== null).length, 0);
  const carte = d => {
    const deja = releveDu(d.fiche.code, IMP.date), pre = d.lignes.filter(x => x.litres !== null);
    const manu = d.manuelles.filter(l => l.type !== 'camion').concat(d.absentes);
    const etat = !d.lignes.length ? '<span class="chip wait">Aucune cuve ALX rattachée</span>'
      : deja ? `<span class="chip warn">Relevé du ${C.dateFr(IMP.date)} déjà enregistré : non prérempli</span>`
      : `<span class="chip">${pre.length} ligne${pre.length > 1 ? 's' : ''} préremplie${pre.length > 1 ? 's' : ''}</span>`;
    return `<div class="tile imp-dep ${deja || !d.lignes.length ? 'off' : ''}">
      <div class="imp-h"><span class="num-d">${d.fiche.code}</span><b>${esc(d.fiche.nom)}</b>${etat}</div>
      ${d.lignes.length ? `<table class="g imp-t"><thead><tr><th>Ligne de la fiche</th><th>Cuve ALX</th><th class="r">Stock mesuré</th></tr></thead><tbody>
        ${d.lignes.map(x => `<tr class="${x.litres === null ? 'vide' : ''}"><td><i class="dot" style="background:${couleurLigne(x.ligne)}"></i>${esc(nomLigne(x.ligne))}${x.ligne.cuve ? ` · ${esc(x.ligne.cuve)}` : ''}
          ${x.alertes.map(a => `<span class="imp-al">${ic('alert')}${esc(a)}</span>`).join('')}</td><td class="num">${esc(x.cuve.cuve)}</td><td class="r num">${x.litres === null ? '—' : L(x.litres)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${manu.length ? `<p class="imp-m"><b>À saisir à la main :</b> ${manu.map(l => esc(nomLigne(l) + (l.cuve ? ' · ' + l.cuve : '')) + (d.absentes.includes(l) ? ` <em>(cuve ${esc(l.alx)} absente du fichier)</em>` : '')).join(', ')}${d.fiche.lignes.some(l => l.type === 'camion') ? ', camions' : ''}.</p>` : ''}
    </div>`;
  };
  box.innerHTML = `
    <div class="imp-resume"><b>${lu.cuves.length} cuves lues</b> dans ${esc(IMP.fichier.name)} · <b>${nb}</b> valeur${nb > 1 ? 's' : ''} de « Stock mesuré » à reprendre.
      <span class="s">Seule la colonne « Stock mesuré » est reprise. Une cuve à 0 n'est pas préremplie : elle reste à saisir à la main.</span></div>
    ${lu.erreurs.length ? `<div class="tile imp-err">${ic('alert')}<div>${lu.erreurs.map(m => `<span>${esc(m)}</span>`).join('')}</div></div>` : ''}
    <div class="imp-deps">${res.depots.map(carte).join('')}</div>
    ${res.ignorees.length ? `<p class="imp-m"><b>Cuves du fichier rattachées à aucun dépôt (ignorées) :</b> ${res.ignorees.map(c => `${esc(c.cuve)}${c.site ? ` (site ${esc(c.site)})` : ''}`).join(', ')}.${S.admin ? ' Pour en reprendre une, renseignez son n° sur la bonne ligne dans l\'onglet Dépôts.' : ''}</p>` : ''}`;
  majBoutonImport();
}
function depotsAPreremplir() { return IMP.res ? IMP.res.depots.filter(d => !releveDu(d.fiche.code, IMP.date) && d.lignes.some(x => x.litres !== null)) : []; }
function majBoutonImport() { const b = $('#impOk'); if (!b) return; const n = depotsAPreremplir().length; b.disabled = !n; b.lastChild.textContent = n ? `Préremplir ${n} fiche${n > 1 ? 's' : ''}` : 'Préremplir les fiches'; }
function appliquerImport() {
  const deps = depotsAPreremplir(); if (!deps.length) return;
  const date = IMP.date, nomFichier = IMP.fichier ? IMP.fichier.name : '';
  deps.forEach(d => {
    const k = `rs-brouillon-${d.fiche.code}-${date}`, b = store.get(k, null) || { form: {}, par: S.nom, commentaire: '' };
    b.form = b.form || {}; b.alx = b.alx || {};
    d.lignes.filter(x => x.litres !== null).forEach(x => {
      b.form[x.ligne.id] = { ...(b.form[x.ligne.id] || {}), litres: C.litres(x.litres) };
      b.alx[x.ligne.id] = { cuve: x.cuve.cuve, fichier: nomFichier, le: Date.now() };
    });
    b.le = Date.now(); store.set(k, b);
  });
  S.date = date; S.apres = null; S.edit = null;
  if (!deps.some(d => d.fiche.code === S.depot)) { S.depot = deps[0].fiche.code; store.set('rs-depot', S.depot); }
  chargerBrouillon();
  fermer($('#importOverlay'));
  const fin = () => { renderReleve(); stagger($('#v-releve')); };
  if (S.tab === 'releve') fondu([$('#v-releve')], fin); else go('releve', { force: true });
  toast(`${deps.length} fiche${deps.length > 1 ? 's' : ''} préremplie${deps.length > 1 ? 's' : ''} : complétez les lignes manuelles puis enregistrez chaque dépôt`);
}
$('#impOk').onclick = appliquerImport;

/* =====================================================================
   ONGLET DÉPÔTS : liste, ajout, modification (lignes, capacités, n° de cuve ALX), suppression ou désactivation
   ===================================================================== */
const TYPES_LIGNE = [['cuve', 'Cuve'], ['jumelles', 'Cuves reliées'], ['divers', 'Conso / divers'], ['camion', 'Camion']];
function resumeDepot(f) {
  const n = t => f.lignes.filter(l => l.type === t).length;
  const cuves = n('cuve') + n('jumelles'), alx = f.lignes.filter(l => l.alx).length, cam = n('camion');
  return [`${cuves} cuve${cuves > 1 ? 's' : ''}`, `${alx} reliée${alx > 1 ? 's' : ''} à ALX`, cam ? `${cam} camion${cam > 1 ? 's' : ''}` : '', n('divers') ? `${n('divers')} ligne${n('divers') > 1 ? 's' : ''} conso et divers` : ''].filter(Boolean).join(' · ');
}
function carteDepot(f) {
  const nr = relevesDe(f.code).length;
  const lignes = f.lignes.filter(l => l.type !== 'camion');
  return `<div class="tile dep-card ${f.actif ? '' : 'off'}" data-code="${f.code}">
    <div class="dep-ch"><span class="num-d">${f.code}</span><div><b>${esc(f.nom)}</b><span class="s">${esc(resumeDepot(f))} · ${nr} relevé${nr > 1 ? 's' : ''}</span></div>
      ${S.admin ? `<div class="act">${f.actif ? `<button class="icon-btn sm mag" data-act="dep-modifier" data-code="${f.code}" aria-label="Modifier le dépôt" title="Modifier">${ic('edit')}</button>
        <button class="icon-btn sm mag danger" data-act="dep-supprimer" data-code="${f.code}" aria-label="${nr ? 'Désactiver' : 'Supprimer'} le dépôt" title="${nr ? 'Désactiver' : 'Supprimer'}">${ic('trash')}</button>`
        : `<button class="btn ghost sm mag" data-act="dep-reactiver" data-code="${f.code}">${ic('undo')}Réactiver</button>`}</div>` : ''}</div>
    <div class="dep-l">${lignes.map(l => `<span class="dep-li"><i class="dot" style="background:${couleurLigne(l)}"></i><span>${esc(nomLigne(l))}${l.cuve ? ` · ${esc(l.cuve)}` : ''}</span>${l.alx ? `<em class="alx-n">ALX ${esc(l.alx)}</em>` : '<em class="alx-n man">manuel</em>'}</span>`).join('')}</div>
  </div>`;
}
function renderDepots() {
  const v = $('#v-depots'), actifs = S.depots.filter(f => f.actif), inactifs = S.depots.filter(f => !f.actif);
  v.innerHTML = `
    <div class="head glass" data-st>
      <div class="txt"><span class="label">Dépôts</span><h1 style="margin-top:8px">Les dépôts et leurs cuves</h1>
        <p>Chaque ligne de fiche peut porter le n° de sa cuve dans l'export ALX : l'import reprend alors son « Stock mesuré ». Les lignes sans n° restent en saisie manuelle. Les lignes d'une fiche s'ajoutent, se modifient et se retirent dans l'onglet Relevé.${S.admin ? '' : ' Seul un administrateur de l\'outil peut modifier les dépôts.'}</p></div>
      ${S.admin ? `<div class="btn-row"><button class="btn sm mag" data-act="dep-ajouter" ${S.sql27 ? '' : 'disabled'}>${ic('plus')}Ajouter un dépôt</button></div>` : ''}
    </div>
    ${S.admin && !S.sql27 ? `<div class="tile note-ro" data-st>${ic('alert')}<div><b>Script SQL 27 à exécuter</b><span>La gestion des dépôts et les n° de cuve ALX s'activent après l'exécution de 27_releve_depots_alx.sql dans Supabase.</span></div></div>` : ''}
    <div class="panel glass" data-st><div class="panel-h"><div><h2>Dépôts actifs</h2><p>${actifs.length} dépôt${actifs.length > 1 ? 's' : ''} proposé${actifs.length > 1 ? 's' : ''} à la saisie.</p></div></div>
      <div class="dep-cards">${actifs.map(carteDepot).join('') || `<div class="empty"><span class="ic">${ic('depot')}</span><h3>Aucun dépôt actif</h3></div>`}</div></div>
    <div class="panel glass" data-st id="camPanel">${camionsPanelHTML()}</div>
    ${inactifs.length ? `<div class="panel glass" data-st><div class="panel-h"><div><h2>Dépôts désactivés</h2><p>Retirés de la saisie ; leurs relevés restent dans les données et les archives.</p></div></div>
      <div class="dep-cards">${inactifs.map(carteDepot).join('')}</div></div>` : ''}`;
}
/* ---------- éditeur ---------- */
const ED = { nouveau: false, code: null, lignes: [], seq: 0 };
const capTexte = l => l.type === 'jumelles' ? (l.capacites || []).join(' + ') : l.capacite === null || l.capacite === undefined ? '' : String(l.capacite).replace('.', ',');
function ouvrirEditeurDepot(f) {
  if (!S.admin) return;
  if (!S.sql27) { toast('Exécutez d\'abord le script 27_releve_depots_alx.sql dans Supabase', 'alert'); return; }
  ED.nouveau = !f; ED.seq = 0;
  ED.code = f ? f.code : (Array.from({ length: 99 }, (_, i) => i + 1).find(n => !fiche(n)) || '');
  ED.lignes = f ? clone(f.lignes).map(l => ({ ...l, _cap: capTexte(l), _seuil: typeof l.seuil === 'number' ? String(l.seuil).replace('.', ',') : '' })) : [{ _k: ++ED.seq, type: 'cuve', section: 'Fioul', produit: 'FOD', _cap: '', alx: '' }];
  $('#depLabel').textContent = f ? `Dépôt n° ${f.code}` : 'Nouveau dépôt';
  $('#depTitre').textContent = f ? `Modifier ${f.nom}` : 'Ajouter un dépôt';
  $('#depSous').textContent = f ? 'Nom, nom court et colonne « Relevé jauge » de la fiche. Les relevés déjà enregistrés gardent la fiche de leur jour.' : 'Le n° du dépôt relie ses relevés dans le temps : il ne pourra plus être changé.';
  $('#depCode').value = ED.code; $('#depCode').disabled = !ED.nouveau;
  $('#depNom').value = f ? f.nom : ''; $('#depCourt').value = f ? f.court : '';
  majTog($('#depJauge'), f ? !!f.jauge : false);
  $('#depErr').textContent = '';
  /* Depuis le 07/12/2026 (consigne de Quentin), les lignes d'un dépôt existant se modifient dans l'onglet Relevé ;
     l'éditeur de lignes ne sert plus qu'à la création d'un dépôt. */
  $('#depLNote').hidden = !f; $$('#depotOverlay .ed-h, #depLignes, #depAjLigne').forEach(x => x.hidden = !!f);
  $('#depVersReleve').onclick = async () => { await fermer($('#depotOverlay')); S.edit = null; S.apres = null; S.depot = f.code; store.set('rs-depot', S.depot); chargerBrouillon(); go('releve', { force: true }); };
  renderLignesEd();
  ouvrir($('#depotOverlay'));
}
function majTog(t, on) { t.classList.toggle('on', on); t.setAttribute('aria-pressed', on); }
$$('#depotOverlay .tog').forEach(t => t.addEventListener('click', () => majTog(t, !t.classList.contains('on'))));
function ligneEdHTML(l, i, n) {
  const k = l.id || 'n' + l._k, t = l.type;
  const opt = (arr, v) => arr.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const prod = t === 'cuve' || t === 'jumelles' ? `<select class="in" data-f="produit" aria-label="Produit">${opt(C.ORDRE_PRODUITS.map(p => [p, C.PRODUITS[p].nom]), l.produit)}</select>`
    : t === 'divers' ? `<input class="in" data-f="libelle" value="${esc(l.libelle || '')}" placeholder="Additif, Conso interne…" maxlength="60" aria-label="Libellé">` : '<span class="ed-vide">Immatriculation et litres saisis au relevé</span>';
  const rep = t === 'cuve' ? `<input class="in" data-f="cuve" value="${esc(l.cuve || '')}" placeholder="facultatif" maxlength="40" aria-label="Repère de la cuve">`
    : t === 'divers' ? `<button type="button" class="tog ${l.prix ? 'on' : ''}" data-f="prix" aria-pressed="${!!l.prix}"><span class="bx">${ic('check')}</span>Prix facturé</button>` : '<span></span>';
  const cap = t === 'camion' ? '<span></span>' : `<span class="u-wrap"><input class="in num" data-f="cap" value="${esc(l._cap || '')}" inputmode="decimal" placeholder="${t === 'jumelles' ? '60 + 60' : t === 'divers' ? 'facultatif' : 'à compléter'}" aria-label="Capacité en m³"><em>m³</em></span>`;
  const seuil = t === 'cuve' || t === 'jumelles' ? `<span class="u-wrap"><input class="in num" data-f="seuil" value="${esc(l._seuil ?? '')}" inputmode="decimal" placeholder="défaut" aria-label="Seuil bas en m³"><em>m³</em></span>` : '<span></span>';
  const alx = t === 'camion' ? '<span></span>' : `<input class="in num" data-f="alx" value="${esc(l.alx || '')}" placeholder="manuel" maxlength="12" aria-label="N° de cuve ALX">`;
  return `<div class="ed-l" data-k="${esc(k)}" style="--c:${t === 'cuve' || t === 'jumelles' ? C.PRODUITS[l.produit].couleur : C.DIVERS.couleur}">
    <select class="in" data-f="type" aria-label="Type de ligne">${opt(TYPES_LIGNE, t)}</select>
    <input class="in" data-f="section" value="${esc(l.section || '')}" placeholder="Fioul, Gazole, GNR…" maxlength="60" aria-label="Section">
    ${prod}${rep}${cap}${seuil}${alx}
    <div class="ed-act"><button type="button" class="icon-btn sm" data-ed="haut" ${i === 0 ? 'disabled' : ''} aria-label="Monter">${ic('up')}</button><button type="button" class="icon-btn sm" data-ed="bas" ${i === n - 1 ? 'disabled' : ''} aria-label="Descendre">${ic('dn')}</button><button type="button" class="icon-btn sm danger" data-ed="suppr" aria-label="Retirer la ligne">${ic('x')}</button></div>
  </div>`;
}
function renderLignesEd(anim) {
  const box = $('#depLignes');
  box.innerHTML = ED.lignes.map((l, i) => ligneEdHTML(l, i, ED.lignes.length)).join('');
  if (anim) { const el = box.querySelector(`[data-k="${anim}"]`); if (el) el.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: RM ? 120 : 380, easing: EASE }); }
}
const cleLigneEd = el => el.closest('.ed-l').dataset.k;
const ligneEd = k => ED.lignes.find(l => (l.id || 'n' + l._k) === k);
$('#depLignes').addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f || f === 'type' || f === 'produit') return;
  const l = ligneEd(cleLigneEd(e.target)); if (!l) return;
  if (f === 'cap') l._cap = e.target.value; else if (f === 'seuil') l._seuil = e.target.value; else l[f] = e.target.value;
});
$('#depLignes').addEventListener('change', e => {
  const f = e.target.dataset.f; if (f !== 'type' && f !== 'produit') return;
  const k = cleLigneEd(e.target), l = ligneEd(k); if (!l) return;
  l[f] = e.target.value;
  if (f === 'type') {
    if ((l.type === 'cuve' || l.type === 'jumelles') && !l.produit) l.produit = 'FOD';
    if (l.type === 'camion') { l.section = 'Camions'; l.alx = ''; }
    if (l.type === 'divers' && !l.section) l.section = 'Consommation interne et divers';
  }
  renderLignesEd();
});
$('#depLignes').addEventListener('click', e => {
  const tg = e.target.closest('.tog[data-f="prix"]');
  if (tg) { const l = ligneEd(cleLigneEd(tg)); l.prix = !l.prix; majTog(tg, l.prix); return; }
  const b = e.target.closest('[data-ed]'); if (!b) return;
  const k = cleLigneEd(b), i = ED.lignes.findIndex(l => (l.id || 'n' + l._k) === k);
  if (b.dataset.ed === 'suppr') {
    if (ED.lignes.length === 1) { toast('Une fiche garde au moins une ligne', 'alert'); return; }
    const el = b.closest('.ed-l');
    el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(12px)' }], { duration: RM ? 100 : 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.then(() => { ED.lignes.splice(i, 1); renderLignesEd(); }, () => {});
    return;
  }
  const j = b.dataset.ed === 'haut' ? i - 1 : i + 1; if (j < 0 || j >= ED.lignes.length) return;
  [ED.lignes[i], ED.lignes[j]] = [ED.lignes[j], ED.lignes[i]]; renderLignesEd(k);
});
$('#depAjLigne').onclick = () => {
  const der = ED.lignes[ED.lignes.length - 1] || {};
  const l = { _k: ++ED.seq, type: der.type === 'camion' ? 'cuve' : der.type || 'cuve', section: der.type === 'camion' ? '' : der.section || '', produit: der.produit || 'FOD', _cap: '', alx: '' };
  ED.lignes.push(l); renderLignesEd('n' + l._k);
  const el = $(`#depLignes [data-k="n${l._k}"] [data-f="section"]`); if (el) el.focus();
};
/* Lignes de l'éditeur -> lignes de fiche (format de js/config.js), avec contrôle */
function lignesDepuisEditeur(code) {
  const erreurs = [], used = new Set(ED.lignes.filter(l => l.id).map(l => l.id));
  const lignes = ED.lignes.map((l, i) => {
    const n = i + 1, o = { id: l.id, section: String(l.section || '').trim(), type: l.type };
    if (!o.id) { let id; do { id = `${code}-L${Math.random().toString(36).slice(2, 7).toUpperCase()}`; } while (used.has(id)); used.add(id); o.id = id; }
    if (!o.section) erreurs.push(`Ligne ${n} : indiquez la section`);
    if (o.type === 'cuve' || o.type === 'jumelles') o.produit = l.produit;
    const capTxt = String(l._cap || '').trim();
    if (o.type === 'jumelles') {
      const caps = capTxt.split(/[+;/]/).map(x => C.lireNombre(x)).filter(x => x !== null);
      if (caps.length < 2 || caps.some(x => Number.isNaN(x) || x <= 0)) erreurs.push(`Ligne ${n} : capacités des cuves reliées sous la forme 60 + 60`);
      o.capacites = caps;
    } else if (o.type === 'cuve' || o.type === 'divers') {
      const c = C.lireNombre(capTxt);
      if (Number.isNaN(c) || (c !== null && c <= 0)) erreurs.push(`Ligne ${n} : capacité invalide`);
      if (o.type === 'cuve') o.capacite = c === null || Number.isNaN(c) ? null : c; else if (c) o.capacite = c;
    }
    if (o.type === 'cuve') { const r = String(l.cuve || '').trim(); if (r) o.cuve = r; if (l.note) o.note = l.note; }
    if (o.type === 'cuve' || o.type === 'jumelles') {
      const sv = C.lireNombre(String(l._seuil ?? '').trim()), capM3 = o.type === 'jumelles' ? (o.capacites || []).reduce((a, b) => a + b, 0) : o.capacite;
      if (Number.isNaN(sv) || (sv !== null && sv <= 0)) erreurs.push(`Ligne ${n} : seuil bas invalide`);
      else if (sv !== null && capM3 && sv >= capM3) erreurs.push(`Ligne ${n} : le seuil bas doit rester sous la capacité (${capM3} m³)`);
      else if (sv !== null) o.seuil = sv;
    }
    if (o.type === 'divers') { o.libelle = String(l.libelle || '').trim(); if (!o.libelle) erreurs.push(`Ligne ${n} : indiquez le libellé`); if (l.prix) o.prix = true; }
    const a = o.type === 'camion' ? '' : A.numCuve(l.alx); if (a) o.alx = a;
    return o;
  });
  A.conflitsAlx(S.depots, code, lignes).forEach(c => erreurs.push(c.depot ? `Cuve ALX ${c.cuve} déjà rattachée à ${c.depot.nom}` : `Cuve ALX ${c.cuve} sur deux lignes`));
  return { lignes, erreurs };
}
$('#depForm').onsubmit = async e => {
  e.preventDefault();
  const code = +$('#depCode').value, nom = $('#depNom').value.trim(), court = $('#depCourt').value.trim(), err = $('#depErr');
  const errs = [];
  if (!Number.isInteger(code) || code < 1 || code > 99) errs.push('N° de dépôt entre 1 et 99');
  else if (ED.nouveau && fiche(code)) errs.push(`Le n° ${code} est déjà pris (${fiche(code).nom})`);
  if (!nom) errs.push('Indiquez le nom du dépôt');
  const { lignes, erreurs } = lignesDepuisEditeur(code); errs.push(...erreurs);
  $('#depNom').classList.toggle('bad', !nom);
  if (errs.length) { err.textContent = errs.slice(0, 4).join(' · '); toast(errs[0], 'alert'); return; }
  const btn = $('#depOk'); btn.disabled = true; err.textContent = '';
  const { data, error } = await sb.rpc('rs_enregistrer_depot', { p_code: code, p_nom: nom, p_court: court || null, p_jauge: $('#depJauge').classList.contains('on'), p_lignes: lignes, p_nouveau: ED.nouveau });
  btn.disabled = false;
  if (error) { err.textContent = msgErreur(error, 'Enregistrement impossible : vérifiez votre connexion puis réessayez.'); toast(err.textContent, 'alert'); return; }
  const r = Array.isArray(data) ? data[0] : data;
  await rechargerDepots();
  await fermer($('#depotOverlay'));
  toast(ED.nouveau ? `Dépôt ${r.nom} ajouté` : `Dépôt ${r.nom} enregistré`);
  chargerJournal(); fondu([$('#v-depots')], () => { renderDepots(); stagger($('#v-depots')); });
};
async function rechargerDepots() {
  const f = await sb.from('rs_fiches').select('*').order('ordre');
  if (f.error) return;
  S.depots = (f.data || []).map(x => ({ code: x.code, nom: x.nom, court: x.court, jauge: x.jauge, lignes: x.lignes, actif: x.actif !== false, ordre: x.ordre, maj_le: x.maj_le, maj_par_email: x.maj_par_email || null }));
  S.fiches = S.depots.filter(x => x.actif);
  if (!fiche(S.depot) || !fiche(S.depot).actif) S.depot = S.fiches.length ? S.fiches[0].code : S.depot;
}
function demanderSuppressionDepot(f) {
  if (!f || !S.admin) return;
  const n = relevesDe(f.code).length;
  $('#dsTitre').textContent = n ? `Désactiver ${f.nom} ?` : `Supprimer ${f.nom} ?`;
  $('#dsTexte').textContent = n ? `Ce dépôt a ${n} relevé${n > 1 ? 's' : ''} enregistré${n > 1 ? 's' : ''} : il n'est pas effacé mais désactivé. Il disparaît de la saisie et ses n° de cuve ALX sont libérés ; ses relevés restent dans les données, les archives et l'historique. Vous pourrez le réactiver.`
    : 'Ce dépôt n\'a aucun relevé : il est supprimé définitivement. Une copie de sa fiche reste dans l\'historique.';
  const b = $('#dsOk'); b.dataset.code = f.code; b.lastChild.textContent = n ? 'Désactiver le dépôt' : 'Supprimer le dépôt';
  fermerToutes(); ouvrir($('#depSupprOverlay'));
}
$('#dsOk').onclick = async () => {
  const b = $('#dsOk'), code = +b.dataset.code, f = fiche(code); b.disabled = true;
  const { data, error } = await sb.rpc('rs_supprimer_depot', { p_code: code });
  b.disabled = false;
  if (error) { toast(msgErreur(error, 'Action impossible : vérifiez votre connexion puis réessayez.'), 'alert'); return; }
  await rechargerDepots(); await fermer($('#depSupprOverlay'));
  toast(data === 'supprime' ? `Dépôt ${f.nom} supprimé` : `Dépôt ${f.nom} désactivé · relevés conservés`);
  chargerJournal(); fondu([$('#v-depots')], () => { renderDepots(); stagger($('#v-depots')); });
};
async function reactiverDepot(f, b) {
  if (!f || !S.admin) return;
  b.disabled = true;
  const { error } = await sb.rpc('rs_reactiver_depot', { p_code: f.code });
  b.disabled = false;
  if (error) { toast(msgErreur(error, 'Réactivation impossible : vérifiez votre connexion puis réessayez.'), 'alert'); return; }
  await rechargerDepots(); toast(`Dépôt ${f.nom} réactivé`);
  chargerJournal(); fondu([$('#v-depots')], () => { renderDepots(); stagger($('#v-depots')); });
}
/* =====================================================================
   LIGNES DE LA FICHE DEPUIS L'ONGLET RELEVÉ (administrateurs, 07/12/2026)
   Ajout sous une partie, modification ou retrait d'une ligne. Même contrôle que l'éditeur (lignesDepuisEditeur),
   même enregistrement (rs_enregistrer_depot : contrôle en base, historique). Les id des lignes existantes ne changent
   jamais : brouillons, relevés passés et historique restent rattachés.
   ===================================================================== */
const LG = { mode: null, code: null, sec: '', l: null, conf: false, confT: 0 };
const versEd = l => ({ ...clone(l), _cap: capTexte(l), _seuil: typeof l.seuil === 'number' ? String(l.seuil).replace('.', ',') : '' });
const estCamions = sec => sec === 'Camions';
const estDivers = (f, sec) => f.lignes.some(l => l.section === sec && l.type === 'divers');
function ouvrirLigne(mode, sec, id) {
  const f = fiche(S.depot); if (!f || !peutEditerLignes()) return;
  LG.mode = mode; LG.code = f.code; LG.conf = false; clearTimeout(LG.confT);
  if (mode === 'modif') {
    const l = f.lignes.find(x => x.id === id); if (!l) return;
    LG.l = versEd(l); LG.sec = l.section;
  } else {
    LG.sec = mode === 'partie' ? '' : sec;
    const voisins = f.lignes.filter(l => l.section === sec), der = voisins[voisins.length - 1] || {};
    LG.l = estCamions(sec) ? { type: 'camion', section: 'Camions' }
      : estDivers(f, sec) ? { type: 'divers', section: sec, libelle: '', _cap: '', prix: false, alx: '' }
      : { type: 'cuve', section: sec || '', produit: der.produit || 'FOD', _cap: '', _seuil: '', alx: '' };
  }
  $('#lgLabel').textContent = `Fiche · ${f.nom}`;
  $('#lgTitre').textContent = mode === 'modif' ? `Modifier ${nomLigne(LG.l)}` : mode === 'partie' ? 'Ajouter une partie' : `Ajouter une ligne · ${sec}`;
  $('#lgSous').textContent = mode === 'modif'
    ? 'Les relevés déjà enregistrés gardent la fiche de leur jour : cette modification vaut pour les prochains relevés.'
    : mode === 'partie' ? 'Nommez la partie (ex. AdBlue) et sa première ligne. Elle s\'ajoute à la fin de la fiche.'
    : 'La ligne s\'ajoute à la fin de cette partie, pour les prochains relevés et la fiche PDF.';
  $('#lgOk').lastChild.textContent = mode === 'modif' ? 'Enregistrer' : 'Ajouter la ligne';
  const s = $('#lgSuppr'); s.hidden = mode !== 'modif'; s.lastChild.textContent = 'Retirer la ligne'; s.classList.remove('conf');
  $('#lgErr').textContent = '';
  renderLigneModal();
  ouvrir($('#ligneOverlay'));
}
function renderLigneModal() {
  const l = LG.l, t = l.type, f = fiche(LG.code);
  const opt = (arr, v) => arr.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const champ = (lib, html, cls = '') => `<label class="field ${cls}"><span class="lg-lib">${lib}</span>${html}</label>`;
  const types = estCamions(LG.sec) ? null : TYPES_LIGNE.filter(([k]) => k !== 'camion');
  const out = [];
  if (LG.mode === 'partie' || LG.mode === 'modif' && !estCamions(LG.sec)) out.push(champ('Partie', `<input class="in" data-f="section" value="${esc(l.section || '')}" maxlength="60" placeholder="AdBlue, Gazole…" list="lgSecs" autocomplete="off"><datalist id="lgSecs">${[...new Set(f.lignes.map(x => x.section))].filter(x => x !== 'Camions').map(x => `<option value="${esc(x)}">`).join('')}</datalist>`));
  if (types) out.push(champ('Type de ligne', `<select class="in" data-f="type">${opt(types, t)}</select>`));
  if (t === 'cuve' || t === 'jumelles') out.push(champ('Produit', `<select class="in" data-f="produit">${opt(C.ORDRE_PRODUITS.map(p => [p, C.PRODUITS[p].nom]), l.produit)}</select>`, 'lg-prod'));
  if (t === 'divers') out.push(champ('Libellé', `<input class="in" data-f="libelle" value="${esc(l.libelle || '')}" maxlength="60" placeholder="Additif, Conso interne…">`));
  if (t === 'cuve') out.push(champ('Repère de la cuve <i class="s">facultatif</i>', `<input class="in" data-f="cuve" value="${esc(l.cuve || '')}" maxlength="40" placeholder="Cuve aérienne, n° 2…">`));
  if (t !== 'camion') out.push(champ(t === 'jumelles' ? 'Capacités des cuves reliées' : `Capacité${t === 'divers' ? ' <i class="s">facultatif</i>' : ''}`, `<span class="u-wrap"><input class="in num" data-f="cap" value="${esc(l._cap || '')}" inputmode="decimal" placeholder="${t === 'jumelles' ? '60 + 60' : '40'}"><em>m³</em></span>`));
  if (t === 'cuve' || t === 'jumelles') out.push(champ('Seuil bas <i class="s">facultatif</i>', `<span class="u-wrap"><input class="in num" data-f="seuil" value="${esc(l._seuil ?? '')}" inputmode="decimal" placeholder="défaut"><em>m³</em></span>`));
  if (t !== 'camion') out.push(champ('N° de cuve ALX <i class="s">facultatif</i>', `<input class="in num" data-f="alx" value="${esc(l.alx || '')}" maxlength="12" placeholder="manuel" inputmode="numeric">`));
  if (t === 'divers') out.push(`<div class="field"><span class="lg-lib">Fiche</span><button type="button" class="tog ${l.prix ? 'on' : ''}" data-f="prix" aria-pressed="${!!l.prix}"><span class="bx">${ic('check')}</span>Prix facturé (€/m³)</button></div>`);
  if (t === 'camion') out.push(`<div class="tile note-ok lg-full">${ic('truck')}<div><b>Une ligne camion de plus</b><span>Immatriculation choisie dans la liste et litres par produit, saisis au relevé.</span></div></div>`);
  $('#lgCorps').innerHTML = out.join('');
}
$('#lgCorps').addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f || f === 'type' || f === 'produit') return;
  if (f === 'cap') LG.l._cap = e.target.value; else if (f === 'seuil') LG.l._seuil = e.target.value; else LG.l[f] = e.target.value;
  e.target.classList.remove('bad');
});
$('#lgCorps').addEventListener('change', e => {
  const f = e.target.dataset.f; if (f !== 'type' && f !== 'produit') return;
  LG.l[f] = e.target.value;
  if (f === 'type' && (LG.l.type === 'cuve' || LG.l.type === 'jumelles') && !LG.l.produit) LG.l.produit = 'FOD';
  if (f === 'type') { const h = $('#lgCorps').offsetHeight; renderLigneModal(); if (!RM) $('#lgCorps').animate([{ height: h + 'px', opacity: .6 }, { height: $('#lgCorps').offsetHeight + 'px', opacity: 1 }], { duration: 320, easing: EASE }); }
});
$('#lgCorps').addEventListener('click', e => { const t = e.target.closest('.tog[data-f="prix"]'); if (t) { LG.l.prix = !LG.l.prix; majTog(t, LG.l.prix); } });
/* Nouvelle liste des lignes de la fiche, selon le mode ; null si rien à faire */
function lignesApres(f, retrait) {
  const base = f.lignes.map(versEd), l = { ...LG.l, section: String(LG.l.section || '').trim() };
  if (retrait) return base.filter(x => x.id !== l.id);
  if (LG.mode === 'modif') {
    const i = base.findIndex(x => x.id === l.id); if (i < 0) return null;
    if (base[i].section === l.section) { base[i] = l; return base; }
    base.splice(i, 1);  // partie changée : la ligne passe à la fin de sa nouvelle partie
  }
  delete l.id; l._k = ++ED.seq;
  if (LG.mode === 'modif') l.id = LG.l.id;
  const der = base.map(x => x.section).lastIndexOf(l.section);
  // Fin de la partie ; une nouvelle partie se place avant les camions et les consommations, sinon à la fin.
  const fin = base.findIndex(x => x.type === 'camion' || x.type === 'divers');
  base.splice(der >= 0 ? der + 1 : fin >= 0 && l.type !== 'divers' && l.type !== 'camion' ? fin : base.length, 0, l);
  return base;
}
async function enregistrerLignes(retrait) {
  const f = fiche(LG.code), err = $('#lgErr'); if (!f) return;
  if (!retrait && (LG.mode === 'partie' || LG.mode === 'modif') && !String(LG.l.section || '').trim()) { err.textContent = 'Indiquez le nom de la partie'; const i = $('#lgCorps [data-f="section"]'); if (i) { i.classList.add('bad'); i.focus(); } return; }
  if (!retrait && (LG.l.type === 'cuve' || LG.l.type === 'jumelles') && !String(LG.l._cap || '').trim()) { err.textContent = LG.l.type === 'jumelles' ? 'Indiquez les capacités des cuves reliées, ex. 60 + 60' : 'Indiquez la capacité de la cuve en m³'; const i = $('#lgCorps [data-f="cap"]'); if (i) { i.classList.add('bad'); i.focus(); } return; }
  const liste = lignesApres(f, retrait); if (!liste) return;
  if (!liste.length) { err.textContent = 'Une fiche garde au moins une ligne'; return; }
  const sauve = ED.lignes; ED.lignes = liste;
  const { lignes, erreurs } = lignesDepuisEditeur(f.code); ED.lignes = sauve;
  if (erreurs.length) { err.textContent = erreurs.slice(0, 3).map(x => x.replace(/^Ligne \d+ : /, '')).join(' · '); toast(err.textContent, 'alert'); return; }
  const btn = retrait ? $('#lgSuppr') : $('#lgOk'); btn.disabled = true; err.textContent = '';
  const avant = new Set(f.lignes.map(x => x.id));
  const { error } = await sb.rpc('rs_enregistrer_depot', { p_code: f.code, p_nom: f.nom, p_court: f.court || null, p_jauge: !!f.jauge, p_lignes: lignes, p_nouveau: false });
  btn.disabled = false;
  if (error) { err.textContent = msgErreur(error, 'Enregistrement impossible : vérifiez votre connexion puis réessayez.'); toast(err.textContent, 'alert'); return; }
  await rechargerDepots();
  await fermer($('#ligneOverlay'));
  toast(retrait ? 'Ligne retirée de la fiche' : LG.mode === 'modif' ? 'Ligne modifiée' : 'Ligne ajoutée à la fiche');
  chargerJournal();
  const nv = lignes.find(x => !avant.has(x.id)), cible = retrait ? null : nv ? nv.id : LG.l.id;
  await changerFiche();
  const el = cible && $(`#rSecs .fl[data-id="${CSS.escape(cible)}"]`);
  if (el) { el.scrollIntoView({ behavior: RM ? 'instant' : 'smooth', block: 'center' }); el.animate([{ boxShadow: '0 0 0 0 transparent' }, { boxShadow: '0 0 0 3px var(--accent)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: RM ? 300 : 1400, delay: RM ? 0 : 500, easing: EASE }); }
}
$('#lgForm').onsubmit = e => { e.preventDefault(); enregistrerLignes(false); };
/* Retrait en deux temps, sans boîte de dialogue */
$('#lgSuppr').onclick = () => {
  const b = $('#lgSuppr');
  if (!LG.conf) { LG.conf = true; b.classList.add('conf'); b.lastChild.textContent = 'Confirmer le retrait'; clearTimeout(LG.confT);
    LG.confT = setTimeout(() => { LG.conf = false; b.classList.remove('conf'); b.lastChild.textContent = 'Retirer la ligne'; }, 4000); return; }
  LG.conf = false; clearTimeout(LG.confT); enregistrerLignes(true);
};

/* Historique : ce qui a changé sur une fiche de dépôt */
function diffDepot(a, b) {
  const out = [], lib = l => `${nomLigne(l)}${l.cuve ? ' · ' + l.cuve : ''}`;
  if (a.nom !== b.nom) out.push(`Nom : ${a.nom} → ${b.nom}`);
  if (a.court !== b.court) out.push(`Nom court : ${a.court} → ${b.court}`);
  if (a.jauge !== b.jauge) out.push(`Colonne jauge : ${a.jauge ? 'oui' : 'non'} → ${b.jauge ? 'oui' : 'non'}`);
  const la = a.lignes || [], lb = b.lignes || [];
  lb.filter(l => !la.some(x => x.id === l.id)).forEach(l => out.push(`Ligne ajoutée : ${lib(l)}${l.alx ? ` (ALX ${l.alx})` : ''}`));
  la.filter(l => !lb.some(x => x.id === l.id)).forEach(l => out.push(`Ligne retirée : ${lib(l)}`));
  lb.forEach(l => { const o = la.find(x => x.id === l.id); if (!o) return;
    if ((o.alx || '') !== (l.alx || '')) out.push(`${lib(l)} : cuve ALX ${o.alx || 'aucune'} → ${l.alx || 'aucune (manuel)'}`);
    const { alx: _1, ...ro } = o, { alx: _2, ...rl } = l;
    if (JSON.stringify(ro) !== JSON.stringify(rl)) out.push(`${lib(l)} : ligne modifiée`); });
  if (JSON.stringify(la.map(l => l.id)) !== JSON.stringify(lb.map(l => l.id)) && la.length === lb.length && la.every(l => lb.some(x => x.id === l.id))) out.push('Ordre des lignes modifié');
  return out;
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
    case 'vider': S.form = {}; S.alx = {}; sauverBrouillon(); changerFiche(); toast('Fiche vidée'); break;
    case 'import-alx': ouvrirImport(); break;
    case 'dep-ajouter': ouvrirEditeurDepot(null); break;
    case 'ligne-ajouter': ouvrirLigne('ajout', b.dataset.sec); break;
    case 'ligne-partie': ouvrirLigne('partie'); break;
    case 'ligne-modifier': ouvrirLigne('modif', null, b.dataset.lid); break;
    case 'cam-modifier': camEditer(b.dataset.immat); break;
    case 'cam-annuler': camEditer(null); break;
    case 'cam-supprimer': camSupprimer(b.dataset.immat, b); break;
    case 'dep-modifier': ouvrirEditeurDepot(fiche(b.dataset.code)); break;
    case 'dep-supprimer': demanderSuppressionDepot(fiche(b.dataset.code)); break;
    case 'dep-reactiver': reactiverDepot(fiche(b.dataset.code), b); break;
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
   IMMATRICULATIONS DES CAMIONS : liste déroulante de la partie Camions (onglet Relevé)
   et gestion de la liste (onglet Dépôts, administrateurs). Table rs_camions, script SQL 34.
   ===================================================================== */
function majCamions(res) {
  // Table absente (script 34 pas encore exécuté) : pas de liste, la saisie libre reste possible.
  S.sql34 = !!res && !res.error;
  S.camions = S.sql34 ? (res.data || []).map(x => x.immat) : [];
}
async function rechargerCamions() { majCamions(await sb.from('rs_camions').select('immat').order('immat')); }

/* ---------- liste déroulante ---------- */
const CB = { inp: null, items: [], idx: -1, pop: null, perso: null };
function cbPop() {
  if (CB.pop) return CB.pop;
  const p = document.createElement('div'); p.className = 'cb-pop'; p.id = 'cbPop'; p.setAttribute('role', 'listbox'); p.setAttribute('aria-label', 'Immatriculations'); p.hidden = true;
  p.addEventListener('pointerdown', e => e.preventDefault());   // le champ garde le focus
  p.addEventListener('click', e => { const o = e.target.closest('[data-i]'); if (o) cbChoisir(+o.dataset.i); });
  p.addEventListener('pointermove', e => { const o = e.target.closest('[data-i]'); if (o && +o.dataset.i !== CB.idx) cbActif(+o.dataset.i, false); });
  document.body.appendChild(p); return (CB.pop = p);
}
function cbOuvrir(inp) {
  if (inp.disabled) return;
  const deja = CB.inp === inp && !cbPop().hidden;
  CB.inp = inp; CB.perso = null; cbMaj();
  if (deja) return;
  const p = cbPop(); p.hidden = false; inp.setAttribute('aria-expanded', 'true'); inp.closest('.cb-wrap').classList.add('open');
  cbPlacer();
  p.getAnimations().forEach(a => a.cancel());
  p.animate([{ opacity: 0, transform: `translateY(${p.classList.contains('haut') ? 6 : -6}px) scale(.98)` }, { opacity: 1, transform: 'none' }], { duration: RM ? 100 : 220, easing: EASE });
  const a = $('[aria-selected="true"]', p); if (a) a.scrollIntoView({ block: 'nearest' });
}
function cbFermer() {
  const p = CB.pop; if (!p || p.hidden) return;
  if (CB.inp) { CB.inp.setAttribute('aria-expanded', 'false'); CB.inp.removeAttribute('aria-activedescendant'); const w = CB.inp.closest('.cb-wrap'); if (w) w.classList.remove('open'); }
  p.getAnimations().forEach(a => a.cancel());
  p.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px) scale(.98)' }], { duration: RM ? 80 : 150, easing: EASE }).finished.then(() => { if (CB.pop.getAttribute('data-ferme') === '1') CB.pop.hidden = true; }, () => {});
  p.setAttribute('data-ferme', '1');
}
function cbMaj() {
  const p = cbPop(), q = CB.inp.value, f = C.filtrerImmat(S.camions, q), cle = C.cleImmat(q);
  p.removeAttribute('data-ferme');
  CB.items = [{ perso: true }, ...f.items.map(v => ({ v }))];
  // Saisie qui correspond : 1re immatriculation présélectionnée (Entrée la choisit). Sinon rien.
  CB.idx = cle && f.items.length ? 1 : CB.items.findIndex(x => x.v && x.v === C.formeImmat(q));
  const ex = cle && f.items.length === 1 && C.cleImmat(f.items[0]) === cle;
  const surl = v => { const r = C.surligneImmat(v, q); return r ? `${esc(v.slice(0, r[0]))}<mark>${esc(v.slice(r[0], r[1]))}</mark>${esc(v.slice(r[1]))}` : esc(v); };
  p.innerHTML = `<div class="cb-o perso" role="option" id="cbo-0" data-i="0" aria-selected="${CB.idx === 0}"><span class="cb-ic">${ic('edit')}</span><span><b>Personnaliser</b><small>Saisir une immatriculation hors liste</small></span></div>
    ${f.items.length ? `<div class="cb-sep">${!cle ? `${S.camions.length} camion${S.camions.length > 1 ? 's' : ''}` : f.mode === 'debut' ? `Commence par « ${esc(q.trim().toUpperCase())} »` : `Contient « ${esc(q.trim().toUpperCase())} »`}</div>` : ''}
    ${f.items.map((v, k) => `<div class="cb-o" role="option" id="cbo-${k + 1}" data-i="${k + 1}" aria-selected="${CB.idx === k + 1}"><span class="cb-ic">${ic('truck')}</span><span class="cb-v">${surl(v)}</span>${ex || C.formeImmat(q) === v ? `<span class="cb-ok">${ic('check')}</span>` : ''}</div>`).join('')}
    ${!f.items.length ? `<div class="cb-vide">${S.sql34 ? (S.camions.length ? `Aucune immatriculation ne correspond à « ${esc(q.trim().toUpperCase())} ». Elle sera enregistrée telle quelle.` : 'Aucune immatriculation dans la liste.') : 'Liste indisponible : script SQL 34 à exécuter.'}</div>` : ''}`;
  cbActif(CB.idx, false);
}
function cbActif(i, defile = true) {
  CB.idx = i;
  $$('.cb-o', CB.pop).forEach(o => o.setAttribute('aria-selected', String(+o.dataset.i === i)));
  if (i >= 0) { CB.inp.setAttribute('aria-activedescendant', 'cbo-' + i); if (defile) { const o = $('#cbo-' + i); if (o) o.scrollIntoView({ block: 'nearest' }); } }
  else CB.inp.removeAttribute('aria-activedescendant');
}
/* Sous le champ, ou au-dessus s'il manque de place ; jamais hors de l'écran (barre du bas comprise sur mobile). */
function cbPlacer() {
  const p = CB.pop, inp = CB.inp; if (!p || p.hidden || !inp || !inp.isConnected) return;
  const r = inp.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.visualViewport ? window.visualViewport.height : innerHeight;
  // Barres flottantes du bas (barre d'enregistrement, navigation mobile) : la liste ne passe jamais dessous.
  const tops = ['#rBar', '#bottombar'].map(s => $(s)).filter(el => el && el.offsetParent !== null).map(el => el.getBoundingClientRect().top).filter(t => t > vh / 2);
  const bas = tops.length ? vh - Math.min(...tops) : 0;
  const w = Math.min(Math.max(r.width, 260), vw - 32), x = Math.min(Math.max(16, r.left), vw - 16 - w);
  const dessous = vh - bas - r.bottom - 16, dessus = r.top - 80, haut = dessous < 220 && dessus > dessous;
  const hMax = Math.max(160, Math.min(340, haut ? dessus : dessous));
  p.classList.toggle('haut', haut);
  Object.assign(p.style, { left: x + 'px', width: w + 'px', maxHeight: hMax + 'px', top: haut ? '' : (r.bottom + 6) + 'px', bottom: haut ? (vh - r.top + 6) + 'px' : '' });
}
function cbChoisir(i) {
  const it = CB.items[i], inp = CB.inp; if (!it || !inp) return;
  if (it.perso) {
    // Saisie libre : le champ se vide et la liste reste fermée jusqu'au prochain clic.
    CB.perso = inp; inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); cbFermer();
    inp.placeholder = 'Tapez l’immatriculation'; inp.focus(); return;
  }
  inp.value = it.v; inp.dispatchEvent(new Event('input', { bubbles: true })); cbFermer();
  const w = inp.closest('.cb-wrap'); if (w && !RM) w.animate([{ transform: 'scale(.985)' }, { transform: 'none' }], { duration: 260, easing: EASE });
}
const estImmat = t => t && t.matches && t.matches('input.immat[role="combobox"]');
document.addEventListener('pointerdown', e => {
  if (estImmat(e.target)) { const t = e.target; CB.perso = null; setTimeout(() => cbOuvrir(t)); return; }
  if (e.target.closest('.cb-ch')) { const t = $('input.immat', e.target.closest('.cb-wrap')); if (t && !t.disabled) { e.preventDefault(); t.focus(); CB.perso = null; cbOuvrir(t); } return; }
  if (CB.pop && !CB.pop.contains(e.target)) cbFermer();
});
document.addEventListener('focusin', e => { if (estImmat(e.target) && CB.perso !== e.target) cbOuvrir(e.target); });
document.addEventListener('focusout', e => { if (estImmat(e.target)) { if (CB.perso === e.target) e.target.placeholder = 'Choisir…'; cbFermer(); CB.perso = null; } });
document.addEventListener('input', e => { if (estImmat(e.target) && CB.perso !== e.target && e.isTrusted) { if (CB.inp === e.target && !CB.pop.hidden) cbMaj(); else cbOuvrir(e.target); } });
document.addEventListener('keydown', e => {
  if (!estImmat(e.target)) return;
  const ouvert = CB.pop && !CB.pop.hidden && CB.inp === e.target;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!ouvert) { CB.perso = null; cbOuvrir(e.target); return; }
    const n = CB.items.length; cbActif(e.key === 'ArrowDown' ? (CB.idx + 1) % n : (CB.idx <= 0 ? n - 1 : CB.idx - 1));
  } else if (e.key === 'Enter' && ouvert && CB.idx >= 0) { e.preventDefault(); cbChoisir(CB.idx); }
  else if (e.key === 'Escape' && ouvert) { e.preventDefault(); e.stopPropagation(); cbFermer(); }
  else if (e.key === 'Tab' && ouvert) cbFermer();
}, true);
addEventListener('resize', cbPlacer);
addEventListener('scroll', cbPlacer, { capture: true, passive: true });
if (window.visualViewport) visualViewport.addEventListener('resize', cbPlacer);

/* ---------- gestion de la liste (onglet Dépôts) ---------- */
const CAM = { edit: null, conf: null, confT: 0 };
function camionsPanelHTML() {
  const n = S.camions.length;
  return `<div class="panel-h"><div><h2>Immatriculations des camions</h2><p>${n} immatriculation${n > 1 ? 's' : ''} proposée${n > 1 ? 's' : ''} dans la liste déroulante de la partie Camions. Les modifier ou les retirer ne change aucun relevé déjà enregistré.${S.admin ? '' : ' Seul un administrateur de l\'outil peut modifier la liste.'}</p></div></div>
    ${!S.sql34 ? `<div class="tile note-ro">${ic('alert')}<div><b>Script SQL 34 à exécuter</b><span>La liste des immatriculations s'active après l'exécution de 34_releve_camions_immat.sql dans Supabase.</span></div></div>` : `
    ${S.admin ? `<form class="cam-aj" id="camAjForm" novalidate><span class="u-wrap"><input class="in" id="camAj" maxlength="20" placeholder="AB-123-CD" autocomplete="off" spellcheck="false" aria-label="Nouvelle immatriculation"></span>
      <button class="btn sm mag" type="submit">${ic('plus')}Ajouter</button><p class="cam-err" id="camErr" role="alert"></p></form>` : ''}
    <div class="cam-g">${S.camions.map(v => CAM.edit === v ? `<form class="tile cam-i ed" id="camEdForm" data-immat="${esc(v)}" novalidate>
        <input class="in" id="camEd" value="${esc(v)}" maxlength="20" autocomplete="off" spellcheck="false" aria-label="Nouvelle immatriculation pour ${esc(v)}">
        <button class="icon-btn sm mag" type="submit" aria-label="Enregistrer" title="Enregistrer">${ic('check')}</button>
        <button class="icon-btn sm mag" type="button" data-act="cam-annuler" aria-label="Annuler" title="Annuler">${ic('x')}</button></form>`
      : `<div class="tile cam-i" data-immat="${esc(v)}"><span class="cb-ic">${ic('truck')}</span><b>${esc(v)}</b>${S.admin ? `<span class="act">
        <button class="icon-btn sm mag" data-act="cam-modifier" data-immat="${esc(v)}" aria-label="Modifier ${esc(v)}" title="Modifier">${ic('edit')}</button>
        <button class="icon-btn sm mag danger" data-act="cam-supprimer" data-immat="${esc(v)}" aria-label="Retirer ${esc(v)} de la liste" title="Retirer">${ic('trash')}</button></span>` : ''}</div>`).join('')
      || `<div class="empty"><span class="ic">${ic('truck')}</span><h3>Aucune immatriculation</h3></div>`}</div>`}`;
}
/* Redessine le panneau sans à-coup : hauteur animée, focus conservé là où il a du sens. */
function majCamPanel(focus) {
  const box = $('#camPanel'); if (!box) return;
  const h = box.offsetHeight; box.innerHTML = camionsPanelHTML(); const nh = box.offsetHeight;
  if (!RM && nh !== h) box.animate([{ height: h + 'px' }, { height: nh + 'px' }], { duration: 360, easing: EASE });
  if (focus) { const f = $(focus, box); if (f) { f.focus(); if (f.select) f.select(); } }
}
function camEditer(v) { CAM.edit = v; CAM.conf = null; majCamPanel(v ? '#camEd' : null); }
function camErreur(error, cible) {
  const m = (error && error.message) || '';
  const t = /déjà dans la liste|invalide|Indiquez|n'est plus dans la liste|administrateurs/.test(m) ? m : 'Enregistrement impossible pour le moment. Vérifiez votre connexion puis réessayez.';
  if (cible) { cible.textContent = t; cible.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE }); }
  else toast(t, 'alert');
}
document.addEventListener('submit', async e => {
  if (e.target.id === 'camAjForm') {
    e.preventDefault(); const i = $('#camAj'), err = $('#camErr'), v = C.formeImmat(i.value); err.textContent = '';
    if (!v) { camErreur({ message: 'Indiquez l\'immatriculation.' }, err); i.focus(); return; }
    if (!C.immatValide(v)) { camErreur({ message: `Immatriculation « ${v} » invalide : lettres, chiffres, tirets et espaces, 20 caractères au plus.` }, err); i.focus(); return; }
    if (S.camions.includes(v)) { camErreur({ message: `L'immatriculation ${v} est déjà dans la liste.` }, err); i.focus(); return; }
    const b = $('button[type="submit"]', e.target); b.disabled = true;
    const { error } = await sb.rpc('rs_camion_ajouter', { p_immat: v }); b.disabled = false;
    if (error) { camErreur(error, err); return; }
    await rechargerCamions(); majCamPanel('#camAj'); chargerJournal(); toast(`${v} ajoutée à la liste des camions`);
    const r = $(`.cam-i[data-immat="${CSS.escape(v)}"]`); if (r && !RM) { r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); r.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE }); }
  } else if (e.target.id === 'camEdForm') {
    e.preventDefault(); const avant = e.target.dataset.immat, v = C.formeImmat($('#camEd').value);
    if (v === avant) { camEditer(null); return; }
    if (!C.immatValide(v)) { camErreur({ message: `Immatriculation « ${v} » invalide : lettres, chiffres, tirets et espaces, 20 caractères au plus.` }); return; }
    if (S.camions.includes(v)) { camErreur({ message: `L'immatriculation ${v} est déjà dans la liste.` }); return; }
    const { error } = await sb.rpc('rs_camion_modifier', { p_avant: avant, p_immat: v });
    if (error) { camErreur(error); return; }
    CAM.edit = null; await rechargerCamions(); majCamPanel(); chargerJournal(); toast(`${avant} devient ${v}`);
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.id === 'camEd') { e.preventDefault(); e.stopPropagation(); camEditer(null); } }, true);
/* Retrait en deux temps sans boîte de dialogue : 1er clic = « Confirmer ? » pendant 4 s, 2e clic = retrait. */
async function camSupprimer(v, b) {
  if (CAM.conf !== v) {
    $$('.cam-i.conf').forEach(x => x.classList.remove('conf'));
    CAM.conf = v; clearTimeout(CAM.confT); b.closest('.cam-i').classList.add('conf'); b.setAttribute('aria-label', `Confirmer le retrait de ${v}`); b.title = 'Cliquer à nouveau pour confirmer';
    toast(`Cliquez à nouveau pour retirer ${v} de la liste`, 'alert');
    CAM.confT = setTimeout(() => { CAM.conf = null; const r = $(`.cam-i[data-immat="${CSS.escape(v)}"]`); if (r) r.classList.remove('conf'); }, 4000);
    return;
  }
  CAM.conf = null; clearTimeout(CAM.confT); b.disabled = true;
  const { error } = await sb.rpc('rs_camion_supprimer', { p_immat: v });
  if (error) { b.disabled = false; camErreur(error); return; }
  const r = b.closest('.cam-i'); if (r && !RM) await r.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], { duration: 220, easing: EASE, fill: 'forwards' }).finished.catch(() => {});
  await rechargerCamions(); majCamPanel(); chargerJournal(); toast(`${v} retirée de la liste des camions`);
}

/* =====================================================================
   DONNÉES ET CONNEXION
   ===================================================================== */
async function chargerTout() {
  const [f, r, j, q, cam] = await Promise.all([
    sb.from('rs_fiches').select('*').order('ordre'),
    sb.from('rs_releves').select('*').order('date_stock', { ascending: false }).limit(5000),
    sb.from('rs_journal').select('*').order('le', { ascending: false }).limit(500),
    sb.from('rs_parametres').select('cle,valeur'),
    sb.from('rs_camions').select('immat').order('immat'),
    rechargerLogi()
  ]);
  if (f.error || r.error) throw f.error || r.error;
  majCamions(cam);
  // « actif » absent (script 27 pas encore exécuté) : tous les dépôts sont actifs.
  S.sql27 = (f.data || []).some(x => 'actif' in x) || !(f.data || []).length;
  S.depots = (f.data || []).map(x => ({ code: x.code, nom: x.nom, court: x.court, jauge: x.jauge, lignes: x.lignes, actif: x.actif !== false, ordre: x.ordre, maj_le: x.maj_le, maj_par_email: x.maj_par_email || null }));
  S.fiches = S.depots.filter(x => x.actif);
  S.releves = r.data || []; S.journal = j.data || []; trier();
  // Table absente (SQL 22 pas encore exécuté) ou valeur inconnue : rythme mensuel.
  const par = Object.fromEntries((!q.error && Array.isArray(q.data) ? q.data : []).map(x => [x.cle, x.valeur]));
  S.frequence = FREQUENCES[par.frequence] ? par.frequence : 'mensuel';
  // Réglages de la décision « où livrer le prochain camion » (SQL 30) ; valeurs de départ sinon.
  S.reappro = { volume: +par.volume_camion > 0 ? +par.volume_camion : 30, seuilPct: +par.seuil_defaut > 0 ? +par.seuil_defaut : 20, sql30: 'volume_camion' in par };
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
