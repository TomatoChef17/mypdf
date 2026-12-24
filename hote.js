// La même porte que app/hote.js, mais sans programme Windows derrière : ici, c'est le navigateur (Edge
// ou Chrome) qui ouvre les fichiers. Chaque PDF ouvert est recopié dans l'espace privé de l'application,
// sur ce PC, pour pouvoir le rouvrir même si l'original a disparu. Rien n'est envoyé ailleurs.
import { PDFDataRangeTransport } from './pdfjs/pdf.min.mjs';

/** Ce que cette version sait faire en plus du strict nécessaire. */
export const PEUT = { web: true };

const oreilles = new Map();
export function quand(ev, f) {
  if (!oreilles.has(ev)) oreilles.set(ev, []);
  oreilles.get(ev).push(f);
}
const prevenir = (ev, d) => { for (const f of oreilles.get(ev) ?? []) f(d); };

// --- L'espace privé de l'application --------------------------------------------------------------

const base = new Promise((oui, non) => {
  const r = indexedDB.open('mypdf', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('fichiers', { keyPath: 'chemin' }); r.result.createObjectStore('textes'); };
  r.onsuccess = () => oui(r.result);
  r.onerror = () => non(r.error);
});
async function dans(magasin, mode, f) {
  const t = (await base).transaction(magasin, mode), q = f(t.objectStore(magasin));
  return new Promise((oui, non) => { t.oncomplete = () => oui(q?.result); t.onerror = t.onabort = () => non(t.error); });
}
const relire = nom => dans('textes', 'readonly', s => s.get(nom));
const garder = (nom, texte) => dans('textes', 'readwrite', s => s.put(texte, nom));

/** Les fichiers ouverts depuis le lancement. */
const vivants = new Map();
const chercher = async chemin => vivants.get(chemin) ?? await dans('fichiers', 'readonly', s => s.get(chemin)).catch(() => undefined);
const contenu = async chemin => (await chercher(chemin))?.contenu;

async function empreinte(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].slice(0, 8).map(o => o.toString(16).padStart(2, '0')).join('');
}

/** Prend un fichier et lui donne une adresse à lui. Le même fichier rouvert garde la même. */
async function recevoir(f) {
  const chemin = `${await empreinte(`${f.name}|${f.size}|${f.lastModified}`)}\\${f.name}`;
  if (!await chercher(chemin)) {
    const fiche = { chemin, taille: f.size, date: f.lastModified, origine: 0, source: '', contenu: f };
    vivants.set(chemin, fiche);
    // La copie se fait derrière, sans retarder l'affichage ; ensuite on lit la copie et plus l'original.
    dans('fichiers', 'readwrite', s => s.put(fiche)).then(() => dans('fichiers', 'readonly', s => s.get(chemin))).then(c => c && vivants.set(chemin, c)).catch(e => console.warn('copie impossible', e));
  }
  return chemin;
}
const pdfSeulement = l => [...l].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');

/** Libère la place des PDF qui ne sont plus dans l'historique. */
async function balayer() {
  const h = await relire('historique');
  if (h === undefined) return;
  const connus = new Set(JSON.parse(h).map(d => d.chemin));
  const vieux = (await dans('fichiers', 'readonly', s => s.getAllKeys())).filter(c => !connus.has(c) && !vivants.has(c));
  if (vieux.length) await dans('fichiers', 'readwrite', s => { vieux.forEach(c => s.delete(c)); });
}

// --- Enregistrer, partager ------------------------------------------------------------------------

const TYPE = [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }];
const propre = nom => nom.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Document';

function telecharger(blob, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

async function enregistrerSous(blob, nom) {
  const n = propre(nom) + '.pdf';
  if (!window.showSaveFilePicker) { telecharger(blob, n); return n; }
  try {
    const h = await showSaveFilePicker({ id: 'pdf', suggestedName: n, types: TYPE }), w = await h.createWritable();
    await w.write(blob);
    await w.close();
    return h.name;
  } catch (e) {
    if (e.name === 'AbortError') return null;
    throw e;
  }
}

/** Un nouveau PDF (signé, rempli) : gardé dans l'application et rangé dans les Téléchargements. */
export async function ecrire({ nom, demander }, octets) {
  const f = new File([octets], propre(nom) + '.pdf', { type: 'application/pdf' });
  if (demander) return enregistrerSous(f, nom);
  const chemin = await recevoir(f);
  telecharger(f, f.name);
  return chemin;
}

/** Donne le PDF au moteur par morceaux, à mesure qu'il en a besoin. */
export async function source(chemin) {
  const f = await contenu(chemin);
  if (!f) throw Object.assign(new Error('absent'), { name: 'MissingPDFException' });
  if (!f.size) return { data: new Uint8Array(0) };
  const range = new PDFDataRangeTransport(f.size, null);
  range.requestDataRange = (a, z) => contenu(chemin).then(b => b.slice(a, z).arrayBuffer()).then(b => range.onDataRange(a, new Uint8Array(b))).catch(e => console.error(e));
  return { range, length: f.size };
}

// --- Installer l'application ----------------------------------------------------------------------

// Une fois installée, Edge sort la page de son onglet et la pose dans sa fenêtre, sans la recharger.
const seule = ['standalone', 'window-controls-overlay'].map(m => matchMedia(`(display-mode: ${m})`));
for (const m of seule) m.addEventListener('change', () => prevenir('installation'));
let invite = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; prevenir('installation'); });
addEventListener('appinstalled', () => { invite = null; prevenir('installation'); });
export const installation = {
  faite: () => seule.some(m => m.matches) || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement),
  prete: () => !!invite,
  async demander() { const i = invite; invite = null; await i.prompt(); prevenir('installation'); },
};
navigator.serviceWorker?.register('sw.js').then(r => addEventListener('focus', () => r.update().catch(() => {}))).catch(e => console.warn(e));
document.addEventListener('fullscreenchange', () => prevenir('ecran', { oui: !!document.fullscreenElement }));

// --- Les demandes de l'interface ------------------------------------------------------------------

const faire = {
  relire: async ({ nom }) => await relire(nom) ?? null,
  garder: ({ nom, texte }) => garder(nom, texte),
  lister: () => [],
  async existent({ chemins }) {
    const la = new Set(await dans('fichiers', 'readonly', s => s.getAllKeys()));
    return chemins.map(c => la.has(c) || vivants.has(c));
  },
  async accueillir({ chemin }) {
    const f = await chercher(chemin);
    if (!f) throw new Error('absent');
    vivants.set(chemin, f);
    const { contenu: _, ...fiche } = f;
    return fiche;
  },
  async oublier({ chemin }) { vivants.delete(chemin); await dans('fichiers', 'readwrite', s => s.delete(chemin)); },
  defaut: async () => ({ oui: !!await relire('lancee'), nom: null }),
  async guide() {
    return recevoir(new File([await (await fetch('mode-emploi.pdf')).blob()], 'Mode d’emploi.pdf', { type: 'application/pdf', lastModified: Date.UTC(2026, 11, 24) }));
  },
  async choisir() {
    let l;
    if (window.showOpenFilePicker) {
      try { l = await Promise.all((await showOpenFilePicker({ id: 'pdf', multiple: true, types: TYPE })).map(h => h.getFile())); } catch (e) { if (e.name !== 'AbortError') throw e; l = []; }
    } else {
      l = await new Promise(oui => {
        const c = document.createElement('input');
        Object.assign(c, { type: 'file', multiple: true, accept: '.pdf,application/pdf', onchange: () => oui([...c.files]), oncancel: () => oui([]) });
        c.click();
      });
    }
    return Promise.all(l.map(recevoir));
  },
  async partager({ chemin, nom }) {
    const f = new File([await contenu(chemin)], propre(nom) + '.pdf', { type: 'application/pdf' });
    if (!navigator.canShare?.({ files: [f] })) throw new Error('partage');
    try { await navigator.share({ files: [f], title: nom }); } catch (e) { if (e.name !== 'AbortError') throw e; }
  },
  copie: async ({ chemin, nom }) => enregistrerSous(await contenu(chemin), nom),
  naviguer({ adresse }) { if (/^(https?|mailto|tel):/i.test(adresse)) open(adresse, '_blank', 'noopener'); },
  async pleinEcran({ oui }) {
    if (oui) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    else if (document.fullscreenElement) await document.exitFullscreen();
  },
  // La fenêtre écrit déjà « My PDF » devant le titre de la page.
  titre({ texte }) { document.title = texte.replace(/ - My PDF$/, ''); },
  theme({ fond }) { document.querySelector('meta[name=theme-color]').content = fond; },
  pret() {
    navigator.storage?.persist?.().catch(() => {});
    setTimeout(() => balayer().catch(e => console.warn(e)), 8000);
    // Un double-clic sur un PDF arrive ici, que My PDF soit déjà ouverte ou non.
    window.launchQueue?.setConsumer(async p => {
      const l = [];
      for (const h of p.files ?? []) try { l.push(await recevoir(await h.getFile())); } catch (e) { console.error(e); }
      if (!l.length) return;
      garder('lancee', '1');
      // Selon l'ordinateur, Edge annonce parfois deux fois le même fichier.
      prevenir('ouvrir', [...new Set(l)]);
    });
    return [];
  },
};
export const hote = async (m, a = {}) => await faire[m]?.(a) ?? null;

export const deposer = async l => { const c = await Promise.all(pdfSeulement(l).map(recevoir)); if (c.length) prevenir('ouvrir', c); };
