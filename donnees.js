// Ce que l'application sait des PDF : ceux que Windows a trouvés, et ceux qu'on a déjà ouverts.
import { PEUT, hote, quand } from './hote.js';
import { nom } from './ui.js';

export const AUTRE = 0, WHATSAPP = 1, MAIL = 2, TELECHARGE = 3, BUREAU = 4;
const TROIS_JOURS = 3 * 86400_000;

let trouves = [];
let connus = [];
export let cherche = true;
export const reglages = {
  papier: 'blanc', mode: 'defiler', pages: 'auto', couverture: false, texte: 18, vitesse: 0, signature: null,
  sansDefaut: false,
};
const suivi = new Set();

/** Prévient quand la liste change. */
export const surChangement = f => suivi.add(f);
const prevenir = () => suivi.forEach(f => f());

export async function charger() {
  const [h, r] = await Promise.all([hote('relire', { nom: 'historique' }), hote('relire', { nom: 'reglages' })]);
  try { connus = JSON.parse(h) ?? []; } catch { connus = []; }
  try { Object.assign(reglages, JSON.parse(r) ?? {}); } catch { /* premiers pas */ }
  for (const d of connus) formes.set(d.id, forme(d));
  quand('documents', recevoir);
  hote('lister').then(recevoir);
}

function recevoir(l) {
  trouves = l;
  cherche = false;
  prevenir();
}

// Deux fenêtres ouvertes partagent le même historique : chacune raconte à l'autre ce qui a changé.
const fil = new BroadcastChannel('donnees'), formes = new Map();
fil.onmessage = ({ data }) => {
  if (data.reglages) Object.assign(reglages, data.reglages);
  if (data.oublie) connus = connus.filter(x => x.id !== data.oublie);
  for (const r of data.fiches ?? []) {
    const d = connus.find(x => x.id === r.id || meme(x.chemin, r.chemin));
    if (!d) connus.push(r); else if ((r.maj ?? 0) > (d.maj ?? 0)) Object.assign(d, r, { id: d.id });
    formes.set((d ?? r).id, forme(d ?? r));
  }
  prevenir();
};
const forme = ({ maj, ...d }) => JSON.stringify(d);

let minuterie;
export function garder() {
  clearTimeout(minuterie);
  minuterie = setTimeout(maintenant, 500);
}
/** Écrit tout de suite (fermeture de la fenêtre). */
export function maintenant() {
  clearTimeout(minuterie);
  if (connus.length > 600) {
    const anciens = connus.filter(d => !d.favori).sort((a, b) => b.ouvert - a.ouvert).slice(500);
    connus = connus.filter(d => !anciens.includes(d));
  }
  const fiches = connus.filter(d => formes.get(d.id) !== forme(d));
  for (const d of fiches) { d.maj = Date.now(); formes.set(d.id, forme(d)); }
  fil.postMessage({ fiches, reglages });
  return Promise.all([hote('garder', { nom: 'historique', texte: JSON.stringify(connus) }), hote('garder', { nom: 'reglages', texte: JSON.stringify(reglages) })]);
}

const meme = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();

/** Tous les documents, du plus récent au plus ancien. */
export function documents() {
  const parChemin = new Map(connus.map(d => [d.chemin.toLowerCase(), d]));
  for (const d of connus) if (d.origineChemin) parChemin.set(d.origineChemin.toLowerCase(), d);
  const vus = new Set(), out = [];
  for (const t of trouves) {
    const c = parChemin.get(t.chemin.toLowerCase());
    if (c) {
      if (vus.has(c)) continue;
      vus.add(c);
      c.absent = false;
      out.push(c);
    } else {
      out.push({ ...t, id: 'f:' + t.chemin, nom: nom(t.chemin), ouvert: 0, page: 0, pages: 0 });
    }
  }
  for (const c of connus) if (!vus.has(c) && !c.absent) out.push(c);
  return out.sort((a, b) => activite(b) - activite(a));
}
export const activite = d => Math.max(d.date ?? 0, d.ouvert ?? 0);
export const nouveau = d => !d.ouvert && [WHATSAPP, MAIL, TELECHARGE].includes(d.origine) && Date.now() - d.date < TROIS_JOURS;

/** Avancement de lecture, de 0 à 1. */
export const avancement = d => d.pages <= 1 ? (d.ouvert ? 1 : 0) : Math.max(0, Math.min(1, Math.max(d.page + 1, d.lu ?? 0) / d.pages));

/** Écarte les documents déjà ouverts dont le fichier a disparu depuis. */
export async function verifier() {
  if (!connus.length) return;
  const la = await hote('existent', { chemins: connus.map(d => d.chemin) });
  let change = false;
  connus.forEach((d, i) => { if (!!d.absent === la[i]) { d.absent = !la[i]; change = true; } });
  if (change) prevenir();
}

/** Fiche du document qu'on ouvre : la sienne s'il est connu, sinon une neuve. */
export function fiche(recu) {
  const { chemin, origineChemin, taille, date, origine, source } = recu;
  let d = connus.find(x => meme(x.chemin, chemin) || (origineChemin && meme(x.origineChemin, origineChemin)));
  if (!d) {
    d = { chemin, taille, date, origine, source, id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nom: nom(chemin), page: 0, pages: 0 };
    if (origineChemin) d.origineChemin = origineChemin;
    connus.push(d);
  } else if (d.taille !== taille || d.chemin !== chemin) {
    // Même nom, mais le fichier a été remplacé depuis.
    Object.assign(d, { chemin, taille, date });
  }
  d.absent = false;
  d.ouvert = Date.now();
  garder();
  prevenir();
  return d;
}

export function oublier(d) {
  connus = connus.filter(x => x.id !== d.id);
  fil.postMessage({ oublie: d.id });
  if (PEUT.web) hote('oublier', { chemin: d.chemin });
  garder();
  prevenir();
}
export function favori(d, oui) {
  if (!connus.some(x => x.id === d.id)) {
    d = { ...d, id: 'c' + Date.now().toString(36) };
    connus.push(d);
  }
  connus.find(x => x.id === d.id).favori = oui;
  garder();
  prevenir();
}
export const changer = () => { garder(); prevenir(); };
export const derniers = n => connus.filter(d => d.ouvert && !d.absent).sort((a, b) => b.ouvert - a.ouvert).slice(0, n);
