// Briques d'interface : éléments, icônes, feuilles, menus, messages.
import { TRACES } from './icones.js';

/** el('div.carte', { onclick }, enfants…) */
export function el(quoi, attributs = {}, ...enfants) {
  const [balise, ...classes] = quoi.split('.');
  const e = document.createElement(balise || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(attributs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter(x => x != null && x !== false));
  return e;
}

export function icone(nom, taille = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 -960 960 960');
  s.setAttribute('width', taille);
  s.setAttribute('height', taille);
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('ic');
  for (const d of TRACES[nom]) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}

/** Bouton rond avec une icône ; son nom s'affiche au survol. */
export const rond = (nom, titre, onclick, classe = '') =>
  el('button.rond' + classe, { type: 'button', title: titre, 'aria-label': titre, onclick }, icone(nom));

export const bouton = (texte, onclick, fort = false, nom = null) =>
  el('button.bouton' + (fort ? '.fort' : ''), { type: 'button', onclick }, nom && icone(nom, 22), texte);

// --- Messages courts ---------------------------------------------------------------------------

let dernier;
export function dire(texte, action = null) {
  dernier?.remove();
  const t = dernier = el('div.dire', { role: 'status' }, el('span', {}, texte));
  if (action) t.append(el('button', { type: 'button', onclick: () => { t.remove(); action.faire(); } }, action.nom));
  document.getElementById('messages').append(t);
  setTimeout(() => t.classList.add('part'), action ? 7000 : 3200);
  setTimeout(() => t.remove(), action ? 7400 : 3600);
}

/** Un message ne suit pas quand on change d'onglet. */
export const taire = () => dernier?.remove();

// --- Feuilles et menus -------------------------------------------------------------------------

const ouvertes = [];

/** Ferme ce qui est au-dessus ; renvoie false s'il n'y avait rien. */
export function fermerDessus() {
  const f = ouvertes.at(-1);
  if (!f) return false;
  f.fermer();
  return true;
}
export const quelqueChoseOuvert = () => ouvertes.length > 0;

let lecture = () => null;
/** Dit quel élément reçoit le clavier quand on revient à la lecture. */
export const surLecture = f => { lecture = f; };
export const relire = () => lecture()?.focus({ preventScroll: true });

function poser(calque, surFermer) {
  // Au clavier on revient au bouton d'où l'on vient ; à la souris, on revient lire.
  const la = document.activeElement, avant = la?.matches(':focus-visible') ? la : lecture() ?? la;
  const f = {
    calque,
    fermer(raison) {
      const i = ouvertes.indexOf(f);
      if (i < 0) return;
      ouvertes.splice(i, 1);
      calque.classList.add('part');
      setTimeout(() => calque.remove(), 160);
      if (avant?.isConnected) avant.focus?.({ preventScroll: true });
      surFermer?.(raison);
    },
  };
  ouvertes.push(f);
  document.getElementById('calques').append(calque);
  return f;
}

/** Fenêtre centrée, avec un titre et ce qu'on veut dedans. */
export function feuille(titre, contenu, { surFermer, large = false, classe = '' } = {}) {
  const boite = el('div.feuille' + (large ? '.large' : '') + classe, { role: 'dialog', 'aria-label': titre || 'My PDF', tabindex: '-1' },
    titre && el('h2', {}, titre), contenu);
  const calque = el('div.voile', { onpointerdown: e => { if (e.target === calque) f.fermer(); } }, boite);
  const f = poser(calque, surFermer);
  boite.focus({ preventScroll: true });
  return f;
}

export const ligne = (nom, texte, onclick, aide = null) =>
  el('button.ligne', { type: 'button', onclick }, icone(nom), el('span', {}, el('b', {}, texte), aide && el('small', {}, aide)));

/**
 * Menu au point (x, y) ou accroché à un bouton.
 * @param choix liste de [icône, texte, action, raccourci] ; null pose un trait
 */
export function menu(ou, choix) {
  const m = el('div.menu', { role: 'menu' });
  const calque = el('div.voile.clair', { onpointerdown: e => { if (!m.contains(e.target)) f.fermer(); },
    oncontextmenu: e => { e.preventDefault(); f.fermer(); } }, m);
  for (const c of choix) {
    // null pose un trait ; false, une ligne que cette version n'a pas.
    if (c === false || c === undefined) continue;
    if (!c) { m.append(el('hr')); continue; }
    m.append(el('button', { type: 'button', role: 'menuitem', onclick: () => { f.fermer(); c[2](); } },
      icone(c[0], 20), el('span', {}, c[1]), c[3] && el('kbd', {}, c[3])));
  }
  const f = poser(calque);
  const r = ou instanceof Element ? ou.getBoundingClientRect() : null;
  const w = m.offsetWidth, h = m.offsetHeight;
  let x = r ? r.right - w : ou.x, y = r ? r.bottom + 6 : ou.y;
  if (r && y + h > innerHeight - 8) y = r.top - h - 6;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px';
  m.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px';
  m.querySelector('button')?.focus({ preventScroll: true });
  m.addEventListener('keydown', e => {
    const b = [...m.querySelectorAll('button')], i = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus();
    else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus();
    else return;
    e.preventDefault();
  });
  return f;
}

/** Choix parmi quelques options ; l'option choisie prend les couleurs du logo. */
export function segments(options, choisi, sur) {
  const boite = el('div.segments', { role: 'radiogroup' });
  const peindre = v => [...boite.children].forEach((b, i) => {
    b.classList.toggle('choisi', options[i][0] === v);
    b.setAttribute('aria-checked', options[i][0] === v);
  });
  for (const [v, nom, texte] of options) {
    boite.append(el('button', { type: 'button', role: 'radio', onclick: () => { peindre(v); sur(v); } }, icone(nom), texte));
  }
  peindre(choisi);
  return boite;
}

/** Interrupteur avec son texte. */
export function interrupteur(texte, valeur, sur) {
  const c = el('input', { type: 'checkbox', role: 'switch' });
  c.checked = valeur;
  c.addEventListener('change', () => sur(c.checked));
  return el('label.interrupteur', {}, el('span', {}, texte), c, el('i'));
}

// --- Textes ------------------------------------------------------------------------------------

export const nom = brut => {
  let s = (brut ?? '').split(/[\\/]/).pop().trim();
  while (/\.pdf$/i.test(s)) s = s.slice(0, -4).trim();
  return s || 'Document';
};
export const taille = o => o < 1e6 ? Math.max(1, Math.round(o / 1000)) + ' ko' : (o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
export const heure = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const jour = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
export const sansAccent = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const attendre = ms => new Promise(r => setTimeout(r, ms));
