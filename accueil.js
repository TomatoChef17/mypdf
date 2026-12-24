// L'accueil : reprendre sa lecture, et retrouver tous les PDF du PC.
import { PEUT, hote, installation } from './hote.js';
import { vignette } from './moteur.js';
import { bouton, dire, el, fermerDessus, feuille, heure, icone, jour, ligne, menu, nom, rond, sansAccent, taille } from './ui.js';
import * as donnees from './donnees.js';
import { AUTRE, BUREAU, MAIL, TELECHARGE, WHATSAPP, avancement, activite, nouveau, reglages } from './donnees.js';

const racine = document.getElementById('accueil');
const FILTRES = [
  ['tous', 'Tous', () => true],
  ['whatsapp', 'WhatsApp', d => d.origine === WHATSAPP],
  ['mail', 'Mails', d => d.origine === MAIL],
  ['telecharge', 'Téléchargements', d => d.origine === TELECHARGE],
  ['bureau', 'Bureau', d => d.origine === BUREAU],
  ['autre', 'Documents', d => d.origine === AUTRE],
  ['favoris', 'Favoris', d => d.favori],
];
const SOURCE = { [WHATSAPP]: ['whatsapp', 'vert'], [MAIL]: ['mail', 'bleu'], [TELECHARGE]: ['telecharge', 'gris'], [BUREAU]: ['bureau', 'gris'], [AUTRE]: ['document', 'gris'] };

let filtre = 'tous', demande = '', montres = 60, ouvrir, parDefaut = null, ruban = { id: null, a: 0 };
let gauche, puces, liste, champ;

export function monter(o) {
  ouvrir = o;
  gauche = el('div.colonne');
  puces = el('div.puces', { role: 'tablist' });
  champ = el('input', { type: 'search', placeholder: 'Chercher un document', spellcheck: false, 'aria-label': 'Chercher un document',
    oninput: () => { demande = champ.value.trim(); montres = 60; lister(); },
    onkeydown: e => {
      if (e.key === 'Escape' && champ.value) { champ.value = demande = ''; lister(); e.stopPropagation(); }
      if (e.key === 'Enter') liste.querySelector('.carte')?.click();
    } });
  liste = el('div.liste');
  racine.append(gauche, el('div.droite', {},
    el('div.tete', {}, puces, el('label.champ', {}, icone('chercher', 22), champ), rond('plus', 'Plus d’options', e => plus(e.currentTarget))),
    liste));
  racine.addEventListener('scroll', rallonger, { passive: true });
  liste.addEventListener('scroll', rallonger, { passive: true });
  donnees.surChangement(rafraichir);
  rafraichir();
  savoirDefaut();
}

export const chercher = () => { champ.focus(); champ.select(); };
export async function savoirDefaut() {
  parDefaut = await hote('defaut');
  peindreGauche();
}

let prevu;
export function rafraichir() {
  cancelAnimationFrame(prevu);
  prevu = requestAnimationFrame(() => { if (gauche && !racine.hidden) { peindreGauche(); lister(); } });
}

// --- Colonne de gauche --------------------------------------------------------------------------

function peindreGauche() {
  const d = donnees.derniers(1)[0];
  gauche.replaceChildren(
    el('div.marque', {}, el('img', { src: 'images/logo.png', alt: '', width: 40, height: 40 }), el('h1', {}, 'My PDF'),
      rond('aide', 'Mode d’emploi', () => hote('guide').then(ouvrir))),
    ...[d && reprise(d), conseil()].filter(Boolean),
    el('div.pousse'),
    el('button.grand', { type: 'button', title: 'Ouvrir un PDF (Ctrl+O)', onclick: choisir }, icone('ouvrir'), 'Ouvrir un PDF'),
  );
}

export async function choisir() {
  for (const c of await hote('choisir')) ouvrir(c);
}

/** Le document en cours, aux couleurs du logo. Le ruban descend à mesure qu'on avance. */
function reprise(d) {
  const encore = d.pages > 1 && d.page < d.pages - 1, a = avancement(d);
  const de = ruban.id === d.id ? ruban.a : 0;
  ruban = { id: d.id, a };
  const r = el('div.ruban', { 'aria-hidden': 'true' }, el('i'));
  r.style.setProperty('--a', de);
  requestAnimationFrame(() => requestAnimationFrame(() => r.style.setProperty('--a', a)));
  const feuille = el('div.apercu');
  vignette(d).then(v => v?.url && (feuille.style.backgroundImage = `url(${v.url})`));
  return el('button.reprise', { type: 'button', onclick: () => ouvrir(d.chemin), oncontextmenu: e => actions(e, d) },
    el('div.pochette', {}, feuille), r,
    el('div.dit', {}, el('small', {}, encore ? 'Reprendre la lecture' : 'Rouvrir'), el('strong', {}, d.nom),
      d.pages > 1 && el('span', {}, `Page ${d.page + 1} sur ${d.pages}`)));
}

/** Une seule carte de conseil à la fois. */
function conseil() {
  if (!installation.faite()) return installer();
  if (!parDefaut || parDefaut.oui || reglages.sansDefaut) return null;
  return el('div.conseil', {}, el('h3', {}, icone('verifie'), 'Ouvrir tes PDF avec My PDF'),
    el('p', {}, parDefaut.nom ? `Aujourd’hui, un double-clic les ouvre avec ${parDefaut.nom}.` : 'Un double-clic sur un PDF l’ouvrira ici.'),
    el('div.actions', {}, bouton(PEUT.web ? 'Voir comment' : 'Régler', regler, true),
      bouton('Plus tard', () => { reglages.sansDefaut = true; donnees.garder(); peindreGauche(); })));
}

/** Version web, encore dans un onglet du navigateur. */
function installer() {
  return el('div.conseil', {}, el('h3', {}, icone('bureau'), 'Installe My PDF'),
    el('p', {}, 'Elle aura son icône et sa propre fenêtre, et un double-clic sur un PDF l’ouvrira ici.'),
    installation.prete() ? el('div.actions', {}, bouton('Installer', () => installation.demander(), true))
      : el('p', {}, 'Clique sur l’icône d’installation, à droite dans la barre d’adresse du navigateur.'));
}

const etapes = (...l) => el('ol.etapes', {}, ...l.map(m => el('li', {}, el('span', {}, ...m))));
function regler() {
  if (PEUT.web) {
    const f = feuille('Ouvrir tes PDF avec My PDF', el('div', {}, el('p', {}, 'À faire une seule fois\u00a0:'),
      etapes(['Double-clique sur un PDF\u00a0: Windows demande avec quoi l’ouvrir'], ['Choisis ', el('b', {}, 'My PDF'), ', puis ', el('b', {}, 'Toujours')],
        ['Le navigateur vérifie\u00a0: coche ', el('b', {}, 'Mémoriser mon choix'), ', puis ', el('b', {}, 'Ouvrir')]),
      el('p', {}, 'Windows ne demande rien\u00a0? Clic droit sur le PDF, ', el('b', {}, 'Ouvrir avec'), ', puis ', el('b', {}, 'Choisir une autre application'), '.'),
      el('div.boutons', {}, bouton('J’ai compris', () => f.fermer(), true))));
    return;
  }
  const f = feuille('Ouvrir tes PDF avec My PDF', el('div', {},
    el('p', {}, 'Windows demande que ce choix vienne de toi. Sa page de réglages va s’ouvrir\u00a0:'),
    etapes(['Clique sur la ligne ', el('b', {}, '.pdf')], ['Choisis ', el('b', {}, 'My PDF')], ['Valide avec ', el('b', {}, 'Définir par défaut')]),
    el('div.boutons', {}, bouton('Annuler', () => f.fermer()), bouton('Ouvrir les réglages', () => { f.fermer(); hote('reglerDefaut'); }, true))));
}

// --- Liste --------------------------------------------------------------------------------------

function groupe(t) {
  const n = new Date(), minuit = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), j = 86400_000;
  if (t >= minuit) return 'Aujourd’hui';
  if (t >= minuit - j) return 'Hier';
  if (t >= minuit - 6 * j) return 'Cette semaine';
  if (t >= new Date(n.getFullYear(), n.getMonth(), 1).getTime()) return 'Ce mois-ci';
  if (new Date(t).getFullYear() === n.getFullYear()) return 'Cette année';
  return 'Plus ancien';
}

let choisis = [], cartes = new Map();
function lister() {
  const tous = donnees.documents();
  const la = FILTRES.filter(([k, , f]) => k === 'tous' || (tous.some(f) && (PEUT.parcourir || k === 'favoris')));
  if (!la.some(([k]) => k === filtre)) filtre = 'tous';
  puces.replaceChildren(...(la.length > 2 || filtre !== 'tous' || la[1]?.[0] === 'favoris' ? la : la.slice(0, tous.length && PEUT.parcourir ? 2 : 0)).map(([k, t]) =>
    el('button.puce' + (k === filtre ? '.choisie' : ''), { type: 'button', role: 'tab', 'aria-selected': k === filtre,
      onclick: () => { filtre = k; montres = 60; liste.scrollTop = 0; lister(); } }, t)));
  const mots = sansAccent(demande).split(/\s+/).filter(Boolean);
  const garde = FILTRES.find(([k]) => k === filtre)[2];
  choisis = tous.filter(d => garde(d) && mots.every(m => sansAccent(d.nom + ' ' + (d.source ?? '')).includes(m)));
  peindreListe(tous.length);
}

function peindreListe(total) {
  if (!choisis.length) {
    liste.replaceChildren(el('div.vide', {}, demande ? el('p', {}, `Aucun document ne correspond à «\u00a0${demande}\u00a0»`)
      : donnees.cherche ? el('p', {}, 'Recherche des PDF du PC…')
        : total ? el('p', {}, 'Aucun document dans cette catégorie')
          : [el('img', { src: 'images/logo.png', alt: '', width: 96, height: 96 }), el('h2', {}, 'Tes PDF arriveront ici'),
            el('p', {}, 'Double-clique sur un PDF, dépose-le dans cette fenêtre, ou clique sur «\u00a0Ouvrir un PDF\u00a0».')]));
    return;
  }
  const frag = [], neuves = new Map();
  let g = null, grille;
  for (const d of choisis.slice(0, montres)) {
    const n = groupe(activite(d));
    if (n !== g) { frag.push(el('h3.groupe', {}, n), grille = el('div.grille')); g = n; }
    // Une carte déjà à l'écran est reprise telle quelle : pas de clignotement.
    const cle = [d.id, d.nom, d.favori, d.ouvert, d.page, nouveau(d), d.date].join('|');
    const c = cartes.get(cle) ?? carte(d);
    neuves.set(cle, c);
    grille.append(c);
  }
  cartes = neuves;
  liste.replaceChildren(...frag);
}

function rallonger() {
  const e = racine.scrollHeight > racine.clientHeight + 4 ? racine : liste;
  if (montres < choisis.length && e.scrollTop + e.clientHeight > e.scrollHeight - 900) { montres += 60; peindreListe(1); }
}

const rang = b => {
  const r = b.getBoundingClientRect(), loin = r.bottom < 0 ? -r.bottom : Math.max(0, r.top - innerHeight);
  return loin * 10 + Math.max(0, r.top) + r.left / 1e4;
};
const oeil = new IntersectionObserver(es => {
  for (const e of es) {
    e.target.vue = e.isIntersecting;
    if (e.isIntersecting && !e.target.faite) {
      e.target.faite = true;
      vignette(e.target.doc, () => e.target.vue && rang(e.target)).then(v => v ? habiller(e.target, v) : (e.target.faite = false));
    }
  }
}, { rootMargin: '300px', scrollMargin: '400px' });

function habiller(b, v) {
  if (v.url) { b.style.backgroundImage = `url(${v.url})`; b.classList.toggle('couche', v.ratio > 1); b.replaceChildren(); }
  else if (v.cadenas) b.replaceChildren(icone('cadenas', 30));
  else if (v.abime) b.replaceChildren(icone('alerte', 30));
}

function carte(d) {
  const [ic, couleur] = SOURCE[d.origine] ?? SOURCE[AUTRE];
  const quand = activite(d) >= new Date().setHours(0, 0, 0, 0) ? heure(activite(d)) : jour(activite(d));
  const img = el('div.page', {}, icone(d.nuage ? 'nuage' : 'document', 30));
  img.doc = d;
  oeil.observe(img);
  return el('button.carte', { type: 'button', title: `${d.nom}\n${d.source ? d.source + ', ' : ''}${taille(d.taille ?? 0)}`,
    onclick: e => ouvrir(d.chemin, e.ctrlKey), onauxclick: e => e.button === 1 && ouvrir(d.chemin, true), oncontextmenu: e => actions(e, d) },
  img, el('span.nom', {}, d.nom),
  el('span.detail', {}, el('i.' + couleur, {}, icone(ic, 15)), d.favori && el('i.or', {}, icone('etoile_pleine', 15)),
    nouveau(d) ? el('em', {}, 'Nouveau') : el('span', {}, quand)));
}

// --- Actions sur un document --------------------------------------------------------------------

export function actions(e, d) {
  e.preventDefault();
  menu({ x: e.clientX, y: e.clientY }, [
    ['document', 'Ouvrir', () => ouvrir(d.chemin)],
    PEUT.fenetre && ['fenetre', 'Ouvrir dans une nouvelle fenêtre', () => hote('fenetre', { chemin: d.chemin })],
    null,
    ['partager', 'Partager…', () => partager(d)],
    PEUT.copier && ['copier', 'Copier le fichier', () => copier(d.chemin)],
    PEUT.dossier && ['dossier', 'Afficher dans le dossier', () => montrer(d)],
    !PEUT.dossier && ['enregistrer', 'Enregistrer une copie…', () => enregistrer(d)],
    null,
    [d.favori ? 'etoile_pleine' : 'etoile', d.favori ? 'Retirer des favoris' : 'Mettre en favori', () => donnees.favori(d, !d.favori)],
    ...(d.ouvert ? [['historique', 'Retirer de l’historique', () => { donnees.oublier(d); dire('Retiré de l’historique'); }]] : []),
  ]);
}

export const montrer = d => hote('montrer', { chemin: d.origineChemin ?? d.chemin }).catch(() => hote('montrer', { chemin: d.chemin }))
  .catch(() => dire('Le fichier n’est plus à cet endroit.'));
export async function copier(chemin) {
  await hote('copierFichier', { chemin });
  dire('Fichier copié : colle-le avec Ctrl+V dans un mail ou dans WhatsApp');
}

export function partager(d) {
  const f = feuille('Partager ce PDF', el('div', {},
    ligne('envoyer', 'Envoyer à…', () => { f.fermer(); hote('partager', { chemin: d.chemin, nom: d.nom }).catch(() => PEUT.copier ? copier(d.chemin) : enregistrer(d)); },
      'WhatsApp, Outlook, Teams ou un appareil proche'),
    PEUT.copier && ligne('copier', 'Copier le fichier', () => { f.fermer(); copier(d.chemin); }, 'Colle-le ensuite avec Ctrl+V dans un mail ou dans WhatsApp'),
    PEUT.dossier && ligne('dossier', 'Afficher dans le dossier', () => { f.fermer(); montrer(d); }, 'Pour le glisser où tu veux'),
    ligne('enregistrer', 'Enregistrer une copie…', () => { f.fermer(); enregistrer(d); })));
}

async function enregistrer(d) {
  const c = await hote('copie', { chemin: d.chemin, nom: d.nom });
  if (c) dire(`Enregistré : ${nom(c)}`);
}

function plus(b) {
  menu(b, [
    PEUT.parcourir && ['nouveau_dossier', 'Ajouter un dossier à la liste…', async () => {
      const c = await hote('ajouterDossier');
      if (c) dire(`Dossier ajouté : ${c}`);
    }],
    PEUT.parcourir && ['dossier', 'Dossiers affichés…', dossiers],
    PEUT.parcourir ? null : false,
    ['verifie', 'Ouvrir tes PDF avec My PDF…', regler],
    ['clavier', 'Raccourcis clavier', raccourcis, 'F1'],
    ['aide', 'Mode d’emploi', () => hote('guide').then(ouvrir)],
  ]);
}

async function dossiers() {
  const l = await hote('dossiers');
  const boite = el('div', {}, el('p', {}, 'My PDF liste les PDF de ces dossiers. Il ne les déplace pas.'),
    ...l.map(d => el('div.rangee', {}, icone('dossier'), el('span', {}, el('b', {}, d.nom), el('small', {}, d.chemin)),
      d.ajoute && rond('fermer', 'Ne plus afficher', async () => { await hote('retirerDossier', { chemin: d.chemin }); fermerDessus(); dossiers(); }))));
  feuille('Dossiers affichés', boite);
}

export function raccourcis() {
  const L = [['Ouvrir un PDF', 'Ctrl O'], ['Chercher', 'Ctrl F'], ['Aller à la page', 'Ctrl G'], ['Imprimer', 'Ctrl P'], ['Enregistrer une copie', 'Ctrl S'],
    ['Zoomer, dézoomer', 'Ctrl molette'], ['Largeur du texte', 'Ctrl 2'], ['Page entière', 'Ctrl 0'], ['Plein écran', 'F11'], ['Panneau des pages', 'F4'],
    ['Revenir après un lien', 'Alt ←'], ['Onglet suivant', 'Ctrl Tab'], ['Fermer l’onglet', 'Ctrl W'], ['Accueil', 'Ctrl Maj A'], ['Page suivante, précédente', 'Espace, Maj Espace']];
  feuille('Raccourcis clavier', el('dl.touches', {}, ...L.flatMap(([a, k]) => [el('dt', {}, a), el('dd', {}, ...k.split(/(, )/).flatMap(x => x === ', ' ? x : x.split(' ').map(t => el('kbd', {}, t))))])));
}
