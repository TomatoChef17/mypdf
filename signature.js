// Signer un PDF : on dessine sa signature une fois, puis on la glisse où il faut. L'original ne
// change jamais : la signature va dans une copie.
import { PDFDocument, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from './pdflib.js';
import { PEUT, ecrire, hote } from './hote.js';
import { bouton, dire, el, feuille, ligne, nom } from './ui.js';
import * as donnees from './donnees.js';
import { reglages } from './donnees.js';
import { copier, partager } from './accueil.js';

const BLEU = '#12307A', NOIR = '#15151A';
const police = new FontFace('Ecriture', 'url(polices/ecriture.woff2)');
document.fonts.add(police);

/** Trace les traits d'une signature ; x, y et épaisseur sont en parts de la largeur du cadre. */
function tracer(c, traits, encre, dx, dy, k) {
  c.fillStyle = c.strokeStyle = encre;
  c.lineCap = c.lineJoin = 'round';
  for (const t of traits) {
    if (t.length === 1) { c.beginPath(); c.arc(dx + t[0][0] * k, dy + t[0][1] * k, t[0][2] * k / 1.6, 0, 7); c.fill(); continue; }
    for (let i = 1; i < t.length; i++) {
      const [a, b] = [t[i - 1], t[i]], p = t[i - 2] ?? a, m = [(p[0] + a[0]) / 2, (p[1] + a[1]) / 2], n = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      c.lineWidth = Math.max(0.4, (a[2] + b[2]) / 2 * k);
      c.beginPath();
      c.moveTo(dx + (i === 1 ? a[0] : m[0]) * k, dy + (i === 1 ? a[1] : m[1]) * k);
      c.quadraticCurveTo(dx + a[0] * k, dy + a[1] * k, dx + n[0] * k, dy + n[1] * k);
      if (i === t.length - 1) c.lineTo(dx + b[0] * k, dy + b[1] * k);
      c.stroke();
    }
  }
}

/** Recadre au plus près et ramène la largeur à 1. */
function rogner({ traits, encre }) {
  let g = 9, h = 9, d = -9, b = -9;
  for (const t of traits) for (const [x, y, e] of t) { g = Math.min(g, x - e); h = Math.min(h, y - e); d = Math.max(d, x + e); b = Math.max(b, y + e); }
  const l = Math.max(0.02, d - g);
  return { encre, ratio: (b - h) / l, traits: traits.map(t => t.map(([x, y, e]) => [(x - g) / l, (y - h) / l, e / l].map(v => Math.round(v * 1e4) / 1e4))) };
}

// --- Dessiner -----------------------------------------------------------------------------------

function dessiner(surFait, surAbandon) {
  const s = { traits: [], encre: BLEU };
  const L = 560, H = 240, r = Math.max(2, devicePixelRatio);
  const toile = el('canvas.ardoise', { width: L * r, height: H * r, 'aria-label': 'Signe ici' });
  const c = toile.getContext('2d');
  const peindre = () => {
    c.setTransform(r, 0, 0, r, 0, 0);
    c.clearRect(0, 0, L, H);
    c.fillStyle = '#D9CBCE';
    c.fillRect(32, H * 0.76, L - 64, 1.4);
    if (!s.traits.length) {
      c.fillStyle = '#8A777D';
      c.font = '15px "Segoe UI Variable Text","Segoe UI",sans-serif';
      c.textAlign = 'center';
      c.fillText('Signe ici, avec la souris, le doigt ou un stylet', L / 2, H * 0.45);
    }
    tracer(c, s.traits, s.encre, 0, 0, L);
  };
  let trait = null, dernier;
  const point = e => {
    const b = toile.getBoundingClientRect(), x = (e.clientX - b.left) * L / b.width, y = (e.clientY - b.top) * L / b.width;
    if (!trait) { trait = [[x / L, y / L, 3 / L]]; s.traits.push(trait); dernier = { x, y, t: e.timeStamp, w: 3 }; return; }
    const d = Math.hypot(x - dernier.x, y - dernier.y);
    if (d < 1.2) return;
    const v = d / Math.max(1, e.timeStamp - dernier.t);
    const vise = e.pointerType === 'pen' ? 1.2 + 4 * e.pressure : Math.max(1.6, 4.2 - v * 1.4);
    dernier = { x, y, t: e.timeStamp, w: dernier.w + (vise - dernier.w) * 0.35 };
    trait.push([x / L, y / L, dernier.w / L]);
  };
  toile.addEventListener('pointerdown', e => { if (e.button) return; toile.setPointerCapture(e.pointerId); trait = null; point(e); peindre(); });
  toile.addEventListener('pointermove', e => { if (!trait) return; (e.getCoalescedEvents?.() ?? [e]).forEach(point); peindre(); });
  toile.addEventListener('pointerup', () => { trait = null; });
  toile.addEventListener('pointercancel', () => { trait = null; });
  const encres = [[BLEU, 'Encre bleue'], [NOIR, 'Encre noire']].map(([v, t]) => el('button.encre' + (v === s.encre ? '.choisie' : ''), { type: 'button', title: t, style: `--e:${v}`,
    onclick: e => { s.encre = v; encres.forEach(b => b.classList.toggle('choisie', b === e.currentTarget)); peindre(); } }));
  let fait = false;
  const f = feuille('Ta signature', el('div', {}, toile, el('div.boutons', {}, ...encres, el('span.pousse'),
    bouton('Effacer', () => { s.traits = []; peindre(); }),
    bouton('Utiliser', () => {
      if (!s.traits.length) { dire('Dessine d’abord ta signature'); return; }
      fait = true;
      f.fermer();
      reglages.signature = rogner(s);
      donnees.garder();
      surFait();
    }, true))), { large: true, surFermer: () => { if (!fait) surAbandon(); } });
  peindre();
}

// --- Poser --------------------------------------------------------------------------------------

export function signer(l, ou = null) {
  if (l.pose) return;
  l.pose = true;
  const fin = () => { l.pose = false; l.outils(); };
  const poser = () => new Pose(l, ou, fin, () => dessiner(poser, fin));
  if (reglages.signature) poser(); else dessiner(poser, fin);
}

class Pose {
  constructor(l, ou, fin, refaire) {
    this.l = l;
    this.fin = fin;
    this.lu = this.date = false;
    this.toile = el('canvas');
    this.boite = el('div.pose', { tabindex: '0', title: 'Glisse la signature à sa place' }, this.toile, el('i'));
    this.voile = el('div.voile-pose', {}, this.boite);
    l.scene.insertBefore(this.voile, l.bulle);
    const r = l.scene.getBoundingClientRect();
    this.w = 230;
    this.#mesurer();
    this.x = (ou ? ou.x - r.left : r.width / 2) - this.w / 2;
    this.y = (ou ? ou.y - r.top : r.height * 0.45) - this.h / 2;
    this.#tenir();
    this.#peindre();
    this.#bouger();
    this.voile.addEventListener('wheel', e => { if (!e.ctrlKey) l.defil.scrollBy(e.deltaX, e.deltaY); else e.preventDefault(); }, { passive: false });
    this.touche = e => {
      const pas = e.shiftKey ? 10 : 2, m = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
      if (e.key === 'Escape') this.annuler(); else if (e.key === 'Enter') this.valider(); else if (m) { this.x += m[0]; this.y += m[1]; this.#placer(); } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', this.touche, true);
    const option = (texte, cle) => el('button.puce', { type: 'button', 'aria-pressed': false, onclick: e => {
      this[cle] = !this[cle];
      e.currentTarget.classList.toggle('choisie', this[cle]);
      e.currentTarget.setAttribute('aria-pressed', this[cle]);
      const bas = this.y + this.h;
      this.#mesurer();
      if (cle === 'lu') this.y = bas - this.h;
      this.#peindre();
    } }, texte);
    this.oui = bouton('Signer ici', () => this.valider(), true);
    l.pilule.className = 'pilule signature';
    l.pilule.replaceChildren(option('Lu et approuvé', 'lu'), option('Date', 'date'),
      el('button.lien', { type: 'button', onclick: () => { this.#ranger(); refaire(); } }, 'Refaire'), el('span.pousse'), bouton('Annuler', () => this.annuler()), this.oui);
    this.boite.focus({ preventScroll: true });
  }

  /** Hauteurs du cadre : la mention, la signature, la date. */
  #mesurer() {
    const s = reglages.signature, t = this.w * 0.125;
    this.hs = this.w * s.ratio;
    this.haut = this.lu ? t * 1.35 : 0;
    this.h = this.haut + this.hs + (this.date ? t * 1.45 : 0);
    this.corps = t;
  }
  #dessin(k) {
    const s = reglages.signature, c = this.toile.getContext('2d');
    this.toile.width = Math.ceil(this.w * k);
    this.toile.height = Math.ceil(this.h * k);
    c.scale(k, k);
    tracer(c, s.traits, s.encre, 0, this.haut, this.w);
    c.font = `${this.corps}px Ecriture`;
    c.textBaseline = 'alphabetic';
    if (this.lu) c.fillText('Lu et approuvé', 0, this.corps * 0.98);
    if (this.date) c.fillText('le ' + new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), 0, this.haut + this.hs + this.corps * 1.15);
  }
  async #peindre() {
    await police.load();
    this.#dessin(devicePixelRatio * 1.5);
    this.#placer();
  }
  #placer() {
    const r = this.l.scene.getBoundingClientRect();
    this.x = Math.max(4 - this.w * 0.5, Math.min(r.width - this.w * 0.5, this.x));
    this.y = Math.max(4, Math.min(r.height - this.h * 0.6, this.y));
    Object.assign(this.boite.style, { left: this.x + 'px', top: this.y + 'px', width: this.w + 'px', height: this.h + 'px' });
  }
  /** Garde la signature entière sur une page : à cheval sur deux, elle serait coupée. */
  #tenir() {
    const s = this.l.scene.getBoundingClientRect(), cx = s.left + this.x + this.w / 2, cy = s.top + this.y + this.h / 2;
    const loin = r => Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom));
    const p = this.l.viewer._pages.map(v => v.div.getBoundingClientRect()).filter(r => r.width && r.bottom > s.top && r.top < s.bottom).sort((a, b) => loin(a) - loin(b))[0];
    if (!p) return;
    const dans = (v, de, a, t) => a - de < t ? (de + a - t) / 2 : Math.max(de, Math.min(a - t, v));
    this.x = dans(s.left + this.x, p.left + 6, p.right - 6, this.w) - s.left;
    this.y = dans(s.top + this.y, p.top + 6, p.bottom - 6, this.h) - s.top;
  }
  #bouger() {
    this.boite.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      this.boite.setPointerCapture(e.pointerId);
      const coin = e.target.tagName === 'I', x0 = e.clientX, y0 = e.clientY, a = { x: this.x, y: this.y, w: this.w };
      const bouge = m => {
        if (coin) { this.w = Math.max(70, Math.min(700, a.w + m.clientX - x0)); this.#mesurer(); }
        else { this.x = a.x + m.clientX - x0; this.y = a.y + m.clientY - y0; }
        this.#placer();
      };
      const fin = () => { this.boite.removeEventListener('pointermove', bouge); this.#tenir(); if (coin) this.#peindre(); else this.#placer(); };
      this.boite.addEventListener('pointermove', bouge);
      this.boite.addEventListener('pointerup', fin, { once: true });
      this.boite.addEventListener('pointercancel', fin, { once: true });
    });
  }

  #ranger() {
    removeEventListener('keydown', this.touche, true);
    this.voile.remove();
  }
  annuler() { this.#ranger(); this.fin(); }

  async valider() {
    this.#tenir();
    this.#placer();
    const l = this.l, b = this.toile.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const vue = l.viewer._pages.find(p => { const r = p.div.getBoundingClientRect(); return r.width && cx > r.left && cx < r.right && cy > r.top && cy < r.bottom; });
    if (!vue) { dire('Place la signature sur une page'); return; }
    if (this.occupe) return;
    this.occupe = true;
    this.oui.disabled = true;
    try {
      const r = vue.div.getBoundingClientRect(), pt = (x, y) => vue.getPagePoint(x - r.left, y - r.top);
      const bg = pt(b.left, b.bottom), bd = pt(b.right, b.bottom), hg = pt(b.left, b.top);
      const large = Math.hypot(bd[0] - bg[0], bd[1] - bg[1]);
      this.#dessin(Math.min(8, large / 72 * 400 / this.w));
      const png = new Uint8Array(await (await new Promise(o => this.toile.toBlob(o, 'image/png'))).arrayBuffer());
      const octets = await ajouter(await l.octets(), vue.id - 1, png, [bd[0] - bg[0], bd[1] - bg[1], hg[0] - bg[0], hg[1] - bg[1], bg[0], bg[1]]);
      const d = l.d, base = d.nom.replace(/ \(signé\)( \d+)?$/, '');
      const chemin = await ecrire({ nom: `${base} (signé)`, pres: d.origineChemin ?? d.chemin }, octets);
      this.#ranger();
      this.fin();
      await l.app.ouvrir(chemin, false, { page: d.page, haut: d.haut, gauche: d.gauche, zoom: d.zoom, origine: d.origine, source: 'Signé' });
      const n = { ...d, chemin, origineChemin: null, nom: nom(chemin) };
      const f = feuille('PDF signé', el('div', {}, el('p', {}, `C’est une copie\u00a0: l’original n’a pas changé. Elle s’appelle «\u00a0${nom(chemin)}\u00a0»${PEUT.web ? ' et t’attend dans tes Téléchargements' : ''}.`),
        ligne('envoyer', 'Partager ce PDF', () => { f.fermer(); partager(n); }), PEUT.copier && ligne('copier', 'Copier le fichier', () => { f.fermer(); copier(chemin); }, 'Colle-le avec Ctrl+V dans un mail ou dans WhatsApp'),
        PEUT.dossier && ligne('dossier', 'Afficher dans le dossier', () => { f.fermer(); hote('montrer', { chemin }); }), ligne('coche', 'Rester dans le document', () => f.fermer())));
    } catch (e) {
      console.error(e);
      dire('La signature n’a pas pu être ajoutée à ce PDF. Il est peut-être verrouillé par son auteur.');
      this.occupe = false;
      this.oui.disabled = false;
    }
  }
}

/** Pose l'image sur la page n ; m va du carré unité de l'image aux points du PDF. */
export async function ajouter(octets, n, png, m) {
  const doc = await PDFDocument.load(octets, { updateMetadata: false });
  const page = doc.getPage(n), image = await doc.embedPng(png);
  await image.embed();
  const cle = page.node.newXObject('Signature', image.ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...m), drawObject(cle), popGraphicsState());
  return doc.save({ useObjectStreams: true });
}
