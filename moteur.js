// Le moteur PDF : celui de Firefox (pdf.js, Mozilla, licence Apache 2.0).
import * as pdfjs from './pdfjs/pdf.min.mjs';
import { source } from './hote.js';

const racine = new URL('./pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = racine + 'pdf.worker.min.mjs';
export { pdfjs };

/** Ouvre un PDF du disque, sans le lire en entier s'il est gros. */
export async function ouvrir(chemin, options = {}) {
  return pdfjs.getDocument({
    ...await source(chemin),
    rangeChunkSize: 524288,
    disableStream: true,
    disableAutoFetch: true,
    cMapUrl: racine + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: racine + 'standard_fonts/',
    wasmUrl: racine + 'wasm/',
    iccUrl: racine + 'iccs/',
    enableXfa: true,
    verbosity: 0,
    ...options,
  });
}

/** Dessine une page dans une image de la largeur demandée. */
export async function dessiner(page, largeur, options = {}) {
  const v1 = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: largeur / v1.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, ...options }).promise;
  return canvas;
}

// --- Vignettes de l'accueil --------------------------------------------------------------------

const base = new Promise((oui, non) => {
  const r = indexedDB.open('vignettes', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('v');
  r.onsuccess = () => oui(r.result);
  r.onerror = () => non(r.error);
});
const lire = async cle => {
  const b = await base;
  return new Promise(oui => {
    const q = b.transaction('v').objectStore('v').get(cle);
    q.onsuccess = () => oui(q.result);
    q.onerror = () => oui(undefined);
  });
};
const ranger = async (cle, v) => (await base).transaction('v', 'readwrite').objectStore('v').put(v, cle);

const adresses = new Map();
const file = [];
// Chaque place garde son moteur d'une vignette à l'autre : le démarrer coûte plus cher que dessiner.
const PLACES = navigator.hardwareConcurrency > 6 ? 4 : 2, equipe = [];
let encours = 0;

/**
 * Image de la première page : { url, pages, cadenas }. Faite une fois, puis relue du disque.
 * @param rang dit où elle en est quand vient le tour suivant : false si elle a quitté l'écran, sinon plus
 *   le nombre est petit, plus elle presse
 */
export async function vignette(d, rang = () => 0) {
  const cle = `${d.chemin}|${d.taille}|${d.date}`;
  if (adresses.has(cle)) return adresses.get(cle);
  const deja = await lire(cle).catch(() => undefined);
  if (deja) return retenir(cle, deja);
  // Un fichier resté dans le nuage serait téléchargé juste pour sa vignette : on attend qu'on l'ouvre.
  if (d.nuage) return null;
  return new Promise(oui => {
    file.push({ d, cle, rang, oui });
    avancer();
  });
}

function retenir(cle, v) {
  const r = { url: v.image ? URL.createObjectURL(v.image) : null, pages: v.pages, ratio: v.ratio, cadenas: v.cadenas, abime: v.abime };
  adresses.set(cle, r);
  return r;
}

async function avancer() {
  while (encours < PLACES && file.length) {
    // D'abord ce qu'on a sous les yeux, de haut en bas.
    const rangs = file.map(t => t.rang());
    for (let k = file.length - 1; k >= 0; k--) if (rangs[k] === false) { file[k].oui(null); file.splice(k, 1); rangs.splice(k, 1); }
    if (!file.length) return;
    const [t] = file.splice(rangs.indexOf(Math.min(...rangs)), 1);
    encours++;
    const ouvrier = equipe.pop() ?? new pdfjs.PDFWorker({ verbosity: 0 });
    faire(t, ouvrier).finally(() => { equipe.push(ouvrier); encours--; avancer(); });
  }
}

async function faire({ d, cle, oui }, worker) {
  let v = { pages: 0 };
  let tache;
  try {
    tache = await ouvrir(d.chemin, { worker });
    const pdf = await tache.promise;
    const page = await pdf.getPage(1);
    const c = await dessiner(page, 360);
    // Les pages très hautes (tickets, affiches) sont coupées au format d'une feuille.
    const h = Math.min(c.height, Math.round(c.width * 1.42));
    const o = new OffscreenCanvas(c.width, h);
    o.getContext('2d').drawImage(c, 0, 0);
    v = { image: await o.convertToBlob({ type: 'image/webp', quality: 0.86 }), pages: pdf.numPages, ratio: c.width / c.height };
  } catch (e) {
    if (e?.name === 'PasswordException') v = { cadenas: true, pages: 0 };
    else if (e?.name === 'InvalidPDFException') v = { abime: true, pages: 0 };
    else { tache?.destroy(); oui(null); return; }
  }
  tache?.destroy();
  ranger(cle, v).catch(() => {});
  oui(retenir(cle, v));
}

// --- Colonne de texte sous la souris ------------------------------------------------------------

/**
 * Bords gauche et droit (0 à 1) de la colonne écrite à cet endroit, d'après une petite image de la
 * page ; null si c'est vide. Marche aussi sur les scans.
 */
export function colonne(canvas, fx, fy, toute = false) {
  const w = canvas.width, h = canvas.height;
  const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const lum = i => (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
  // Couleur du papier : la luminosité la plus fréquente.
  const hist = new Uint32Array(32);
  for (let i = 0; i < w * h; i += Math.max(1, Math.floor(w * h / 20000))) hist[lum(i * 4) >> 3]++;
  let fond = 31;
  for (let i = 0; i < 32; i++) if (hist[i] > hist[fond]) fond = i;
  const papier = fond * 8 + 4;

  const encre = (y0, y1) => {
    const out = new Uint8Array(w);
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let y = y0; y < y1 && n < 2; y++) if (Math.abs(lum((y * w + x) * 4) - papier) > 44) n++;
      out[x] = n >= 2 ? 1 : 0;
    }
    // Les bords d'une page numérisée sont souvent noirs : on les ignore.
    for (let x = 0; x < Math.max(1, Math.round(w * 0.012)); x++) out[x] = out[w - 1 - x] = 0;
    return out;
  };
  const marge = w * 0.018;
  const tout = () => {
    const e = encre(0, h), a = e.indexOf(1), b = e.lastIndexOf(1);
    return b - a < w * 0.2 ? null : [Math.max(0, a - marge) / w, Math.min(w, b + 1 + marge) / w];
  };
  if (toute) return tout();
  const y0 = Math.max(0, Math.round((fy - 0.15) * h)), y1 = Math.min(h, Math.round((fy + 0.15) * h));
  if (y1 - y0 < 4) return null;
  const e = encre(y0, y1), ici = Math.max(0, Math.min(w - 1, Math.round(fx * w)));
  let graine = -1;
  for (let d = 0; d <= Math.round(w * 0.12) && graine < 0; d++) graine = e[ici - d] ? ici - d : e[ici + d] ? ici + d : -1;
  if (graine < 0) return tout();
  // On avance tant que le blanc rencontré est plus étroit qu'une gouttière.
  const trou = Math.max(3, Math.round(w * 0.024));
  const pousser = sens => {
    let dernier = graine, blanc = 0;
    for (let x = graine; x >= 0 && x < w; x += sens) {
      if (e[x]) { dernier = x; blanc = 0; } else if (++blanc >= trou) break;
    }
    return dernier;
  };
  let g = pousser(-1), r = pousser(1);
  // Colonne trop étroite (cellule de tableau, numéro) : on prend toute la largeur écrite.
  if (r - g < w * 0.3) { g = e.indexOf(1); r = e.lastIndexOf(1); }
  const a = Math.max(0, g - marge) / w, b = Math.min(w, r + 1 + marge) / w;
  return b - a < 0.08 ? null : [a, b];
}
