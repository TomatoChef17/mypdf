// Écouter : le document lu phrase par phrase par une voix de Windows, sans connexion.
import { dire, el, rond } from './ui.js';
import { langue } from './texte.js';
import * as donnees from './donnees.js';
import { reglages } from './donnees.js';

const VITESSES = [1, 1.25, 1.5, 1.75, 0.8];
const parole = window.speechSynthesis;
const marque = window.Highlight ? new Highlight() : null;
if (marque) CSS.highlights.set('voix', marque);

/**
 * Les voix de Windows, qui parlent sans connexion. Edge en propose d'autres qui envoient le texte sur
 * Internet : on les laisse de côté. Elles arrivent parfois un peu après le démarrage.
 */
const locales = () => parole.getVoices().filter(v => v.localService !== false);
const voix = () => new Promise(oui => {
  const l = locales();
  if (l.length) { oui(l); return; }
  const fin = () => { clearTimeout(t); oui(locales()); };
  const t = setTimeout(fin, 1500);
  parole.addEventListener('voiceschanged', fin, { once: true });
});

function phrases(paras, lang) {
  const coupe = new Intl.Segmenter(lang, { granularity: 'sentence' }), out = [];
  paras.forEach((p, i) => {
    const bouts = [...coupe.segment(p.texte)];
    for (let n = 0, debut = 0; n < bouts.length; n++) {
      const fin = bouts[n].index + bouts[n].segment.length;
      // « 1. », « M. », « art. » n'achèvent pas une phrase.
      if (n < bouts.length - 1 && /(^\s*\(?[\dIVX]{1,4}|(^|[\s(])(MM?|Mme|Mlle|Me|Dr|art|p|cf|ex|n|réf|tél|[A-Z]))\.\s*$/u.test(p.texte.slice(debut, fin))) continue;
      const s = { index: debut }, t = p.texte.slice(debut, fin).trimEnd();
      debut = fin;
      if (!/[\p{L}\p{N}]/u.test(t)) continue;
      // Une phrase interminable est coupée aux virgules, pour garder un surlignage utile.
      let de = 0;
      while (t.length - de > 320) {
        const v = t.lastIndexOf(', ', de + 300);
        if (v <= de + 80) break;
        out.push({ para: i, de: s.index + de, a: s.index + v + 1, texte: t.slice(de, v + 1) });
        de = v + 2;
      }
      out.push({ para: i, de: s.index + de, a: s.index + t.length, texte: t.slice(de) });
    }
  });
  return out;
}

export class Voix {
  constructor(lecteur, page, debut) {
    this.l = lecteur;
    this.page = page;
    this.tour = 0;
    this.joue = true;
    this.liste = [];
    this.i = 0;
    this.#partir(debut);
  }

  async #partir(debut) {
    const [toutes, t] = [await voix(), await this.l.flux.page(this.page)];
    const lang = langue(t.map(p => p.texte).join(' ').slice(0, 4000) || 'le');
    const celles = toutes.filter(v => v.lang.toLowerCase().startsWith(lang));
    this.voix = celles.find(v => /natural/i.test(v.name)) ?? celles.find(v => /fr-fr|en-gb|es-es|de-de/i.test(v.lang)) ?? celles[0];
    this.langue = lang;
    if (this.fini) return;
    if (!toutes.length) { dire('Aucune voix n’est installée. Ajoutes-en une dans Paramètres, Heure et langue, Voix.'); this.l.finVoix(); return; }
    if (!this.voix) dire('Windows n’a pas de voix pour cette langue. Ajoutes-en une dans Paramètres, Heure et langue, Voix.');
    if (!await this.#charger(this.page)) return;
    if (debut) {
      const d = debut.replace(/\s+/g, ' ').slice(0, 40), k = this.liste.findIndex(p => t[p.para].texte.slice(p.de).startsWith(d.slice(0, 12)) || p.texte.includes(d));
      if (k >= 0) this.i = k;
    }
    this.#dire();
  }

  /** Prépare la page n, ou la première suivante qui contient du texte. */
  async #charger(n, sens = 1) {
    const tour = this.tour;
    for (; n >= 0 && n < this.l.pdf.numPages; n += sens) {
      const p = await this.l.flux.page(n).catch(() => []);
      if (this.fini || tour !== this.tour) return false;
      const l = phrases(p, this.langue ?? 'fr');
      if (l.length) { this.paras = p; this.liste = l; this.page = n; this.i = sens > 0 ? 0 : l.length - 1; return true; }
    }
    if (!this.liste.length) { dire('Ce PDF ne contient pas de texte à lire : c’est une image.'); this.l.finVoix(); }
    return false;
  }

  #dire() {
    const p = this.liste[this.i], tour = ++this.tour, coupe = parole.speaking || parole.pending;
    if (coupe) parole.cancel();
    this.montrer(true);
    this.#peindre();
    if (!p || !this.joue) return;
    let parti = false;
    const parler = () => {
      if (tour !== this.tour || !this.joue) return;
      const u = this.enCours = new SpeechSynthesisUtterance(p.texte);
      if (this.voix) { u.voice = this.voix; u.lang = this.voix.lang; } else u.lang = this.langue;
      u.rate = VITESSES[reglages.vitesse] ?? 1;
      u.onstart = () => { parti = true; };
      u.onend = () => { if (tour === this.tour && this.joue) this.sauter(1); };
      u.onerror = e => { if (tour === this.tour && !['canceled', 'interrupted'].includes(e.error)) { this.joue = false; this.#peindre(); dire('La voix de Windows ne répond pas.'); } };
      parole.speak(u);
    };
    // Windows avale parfois la phrase demandée juste après en avoir coupé une autre : on la redemande.
    if (coupe) setTimeout(parler, 80); else parler();
    setTimeout(() => { if (!parti && tour === this.tour && this.joue) { parole.cancel(); setTimeout(parler, 120); } }, 1800);
  }

  async sauter(sens) {
    if (this.i + sens >= 0 && this.i + sens < this.liste.length) this.i += sens;
    else if (!await this.#charger(this.page + sens, sens)) {
      if (!this.fini && sens > 0) { dire('Fin du document'); this.l.finVoix(); }
      return;
    }
    this.#dire();
  }

  basculer() {
    this.joue = !this.joue;
    if (this.joue) this.#dire(); else { this.tour++; parole.cancel(); this.#peindre(); }
  }

  arreter() {
    this.fini = true;
    this.tour++;
    parole.cancel();
    marque?.clear();
  }

  commandes(pilule) {
    pilule.className = 'pilule voix';
    this.vitesse = el('button.pourcent', { type: 'button', title: 'Vitesse', onclick: () => {
      reglages.vitesse = (reglages.vitesse + 1) % VITESSES.length;
      donnees.garder();
      this.#dire();
    } });
    this.lecture = rond('pause', 'Pause (Espace)', () => this.basculer(), '.fort');
    pilule.replaceChildren(this.vitesse, rond('precedent', 'Phrase précédente', () => this.sauter(-1)), this.lecture,
      rond('suivant', 'Phrase suivante', () => this.sauter(1)), rond('fermer', 'Arrêter (Échap)', () => this.l.finVoix()));
    this.#peindre();
  }
  #peindre() {
    if (!this.lecture) return;
    const b = rond(this.joue ? 'pause' : 'lire', this.joue ? 'Pause (Espace)' : 'Lire (Espace)', () => this.basculer(), '.fort');
    this.lecture.replaceWith(b);
    this.lecture = b;
    this.vitesse.textContent = String(VITESSES[reglages.vitesse] ?? 1).replace('.', ',') + '×';
  }

  /** Surligne la phrase lue, dans la page ou dans le texte seul, et la garde à l'écran. */
  montrer(suivre = false) {
    if (!marque || this.fini) return;
    marque.clear();
    const p = this.liste[this.i];
    if (!p) return;
    const l = this.l, plages = [];
    let zone;
    if (l.seul) {
      zone = l.seul.racine;
      const r = l.seul.plage(this.page, p.para, p.de, p.a);
      if (r) plages.push(r);
    } else {
      zone = l.defil;
      const vue = l.viewer.getPageView(this.page), divs = vue?._textHighlighter?.textDivs, place = this.paras[p.para].place;
      if (divs?.length && vue.textLayer?.div?.isConnected) {
        // Chaque lettre sait dans quel morceau de la page elle est imprimée.
        for (let k = p.de; k < p.a;) {
          const [n, d] = place[k];
          let a = d;
          while (k < p.a && place[k][0] === n) a = place[k++][1];
          const t = divs[n]?.firstChild;
          if (t?.nodeType !== 3) continue;
          const r = new Range();
          r.setStart(t, Math.min(d, t.length));
          r.setEnd(t, Math.min(a + 1, t.length));
          plages.push(r);
        }
      } else if (suivre) l.viewer.currentPageNumber = this.page + 1;
    }
    plages.forEach(r => marque.add(r));
    if (!suivre || !plages.length) return;
    const a = plages[0].getBoundingClientRect(), z = plages.at(-1).getBoundingClientRect(), c = zone.getBoundingClientRect();
    if (a.top < c.top + 40 || z.bottom > c.bottom - 130) zone.scrollBy({ top: a.top - c.top - c.height * 0.28, behavior: 'smooth' });
  }
}
