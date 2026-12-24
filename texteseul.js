// « Texte seul » : le PDF remis en page à la largeur de la fenêtre, à la taille qu'on veut.
import { dire, el } from './ui.js';
import { CORPS, PUCE, RANGEE, TITRE } from './texte.js';
import { dessiner } from './moteur.js';
import * as donnees from './donnees.js';
import { reglages } from './donnees.js';

const MIN = 13, MAX = 34;
const CLASSE = { [CORPS]: 'corps', [TITRE]: 'titre', [PUCE]: 'puce-texte', [RANGEE]: 'rangee-texte' };

export class TexteSeul {
  constructor(lecteur, page) {
    this.l = lecteur;
    this.blocs = Array.from({ length: lecteur.pdf.numPages }, (_, i) => {
      const b = el('section.bloc', {}, el('div.numero', {}, i + 1));
      b.n = i;
      return b;
    });
    this.feuille = el('article.feuille-texte', {}, ...this.blocs);
    this.racine = el('div.texte-seul', { tabindex: '0', 'aria-label': 'Texte seul' }, this.feuille);
    this.racine.addEventListener('scroll', () => this.#ici(), { passive: true });
    this.racine.addEventListener('wheel', e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.cumul = (this.cumul ?? 0) + e.deltaY;
      if (Math.abs(this.cumul) > 50) { this.taille(this.cumul < 0 ? 1 : -1); this.cumul = 0; }
    }, { passive: false });
    this.feuille.style.fontSize = reglages.texte + 'px';
    this.oeil = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && this.#remplir(e.target)), { root: this.racine, rootMargin: '1200px' });
    this.courante = page;
    queueMicrotask(async () => {
      await this.#remplir(this.blocs[page]);
      this.aller(page);
      this.blocs.forEach(b => this.oeil.observe(b));
    });
  }

  papier() {}
  page() { return this.courante; }

  async #remplir(b) {
    if (b.plein) return b.plein;
    return b.plein = (async () => {
      const paras = await this.l.flux.page(b.n).catch(() => []);
      const avant = b.offsetHeight, haut = b.offsetTop < this.racine.scrollTop;
      if (paras.length) {
        b.append(...paras.map((p, i) => {
          const e = el((p.genre === TITRE ? 'h2.' : 'p.') + CLASSE[p.genre], {}, p.texte);
          if (p.genre === TITRE) e.style.fontSize = Math.max(1.1, Math.min(1.6, 0.55 + p.echelle * 0.62)) + 'em';
          e.para = i;
          return e;
        }));
      } else {
        // Page sans texte : on montre l'image, à la largeur de la colonne.
        const c = await dessiner(await this.l.pdf.getPage(b.n + 1), Math.min(1400, this.feuille.clientWidth * devicePixelRatio)).catch(() => null);
        if (c) b.append(c, el('p.legende', {}, 'Cette page est une image : elle ne contient pas de texte.'));
      }
      b.classList.add('pleine');
      // Ce qui se remplit au-dessus ne doit pas faire bouger la ligne qu'on lit.
      if (haut) this.racine.scrollTop += b.offsetHeight - avant;
      this.l.voix?.montrer();
    })();
  }

  aller(n) {
    this.courante = n;
    this.racine.scrollTop = Math.max(0, this.blocs[n].offsetTop - 8);
    this.#remplir(this.blocs[n]);
  }

  #ici() {
    const y = this.racine.scrollTop + this.racine.clientHeight * 0.3;
    let n = this.courante;
    while (n + 1 < this.blocs.length && this.blocs[n + 1].offsetTop <= y) n++;
    while (n > 0 && this.blocs[n].offsetTop > y) n--;
    if (n === this.courante) return;
    this.courante = n;
    const d = this.l.d;
    d.page = n;
    d.haut = null;
    d.lu = n + 1;
    donnees.garder();
    this.l.app.titres();
  }

  /** Change la taille ; la ligne qu'on lisait en haut y reste. */
  taille(sens) {
    const t = Math.max(MIN, Math.min(MAX, reglages.texte + sens * (reglages.texte >= 22 ? 2 : 1)));
    if (t === reglages.texte) return;
    const r = this.racine.getBoundingClientRect(), pos = document.caretPositionFromPoint?.(r.left + r.width / 2, r.top + 30);
    const plage = new Range();
    if (pos?.offsetNode && this.feuille.contains(pos.offsetNode)) plage.setStart(pos.offsetNode, pos.offset);
    const avant = plage.startContainer === document ? null : plage.getBoundingClientRect().top;
    reglages.texte = t;
    donnees.garder();
    this.feuille.style.fontSize = t + 'px';
    if (avant != null) this.racine.scrollTop += plage.getBoundingClientRect().top - avant;
    dire(`Taille du texte : ${t}`);
  }

  touche(e) {
    const s = this.racine, p = s.clientHeight - 70;
    if (e.ctrlKey || e.altKey) return false;
    if (e.key === ' ' && this.l.voix) this.l.voix.basculer();
    else if (e.key === ' ' || e.key === 'PageDown' || e.key === 'PageUp') s.scrollBy({ top: e.key === 'PageUp' || e.shiftKey ? -p : p, behavior: 'smooth' });
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') s.scrollBy({ top: e.key === 'ArrowDown' ? 70 : -70 });
    else if (e.key === 'Home') this.aller(0);
    else if (e.key === 'End') this.aller(this.blocs.length - 1);
    else return false;
    return true;
  }

  /** Emplacement à l'écran de quelques lettres d'un paragraphe (pour suivre la voix). */
  plage(page, para, de, a) {
    const b = this.blocs[page], e = [...b.children].find(x => x.para === para);
    if (!e?.firstChild) { this.#remplir(b); return null; }
    const r = new Range();
    r.setStart(e.firstChild, Math.min(de, e.firstChild.length));
    r.setEnd(e.firstChild, Math.min(a, e.firstChild.length));
    return r;
  }

  fermer() {
    this.oeil.disconnect();
    this.racine.remove();
  }
}
