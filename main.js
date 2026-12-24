// Les onglets, le clavier, et les PDF que Windows nous confie.
import { PEUT, deposer, hote, quand } from './hote.js';
import { dire, el, fermerDessus, icone, quelqueChoseOuvert, relire, rond, surLecture, taire } from './ui.js';
import * as donnees from './donnees.js';
import * as accueil from './accueil.js';
import { Lecteur } from './lecteur.js';

const barre = document.getElementById('onglets'), page = document.getElementById('accueil'), scene = document.getElementById('lecteurs');
const app = {
  ouverts: [],
  actif: null,

  /** @param derriere garde l'écran actuel devant (Ctrl+clic) */
  async ouvrir(chemin, derriere = false, suite = null) {
    let recu;
    try {
      recu = await hote('accueillir', { chemin });
    } catch {
      dire('Ce fichier est introuvable.');
      return;
    }
    const deja = app.ouverts.find(l => l.d.chemin.toLowerCase() === recu.chemin.toLowerCase());
    if (deja) { if (!derriere) app.aller(deja); return; }
    const d = Object.assign(donnees.fiche(recu), suite);
    const l = new Lecteur(d, app);
    app.ouverts.push(l);
    scene.append(l.racine);
    if (derriere) { app.titres(); dire(`Ouvert dans un onglet : ${d.nom}`); } else app.aller(l);
    // Sans attendre la fin : un PDF qui demande son mot de passe ne bloque pas les suivants.
    l.ouvrir().then(() => hote('recent', { chemin: d.chemin })).catch(() => {});
  },

  aller(l) {
    if (app.actif?.ecran) app.actif.pleinEcran(false);
    if (app.actif !== l) taire();
    app.actif = l;
    page.hidden = !!l;
    for (const x of app.ouverts) x.montrer(x === l);
    app.titres();
    if (!l) { accueil.rafraichir(); donnees.verifier(); }
  },

  fermer(l) {
    const i = app.ouverts.indexOf(l);
    if (i < 0) return;
    app.ouverts.splice(i, 1);
    l.fermer();
    donnees.changer();
    if (app.actif === l) { app.actif = null; app.aller(app.ouverts[Math.min(i, app.ouverts.length - 1)] ?? null); } else app.titres();
  },

  regler() { app.ouverts.forEach(l => l.regler()); },

  /** Redessine la barre d'onglets et le titre de la fenêtre. */
  titres() {
    if (app.prevu) return;
    app.prevu = requestAnimationFrame(() => {
      app.prevu = null;
      const a = app.actif;
      barre.hidden = !app.ouverts.length;
      const nomFenetre = a ? `${a.d.nom} - My PDF` : 'My PDF';
      if (app.nomFenetre !== nomFenetre) { app.nomFenetre = document.title = nomFenetre; hote('titre', { texte: nomFenetre }); }
      if (barre.hidden) return;
      const onglet = (l, contenu, titre) => el('div.onglet' + (l === a ? '.ici' : ''), { role: 'tab', tabindex: '0', 'aria-selected': l === a, title: titre,
        onclick: () => app.aller(l), onauxclick: e => l && e.button === 1 && app.fermer(l),
        onkeydown: e => (e.key === 'Enter' || e.key === ' ') && app.aller(l) }, ...contenu);
      const signature = app.ouverts.map(l => l.d.id + l.d.nom).join() + '|' + (a?.d.id ?? '');
      if (signature !== app.signature) {
        app.signature = signature;
        app.lieu = el('button.lieu', { type: 'button', title: 'Aller à la page (Ctrl+G)', onclick: () => app.actif?.allerA() });
        app.etoile = el('span');
        barre.replaceChildren(
          el('div.rail', { role: 'tablist' }, onglet(null, [el('img', { src: 'images/logo.png', alt: '', width: 22, height: 22 }), el('span', {}, 'Accueil')], 'Accueil (Ctrl+Maj+A)'),
            ...app.ouverts.map(l => onglet(l, [el('span', {}, l.d.nom), el('button.croix', { type: 'button', 'aria-label': `Fermer ${l.d.nom}`, onclick: e => { e.stopPropagation(); app.fermer(l); } }, icone('fermer', 16))], l.d.nom)),
            rond('ajouter', 'Ouvrir un PDF (Ctrl+O)', () => accueil.choisir())),
          ...(a ? [el('div.cote', {}, app.lieu, app.etoile, rond('plus', 'Plus d’options', e => app.actif.plus(e.currentTarget)))] : []));
        barre.querySelector('.ici')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      if (a) {
        app.lieu.textContent = a.ou();
        const e = rond(a.d.favori ? 'etoile_pleine' : 'etoile', a.d.favori ? 'Retirer des favoris' : 'Mettre en favori', () => { donnees.favori(a.d, !a.d.favori); app.titres(); }, a.d.favori ? '.or' : '');
        if (app.etoile.title !== e.title) { app.etoile.replaceWith(e); app.etoile = e; }
      }
    });
  },
};
window.app = app;

// Après un clic dans la barre ou sur un onglet, les flèches et Espace font de nouveau défiler la page.
surLecture(() => app.actif && (app.actif.seul?.racine ?? app.actif.defil));
addEventListener('click', e => {
  if (e.detail && !quelqueChoseOuvert() && e.target.closest?.('.pilule, #onglets, .panneau') && !document.activeElement?.matches('input, textarea, select')) relire();
});

// --- Clavier --------------------------------------------------------------------------------------

addEventListener('keydown', e => {
  const ctrl = e.ctrlKey, k = e.key.toLowerCase(), l = app.actif;
  const dansChamp = e.target.matches?.('input, textarea, select, [contenteditable]');
  if (k === 'escape') {
    if (fermerDessus() || l?.touche(e)) e.preventDefault();
    return;
  }
  // Sans programme derrière, la fenêtre sait déjà se fermer toute seule.
  if (PEUT.web && !l && ctrl && k === 'w') return;
  if (!PEUT.web && e.altKey && k === 'f4') { e.preventDefault(); hote('fermer'); return; }
  if (quelqueChoseOuvert()) return;
  const faire = f => { e.preventDefault(); f(); };
  if (ctrl && k === 'o') return faire(() => accueil.choisir());
  if (ctrl && k === 'w') return faire(() => l ? app.fermer(l) : hote('fermer'));
  if (ctrl && k === 'tab') {
    const t = [null, ...app.ouverts], i = t.indexOf(l);
    return faire(() => app.aller(t[(i + (e.shiftKey ? -1 : 1) + t.length) % t.length]));
  }
  if (ctrl && e.shiftKey && k === 'a') return faire(() => app.aller(null));
  if (k === 'f1') return faire(accueil.raccourcis);
  if (k === 'f11') return faire(() => l?.pleinEcran());
  if (ctrl && k === 'f' && !l) return faire(accueil.chercher);
  if (dansChamp && !ctrl && !/^f\d+$/.test(k)) return;
  if (dansChamp && ctrl && ['c', 'v', 'x', 'a', 'z', 'y'].includes(k)) return;
  if (l?.touche(e)) e.preventDefault();
});

// Le menu du navigateur (« Recharger », « Précédent »…) n'a rien à faire ici, sauf pour coller dans un champ.
addEventListener('contextmenu', e => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });

// --- Fichiers déposés sur la fenêtre --------------------------------------------------------------

addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('depot'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('depot'); });
addEventListener('drop', e => {
  document.body.classList.remove('depot');
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  deposer([...e.dataTransfer.files]);
});

// --- Démarrage ------------------------------------------------------------------------------------

quand('ouvrir', async l => { for (const c of l) await app.ouvrir(c); });
quand('installation', () => accueil.rafraichir());
quand('devant', () => { if (!app.actif) { donnees.verifier(); accueil.savoirDefaut(); } });
quand('ecran', d => { if (!d.oui && app.actif?.ecran) app.actif.pleinEcran(false); });
quand('partir', () => donnees.maintenant().finally(() => hote('parti')));
addEventListener('pagehide', () => donnees.maintenant());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
function theme() {
  const c = getComputedStyle(document.documentElement);
  hote('theme', { sombre: matchMedia('(prefers-color-scheme: dark)').matches, fond: c.getPropertyValue('--fond').trim(), encre: c.getPropertyValue('--encre').trim() });
}

theme();
await donnees.charger();
accueil.monter((chemin, derriere) => app.ouvrir(chemin, derriere));
donnees.verifier();
document.body.classList.add('pret');
for (const c of await hote('pret')) await app.ouvrir(c);
