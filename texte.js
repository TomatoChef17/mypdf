// Du PDF aux vrais paragraphes, pour les réafficher à la bonne taille ou les lire à voix haute.
// Un PDF ne connaît que des lignes posées à un endroit : c'est leur géométrie qui dit où un
// paragraphe commence et finit. Même recette que sur le téléphone.
import { pdfjs } from './moteur.js';

export const CORPS = 0, TITRE = 1, PUCE = 2, RANGEE = 3;

const BULLET = /^\s*([•●▪■◦‣∙·*\-–—]|\(?\d{1,2}[.)]|\(?[a-zA-Z][.)])\s+\S/;
const NUMERO = /^(page\s*)?#+(\s*(\/|-|sur|of|de)\s*#+)?$/;
const INTITULE = /^((article|chapitre|section|titre|annexe|partie|chapter|part|appendix)\s+(\d+|[ivxlc]+|[a-z]|premier|première|unique)\b.*|\d+(\.\d+)*[.)]?\s+\p{Lu}.*)$/iu;
const CHIFFRE_TITRE = /^\d+(\.\d+)*[.)]?\s+\p{Lu}/u;

/** Les lignes d'une page, telles qu'elles sont imprimées, avec la place de chaque lettre. */
async function lignes(page) {
  const vue = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent({ includeMarkedContent: false, disableNormalization: true });
  const rangs = [];
  let rang = null;
  items.forEach((it, n) => {
    if (!it.str || !it.str.trim()) {
      if (rang && it.str) rang.espace = true;
      if (it.hasEOL) rang = null;
      return;
    }
    const t = pdfjs.Util.transform(vue.transform, it.transform);
    const h = Math.hypot(t[2], t[3]) || 1, droit = Math.abs(t[1]) < 0.02 * h;
    const l = t[4], b = t[5] + h * 0.22, r = l + (droit ? it.width : h), haut = t[5] - h * 0.78;
    const suite = rang && droit && rang.droit && Math.abs(t[5] - rang.base) < Math.min(h, rang.h) * 0.45
      && l > rang.r - h * 0.5;
    const morceau = { n, str: it.str, l, r };
    if (suite && l - rang.r < Math.max(h, rang.h) * 9) {
      if (rang.espace || l - rang.r > h * 0.17) rang.morceaux.push(null);
      if (l - rang.r > h * 2.6) rang.sauts.push([rang.morceaux.length, rang.r, l]);
      rang.morceaux.push(morceau);
      rang.r = Math.max(rang.r, r);
      rang.b = Math.max(rang.b, b);
      rang.t = Math.min(rang.t, haut);
      if (h > rang.h) rang.h = h;
    } else {
      rang = { morceaux: [morceau], sauts: [], l, r, t: haut, b, h, base: t[5], droit };
      rangs.push(rang);
    }
    rang.espace = false;
    if (it.hasEOL) rang = null;
  });
  return { largeur: vue.width, hauteur: vue.height, lignes: colonnes(rangs, vue.width).map(ecrire) };
}

/** Deux colonnes dessinées ligne à ligne : on les sépare, puis on lit la gauche avant la droite. */
function colonnes(rangs, largeur) {
  const coupes = rangs.filter(r => r.sauts.length === 1 && r.sauts[0][1] - r.l > largeur * 0.22 && r.r - r.sauts[0][2] > largeur * 0.22);
  if (coupes.length < 6 || coupes.length < rangs.length * 0.4) return rangs;
  const milieu = coupes.map(r => r.sauts[0][2]).sort((a, b) => a - b)[coupes.length >> 1];
  if (coupes.filter(r => Math.abs(r.sauts[0][2] - milieu) < 6).length < coupes.length * 0.7) return rangs;
  const out = [];
  let gauche = [], droite = [];
  const vider = () => { out.push(...gauche, ...droite); gauche = []; droite = []; };
  for (const r of rangs) {
    if (coupes.includes(r)) {
      const [i, finG, debutD] = r.sauts[0];
      gauche.push({ ...r, morceaux: r.morceaux.slice(0, i), r: finG });
      droite.push({ ...r, morceaux: r.morceaux.slice(i), l: debutD });
    } else if (r.r < milieu) gauche.push(r);
    else if (r.l > milieu - 6) droite.push(r);
    else { vider(); out.push(r); }
  }
  vider();
  return out;
}

function ecrire(r) {
  let texte = '';
  const place = [];
  for (const m of r.morceaux) {
    if (!m) {
      if (texte && !texte.endsWith(' ')) { texte += ' '; place.push(place.at(-1)); }
      continue;
    }
    for (let i = 0; i < m.str.length; i++) {
      // Une ligature (« ﬁ ») redevient deux lettres, à la même place sur la page.
      for (const c of pdfjs.normalizeUnicode(m.str[i])) { texte += c; place.push([m.n, i]); }
    }
  }
  return { texte, place, l: r.l, r: r.r, t: r.t, b: r.b };
}

/** Le texte d'un document, page par page, préparé une seule fois. */
export class Flux {
  #marges = new Map();
  #lignes = new Map();
  #pages = new Map();
  constructor(pdf) { this.pdf = pdf; }

  #lire(n) {
    if (!this.#lignes.has(n)) {
      this.#lignes.set(n, this.pdf.getPage(n + 1).then(lignes).then(p => { this.#apprendre(n, p); return p; }));
    }
    return this.#lignes.get(n);
  }

  /** Paragraphes de la page n (à partir de 0). */
  page(n) {
    if (!this.#pages.has(n)) {
      this.#pages.set(n, (async () => {
        // Les voisines servent à reconnaître les en-têtes et pieds de page, qui se répètent.
        const autour = [n - 1, n, n + 1, n + 2].filter(i => i >= 0 && i < this.pdf.numPages);
        await Promise.all(autour.map(i => this.#lire(i).catch(() => null)));
        return this.#composer(n, await this.#lire(n));
      })());
    }
    return this.#pages.get(n);
  }

  #dansMarge(x, h) { return x.b < h * 0.075 || x.t > h * 0.925; }
  #apprendre(n, p) {
    for (const x of p.lignes) {
      if (!this.#dansMarge(x, p.hauteur)) continue;
      const k = x.texte.trim().toLowerCase().replace(/\d+/g, '#');
      if (!this.#marges.has(k)) this.#marges.set(k, n);
      else if (this.#marges.get(k) !== n) this.#marges.set(k, -1);
    }
  }
  #bruit(x, h) {
    if (!this.#dansMarge(x, h)) return false;
    const k = x.texte.trim().toLowerCase().replace(/\d+/g, '#');
    return NUMERO.test(k) || this.#marges.get(k) === -1;
  }

  #composer(n, p) {
    const tot = [], tard = [];
    for (const x of p.lignes) {
      if (!x.texte.trim() || this.#bruit(x, p.hauteur)) continue;
      (x.t > p.hauteur * 0.925 ? tard : tot).push(x);
    }
    const L = [...tot, ...tard], out = [];
    if (!L.length) return out;
    const corps = mediane(L), ecart = ecartHabituel(L, corps);
    for (let i = 0; i < L.length;) {
      let j = i;
      while (j + 1 < L.length && continuent(L, j, corps, ecart)) j++;
      out.push(paragraphe(n, L, i, j, corps, p.largeur));
      i = j + 1;
    }
    return out;
  }
}

const haut = x => x.b - x.t;
function mediane(L) {
  const s = L.map(x => [haut(x), x.texte.length]).sort((a, b) => a[0] - b[0]);
  const total = s.reduce((a, x) => a + x[1], 0);
  let vu = 0;
  for (const [h, n] of s) if ((vu += n) >= total / 2) return Math.max(1, h);
  return 10;
}
const chevauche = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 * Math.min(a.r - a.l, b.r - b.l);
const semblable = (a, b) => { const r = haut(a) / Math.max(0.1, haut(b)); return r > 0.68 && r < 1.47; };
function ecartHabituel(L, corps) {
  const g = [];
  for (let i = 0; i + 1 < L.length; i++) {
    const d = L[i + 1].t - L[i].b;
    if (d > -corps * 0.6 && d < corps * 2.2 && chevauche(L[i], L[i + 1]) && semblable(L[i], L[i + 1])) g.push(d);
  }
  g.sort((a, b) => a - b);
  return g.length ? g[Math.floor(g.length / 3)] : corps * 0.45;
}
const lettre = c => /\p{L}/u.test(c), minuscule = c => /\p{Ll}/u.test(c);
const cesureMolle = c => c === '\u00AD' || c === '\uFFFE' || c === '\u0002';
const tiret = c => c === '-' || c === '\u2010' || cesureMolle(c);

function continuent(L, i, corps, ecart) {
  const a = L[i], b = L[i + 1], at = a.texte.trim(), bt = b.texte.trim();
  if (!at || !bt) return false;
  const fin = at.at(-1), coupe = tiret(fin) && at.length > 2 && lettre(at.at(-2)) && minuscule(bt[0]);
  // Même paragraphe qui saute en haut de la colonne suivante.
  if (b.t < a.t - corps * 2) return coupe || (minuscule(bt[0]) && !'.!?:;'.includes(fin) && at.length > 20);
  if (!chevauche(a, b) || !semblable(a, b)) return false;
  const d = b.t - a.b;
  if (d < -corps * 0.6 || d > Math.max(ecart * 1.5 + corps * 0.22, corps * 0.3)) return false;
  if (coupe) return true;
  if (BULLET.test(bt) && !minuscule(bt[0])) return false;
  // La ligne s'est-elle arrêtée faute de place ? Si le mot suivant tenait encore, c'est une fin.
  let droite = a.r;
  for (const x of L) {
    if (x === a || Math.abs(x.t - a.t) > 260 || Math.abs(x.l - a.l) >= 60) continue;
    if (Math.min(a.r, x.r) - Math.max(a.l, x.l) > 0.6 * Math.min(a.r - a.l, x.r - x.l)) droite = Math.max(droite, x.r);
  }
  const mot = bt.indexOf(' ') < 0 ? bt.length : bt.indexOf(' '), c = (a.r - a.l) / Math.max(1, at.length);
  return a.r + (mot + 1) * c > droite - c * 0.5;
}

function paragraphe(page, L, i, j, corps, largeur) {
  let s = '', h = 0;
  const place = [];
  for (let k = i; k <= j; k++) {
    const x = L[k], fini = x.texte.trimEnd().length;
    h = Math.max(h, haut(x));
    for (let c = 0; c < x.texte.length; c++) {
      let ch = x.texte[c];
      if (cesureMolle(ch) && c >= fini - 1) continue;
      if (/\s/.test(ch)) {
        if (!s || s.endsWith(' ')) continue;
        ch = ch === '\u00A0' ? ch : ' ';
      }
      s += ch;
      place.push(x.place[c]);
    }
    if (k < j) {
      const colle = tiret(x.texte.trim().at(-1)) && minuscule(L[k + 1].texte.trim()[0]);
      if (!colle && s && !s.endsWith(' ')) { s += ' '; place.push(x.place.at(-1)); }
      else if (colle && !cesureMolle(x.texte.trim().at(-1)) && s.endsWith('-')) { /* « peut-être » garde son trait */ }
    }
  }
  while (s.endsWith(' ')) { s = s.slice(0, -1); place.pop(); }
  const echelle = h / corps, seul = i === j, bref = s.length < 110, ouvert = !s || '.;,'.includes(s.at(-1));
  let genre = CORPS;
  if (bref && echelle > 1.22 && j - i < 3) genre = TITRE;
  else if (seul && bref && !ouvert && s.length < 80 && INTITULE.test(s) && (CHIFFRE_TITRE.test(s) || !/^\d/.test(s))) genre = TITRE;
  else if (BULLET.test(s)) genre = PUCE;
  else if (seul && L[i].r - L[i].l < largeur * 0.86 && s.length < 90) genre = RANGEE;
  return { page, genre, texte: s, place, echelle: Math.max(1, Math.min(1.9, echelle)) };
}

/** Langue probable d'un texte, pour choisir la voix. */
export function langue(t) {
  if (/[\u0600-\u06FF]/.test(t)) return 'ar';
  const mots = t.toLowerCase().match(/\p{L}+/gu) ?? [], n = {};
  const listes = { fr: 'le la les des est une dans pour que qui sur avec par pas au aux du et ce cette', en: 'the of and to in is for that with on this are be as by from it at an or',
    es: 'el los las que del una por con para como más se su es al en y', de: 'der die das und ist nicht mit den von zu auf ein eine für dem', it: 'il di che è la per un sono con del della non una si' };
  for (const [l, m] of Object.entries(listes)) { const s = new Set(m.split(' ')); n[l] = mots.filter(x => s.has(x)).length; }
  const [l, k] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return k > 2 ? l : 'fr';
}
