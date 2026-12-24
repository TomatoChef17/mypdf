// Panneau de gauche : les pages en miniature, et le sommaire quand le PDF en a un.
import { dessiner } from './moteur.js';
import { el, rond } from './ui.js';

export class PanneauPages {
  #file = [];
  #occupe = false;
  constructor(lecteur) {
    this.l = lecteur;
    this.grille = el('div.miniatures');
    this.sommaire = el('div.sommaire', { hidden: true });
    this.choix = el('div.puces', { hidden: true });
    this.racine = el('aside.panneau', { 'aria-label': 'Pages' },
      el('header', {}, el('h2', {}, 'Pages'), rond('fermer', 'Fermer (F4)', () => lecteur.panneauPages(false))), this.choix, this.grille, this.sommaire);
    this.oeil = new IntersectionObserver(es => {
      for (const e of es) {
        e.target.vue = e.isIntersecting;
        if (e.isIntersecting && !e.target.faite) { this.#file.push(e.target); this.#avancer(); }
      }
    }, { root: this.grille, rootMargin: '400px' });
    this.#remplir();
    this.#sommaire();
  }

  #remplir() {
    const v = this.l.viewer;
    this.grille.replaceChildren(...Array.from({ length: this.l.pdf.numPages }, (_, i) => {
      const p = v.getPageView(i), img = el('div.page');
      img.style.aspectRatio = `${p.width} / ${p.height}`;
      const b = el('button.miniature', { type: 'button', 'aria-label': `Page ${i + 1}`, onclick: () => this.l.aller(i + 1) }, img, el('span', {}, i + 1));
      img.n = i + 1;
      this.oeil.observe(img);
      return b;
    }));
  }

  refaire() {
    this.oeil.disconnect();
    this.#file = [];
    this.#remplir();
    this.suivre(this.l.viewer.currentPageNumber);
  }

  async #avancer() {
    if (this.#occupe) return;
    this.#occupe = true;
    while (this.#file.length) {
      const img = this.#file.pop();
      if (img.faite || !img.vue || !img.isConnected) continue;
      img.faite = true;
      try {
        const page = await this.l.pdf.getPage(img.n);
        const c = await dessiner(page, 170 * Math.min(2, devicePixelRatio), { rotation: this.l.viewer.pagesRotation });
        img.replaceChildren(c);
      } catch { img.faite = false; }
    }
    this.#occupe = false;
  }

  suivre(n, centrer = false) {
    const b = this.grille.children[n - 1];
    this.grille.querySelector('.ici')?.classList.remove('ici');
    if (!b) return;
    b.classList.add('ici');
    if (this.grille.hidden) return;
    const g = this.grille;
    if (centrer || b.offsetTop < g.scrollTop || b.offsetTop + b.offsetHeight > g.scrollTop + g.clientHeight) {
      g.scrollTo({ top: b.offsetTop - (g.clientHeight - b.offsetHeight) / 2, behavior: centrer ? 'instant' : 'smooth' });
    }
  }

  async #sommaire() {
    const o = await this.l.pdf.getOutline().catch(() => null);
    if (!o?.length) return;
    const liste = (entrees, niveau) => el('ul', {}, ...entrees.map(e => el('li', {},
      el('button', { type: 'button', style: `padding-left:${12 + niveau * 16}px`, title: e.title, onclick: () => e.dest && this.l.liens.goToDestination(e.dest) }, e.title),
      e.items?.length && niveau < 3 ? liste(e.items, niveau + 1) : null)));
    this.sommaire.append(liste(o, 0));
    const montrer = som => {
      this.grille.hidden = som;
      this.sommaire.hidden = !som;
      [...this.choix.children].forEach((b, i) => b.classList.toggle('choisie', !!i === som));
    };
    this.choix.append(el('button.puce.choisie', { type: 'button', onclick: () => montrer(false) }, 'Miniatures'), el('button.puce', { type: 'button', onclick: () => montrer(true) }, 'Sommaire'));
    this.choix.hidden = false;
  }

  fermer() {
    this.oeil.disconnect();
    this.#file = [];
    this.racine.remove();
  }
}
