// Un PDF ouvert dans un onglet.
import { ouvrir as ouvrirPdf, dessiner, colonne } from './moteur.js';
import { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer, ScrollMode, SpreadMode } from './pdfjs/pdf_viewer.mjs';
import { PEUT, ecrire, hote } from './hote.js';
import { bouton, dire, el, feuille, icone, interrupteur, jour, heure, ligne, menu, rond, segments, taille, taire } from './ui.js';
import * as donnees from './donnees.js';
import { reglages } from './donnees.js';
import { montrer, partager } from './accueil.js';
import { Flux } from './texte.js';
import { PanneauPages } from './pages.js';
import { TexteSeul } from './texteseul.js';
import { Voix } from './voix.js';
import { signer } from './signature.js';
import { imprimer } from './impression.js';

const outil = (nom, texte, titre, onclick) => el('button.outil', { type: 'button', title: titre, onclick }, icone(nom), el('span', {}, texte));

export class Lecteur {
  constructor(d, app) {
    this.d = d;
    this.app = app;
    this.defil = el('div.defil', { tabindex: '0', 'aria-label': d.nom }, el('div.pdfViewer'));
    this.pilule = el('div.pilule', { role: 'toolbar', 'aria-label': 'Outils' });
    this.bulle = el('div.bulle', { 'aria-hidden': 'true' });
    this.scene = el('div.scene', {}, this.defil, this.bulle, this.pilule);
    this.racine = el('section.lecteur', { hidden: true }, this.scene);
    this.racine.dataset.papier = reglages.papier;
    this.#ecouter();
  }

  // --- Ouverture ---------------------------------------------------------------------------------

  async ouvrir() {
    const attente = el('div.attente', {}, el('img', { src: 'images/logo.png', alt: '', width: 72, height: 72 }), el('p', {}, 'Ouverture du PDF…'));
    const montre = setTimeout(() => this.scene.append(attente), 250);
    try {
      const t = this.tache = await ouvrirPdf(this.d.chemin);
      t.onPassword = (donner, raison) => this.#motDePasse(donner, raison === 2);
      this.pdf = await t.promise;
      this.#assortir(this.pdf);
    } catch (e) {
      this.#echec(e);
      return;
    } finally {
      clearTimeout(montre);
      attente.remove();
    }
    this.d.pages = this.pdf.numPages;
    this.flux = new Flux(this.pdf);
    this.#preparer();
    this.outils();
    donnees.changer();
    this.app.titres();
  }

  #motDePasse(donner, faux) {
    let ok = false;
    const champ = el('input.saisie', { type: 'password', placeholder: 'Mot de passe', autocomplete: 'off' });
    const go = () => { if (!champ.value) return; ok = true; f.fermer(); donner(champ.value); };
    champ.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const f = feuille('PDF protégé', el('div', {},
      el('p', {}, faux ? 'Mot de passe incorrect. Vérifie les majuscules.' : 'Entre le mot de passe donné par l’expéditeur.'), champ,
      el('div.boutons', {}, bouton('Annuler', () => f.fermer()), bouton('Ouvrir', go, true))),
    { surFermer: () => { if (!ok) this.app.fermer(this); } });
    champ.focus();
  }

  #echec(e) {
    if (this.ferme) return;
    const absent = e?.status === 404 || e?.name === 'MissingPDFException' || e?.name === 'ResponseException';
    const pas = e?.name === 'InvalidPDFException';
    this.d.pages ||= 0;
    this.scene.append(el('div.echec', {}, icone('alerte', 44), el('h2', {}, 'Impossible d’ouvrir ce fichier'),
      el('p', {}, absent ? 'Le fichier n’est plus à cet endroit. Retélécharge-le depuis WhatsApp ou le mail d’origine.'
        : pas ? 'Ce fichier n’est pas un PDF, ou il est incomplet. Demande à l’expéditeur de le renvoyer.'
          : 'Le PDF n’a pas pu être lu.'),
      el('div.boutons', {}, bouton('Fermer', () => this.app.fermer(this), true), !absent && PEUT.autreApp && bouton('Ouvrir avec une autre app', () => hote('autreApp', { chemin: this.d.chemin })))));
    if (absent) { this.d.absent = true; donnees.changer(); }
  }

  #preparer() {
    const bus = this.bus = new EventBus();
    const liens = this.liens = new PDFLinkService({ eventBus: bus, externalLinkTarget: LinkTarget.BLANK, ignoreDestinationZoom: true });
    const trouveur = new PDFFindController({ eventBus: bus, linkService: liens });
    const v = this.viewer = new PDFViewer({
      container: this.defil, viewer: this.defil.firstChild, eventBus: bus, linkService: liens, findController: trouveur,
      annotationEditorMode: -1, removePageBorders: true, imageResourcesPath: 'pdfjs/images/', maxCanvasPixels: 2 ** 25,
    });
    liens.setViewer(v);
    const aller = liens.goToDestination.bind(liens);
    liens.goToDestination = dest => this.#suivre(dest, aller);
    bus.on('pagesinit', () => {
      if (this.d.rotation) v.pagesRotation = this.d.rotation;
      this.pret = true;
      // Ouvert derrière un autre onglet : la fenêtre n'a pas encore de taille, on placera en l'affichant.
      this.aPlacer = true;
      if (!this.racine.hidden) { this.#placer(); this.defil.focus({ preventScroll: true }); }
    });
    bus.on('updateviewarea', e => this.#ici(e.location));
    bus.on('pagechanging', () => { this.app.titres(); if (this.bulle.classList.contains('la')) this.bulle.textContent = this.ou(); this.panneau?.suivre(v.currentPageNumber); });
    bus.on('scalechanging', () => { this.echelleT = performance.now(); this.#zoomDit(); });
    bus.on('updatefindmatchescount', e => this.#compter(e.matchesCount));
    bus.on('updatefindcontrolstate', e => this.#compter(e.matchesCount, e.state));
    bus.on('textlayerrendered', () => this.voix?.montrer());
    v.setDocument(this.pdf);
    liens.setDocument(this.pdf);
    this.pdf.annotationStorage.onSetModified = () => { if (!this.rempli) { this.rempli = true; this.outils(); } };
  }

  /**
   * Un dossier scanné au téléphone mélange souvent des pages minuscules et des géantes : on les met
   * toutes à l'échelle de la première (même petit côté), comme des feuilles d'un même classeur.
   */
  #assortir(pdf) {
    const page = pdf.getPage.bind(pdf);
    let ref;
    pdf.getPage = async n => {
      const p = await page(n);
      if (p.facteur) return p;
      const petit = v => Math.min(v.width, v.height);
      const r = ref ??= petit((n === 1 ? p : await page(1)).getViewport({ scale: 1 }));
      const f = r / petit(p.getViewport({ scale: 1 }));
      if (p.facteur) return p;
      p.facteur = Number.isFinite(f) && Math.abs(f - 1) > 0.01 ? f : 1;
      if (p.facteur !== 1) p._pageInfo.userUnit *= p.facteur;
      return p;
    };
  }

  #placer() {
    this.#mise();
    const p = this.d, v = this.viewer;
    if (p.page > 0 || p.haut != null) {
      v.scrollPageIntoView(p.haut != null ? { pageNumber: Math.min(p.page + 1, p.pages), destArray: [null, { name: 'XYZ' }, p.gauche ?? 0, p.haut, null], allowNegativeOffset: true }
        : { pageNumber: Math.min(p.page + 1, p.pages) });
    }
    this.#centrer();
    this.aPlacer = false;
  }

  /** Toutes les pages sont centrées : si l'une déborde, on se place au milieu et non sur son bord. */
  #centrer() {
    const s = this.defil;
    if (Number.isNaN(+this.viewer.currentScaleValue)) s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
  }

  /** Une page ou deux, défilement ou pages qui se tournent, et la bonne taille. */
  #mise() {
    const v = this.viewer, large = this.defil.clientWidth, p = v.getPageView(0);
    if (!p || !large) return;
    const debout = p.width < p.height * 1.05;
    this.double = this.pdf.numPages > 1 && (reglages.pages === 'deux' || (reglages.pages === 'auto' && debout && large >= 1420));
    const tourner = reglages.mode === 'tourner' || this.ecran;
    const spread = !this.double ? SpreadMode.NONE : reglages.couverture ? SpreadMode.EVEN : SpreadMode.ODD;
    const scroll = tourner ? ScrollMode.PAGE : ScrollMode.VERTICAL;
    if (v.scrollMode !== scroll) v.scrollMode = scroll;
    if (v.spreadMode !== spread) v.spreadMode = spread;
    this.racine.classList.toggle('double', this.double);
    this.racine.classList.toggle('tourner', tourner);
    v.currentScaleValue = tourner ? 'page-fit' : this.zoom ?? this.d.zoom ?? 'auto';
    this.#centrer();
  }

  regler() {
    this.racine.dataset.papier = reglages.papier;
    this.seul?.papier();
    if (this.pret && !this.racine.hidden) this.#mise(); else this.aRegler = true;
  }

  taille() {
    if (!this.pret || this.ferme || this.racine.hidden) return;
    if (this.aPlacer) { this.#placer(); return; }
    if (this.aRegler) { this.aRegler = false; this.#mise(); return; }
    const v = this.viewer, avant = this.double;
    const auto = reglages.pages === 'auto' && this.pdf.numPages > 1 && v.getPageView(0).width < v.getPageView(0).height * 1.05 && this.defil.clientWidth >= 1420;
    if (reglages.pages === 'auto' && auto !== avant) this.#mise();
    else if (Number.isNaN(+v.currentScaleValue)) { v.currentScaleValue = v.currentScaleValue; this.#centrer(); }
    v.update();
  }

  /** On retient l'endroit où l'on est, pour y revenir la prochaine fois. */
  #ici(l) {
    if (!this.pret || this.aPlacer || this.racine.hidden) return;
    const d = this.d, vues = this.viewer._getVisiblePages();
    d.page = l.pageNumber - 1;
    d.haut = l.top;
    d.gauche = l.left;
    d.lu = Math.max(...vues.views.filter(x => x.percent > 60).map(x => x.id), l.pageNumber);
    donnees.garder();
    this.app.titres();
  }

  /** « Page 5 sur 9 », ou « Pages 5 et 6 sur 9 ». */
  ou() {
    if (!this.pdf) return '';
    if (this.seul) return `Page ${this.seul.page() + 1} sur ${this.pdf.numPages}`;
    const n = this.pdf.numPages, p = this.viewer?.currentPageNumber ?? 1;
    if (!this.double) return `Page ${p} sur ${n}`;
    const a = reglages.couverture ? (p === 1 ? 1 : p - (p % 2)) : p - ((p + 1) % 2), b = reglages.couverture && a === 1 ? 1 : Math.min(n, a + 1);
    return a === b ? `Page ${a} sur ${n}` : `Pages ${a} et ${b} sur ${n}`;
  }

  montrer(oui) {
    this.racine.hidden = !oui;
    if (!oui) return;
    if (this.pret) { this.viewer.update(); this.taille(); }
    (this.seul?.racine ?? this.defil).focus({ preventScroll: true });
  }

  fermer() {
    this.ferme = true;
    this.voix?.arreter();
    this.viewer?.setDocument(null);
    this.liens?.setDocument(null);
    this.tache?.destroy();
    this.racine.remove();
  }

  // --- Souris et clavier -------------------------------------------------------------------------

  #ecouter() {
    const s = this.defil;
    let dernier = 0, cumul = 0;
    s.addEventListener('scroll', () => {
      const y = s.scrollTop;
      cumul = Math.sign(y - dernier) === Math.sign(cumul) ? cumul + y - dernier : y - dernier;
      dernier = y;
      if (cumul > 60) this.discret(true);
      else if (cumul < -30) this.discret(false);
      this.#filer();
    }, { passive: true });
    let mx = 0, my = 0;
    this.scene.addEventListener('pointermove', e => {
      if (Math.hypot(e.clientX - mx, e.clientY - my) > 5) this.discret(false);
      mx = e.clientX;
      my = e.clientY;
    });
    s.addEventListener('wheel', e => {
      if (!e.ctrlKey || !this.pret) return;
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.#zoomer(Math.exp(-Math.max(-120, Math.min(120, d)) / (Math.abs(d) < 40 ? 100 : 700)), [e.clientX, e.clientY]);
    }, { passive: false });
    // Pincer un écran tactile.
    let ecart = 0;
    const deux = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    s.addEventListener('touchstart', e => { if (e.touches.length === 2) ecart = deux(e.touches); }, { passive: true });
    s.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !ecart) return;
      e.preventDefault();
      const n = deux(e.touches);
      this.#zoomer(n / ecart, [(e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2]);
      ecart = n;
    }, { passive: false });
    s.addEventListener('dblclick', e => {
      // Sur un mot, le double-clic le sélectionne ; ailleurs (scan, marge), il cadre la colonne.
      if (e.target.closest('.textLayer span, a, input, textarea, select') || !getSelection().isCollapsed) return;
      const p = e.target.closest('.page');
      if (!p) return;
      const r = p.getBoundingClientRect();
      this.#cadrer(+p.dataset.pageNumber, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });
    s.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || !/^(https?|mailto|tel|ftp):/i.test(a.href) || a.host === location.host) return;
      e.preventDefault();
      e.stopPropagation();
      this.#lien(a.href);
    }, true);
    s.addEventListener('contextmenu', e => this.#menuPage(e));
    // Le bouton « Précédent » de la souris.
    s.addEventListener('mouseup', e => { if (e.button === 3) { e.preventDefault(); this.revenir(); } });
    new ResizeObserver(() => { clearTimeout(this.minuteur); this.minuteur = setTimeout(() => this.taille(), 60); }).observe(this.scene);
  }

  discret(oui) {
    if (this.pilule.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) oui = false;
    this.pilule.classList.toggle('cachee', oui && !this.pose && !this.voix);
  }

  /** Numéro de page à côté de l'ascenseur quand on file dans un long document. */
  #filer() {
    if (!this.pret || this.pdf.numPages < 8 || reglages.mode === 'tourner') return;
    // Un zoom fait bouger la page sans qu'on file dans le document.
    if (performance.now() - (this.echelleT ?? 0) < 600) { this.filY = null; return; }
    const s = this.defil, t = performance.now(), v = Math.abs(s.scrollTop - (this.filY ?? s.scrollTop)) / Math.max(1, t - (this.filT ?? t));
    this.filY = s.scrollTop;
    this.filT = t;
    if (v < 6 && !this.bulle.classList.contains('la')) return;
    this.bulle.textContent = this.ou();
    this.bulle.style.top = 24 + (s.scrollTop / Math.max(1, s.scrollHeight - s.clientHeight)) * (s.clientHeight - 84) + 'px';
    this.bulle.classList.add('la');
    clearTimeout(this.filFin);
    this.filFin = setTimeout(() => this.bulle.classList.remove('la'), 700);
  }

  touche(e) {
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (this.pose) return false;
    if (ctrl && k === 'f') this.chercher();
    else if (ctrl && k === 'g') this.allerA();
    else if (ctrl && k === 'p') this.imprimer();
    else if (ctrl && k === 's') this.enregistrer();
    else if (ctrl && (k === '+' || k === '=')) this.zoomerPas(1);
    else if (ctrl && (k === '-' || k === '_')) this.zoomerPas(-1);
    else if (ctrl && (e.code === 'Digit0' || e.code === 'Numpad0')) this.#echelle('page-fit');
    else if (ctrl && (e.code === 'Digit1' || e.code === 'Numpad1')) this.#echelle('1');
    else if (ctrl && (e.code === 'Digit2' || e.code === 'Numpad2')) this.largeurTexte();
    else if (e.key === 'F3') this.#suivant(e.shiftKey);
    else if (e.key === 'F4') this.panneauPages();
    else if (e.key === 'Escape') return this.#echapper();
    else if (this.seul) return this.seul.touche(e);
    else if (e.altKey && e.key === 'ArrowLeft') this.revenir();
    else if (ctrl || e.altKey) return false;
    else if (this.voix && k === ' ') this.voix.basculer();
    else if (k === ' ' || k === 'pagedown' || k === 'pageup') this.#ecranSuivant(k === 'pageup' || (k === ' ' && e.shiftKey) ? -1 : 1);
    else if (k === 'home') this.viewer.currentPageNumber = 1;
    else if (k === 'end') this.viewer.currentPageNumber = this.pdf.numPages;
    else if (k === 'arrowright' || k === 'arrowleft') {
      if (this.defil.scrollWidth > this.defil.clientWidth + 4) return false;
      this.#tourner(k === 'arrowright' ? 1 : -1);
    } else if ((k === 'arrowdown' || k === 'arrowup') && this.racine.classList.contains('tourner') && this.defil.scrollHeight <= this.defil.clientHeight + 4) this.#tourner(k === 'arrowdown' ? 1 : -1);
    else return false;
    return true;
  }

  #echapper() {
    if (this.recherche) this.finChercher();
    else if (this.ecran) this.pleinEcran(false);
    else if (this.voix) this.finVoix();
    else if (this.seul) this.texteSeul(false);
    else if (this.panneau) this.panneauPages(false);
    else return false;
    return true;
  }

  #tourner(sens) { sens > 0 ? this.viewer.nextPage() : this.viewer.previousPage(); }
  #ecranSuivant(sens) {
    const s = this.defil;
    if (this.racine.classList.contains('tourner') && s.scrollHeight <= s.clientHeight + 4) { this.#tourner(sens); return; }
    s.scrollBy({ top: sens * (s.clientHeight - 70), behavior: 'smooth' });
  }

  // --- Zoom --------------------------------------------------------------------------------------

  #zoomer(facteur, origine) {
    const v = this.viewer, maintenant = performance.now();
    // pdf.js arrondit au centième : on garde ici la valeur exacte pour que la molette reste douce.
    if (!this.visee || maintenant - this.viseeT > 400) this.visee = v.currentScale;
    this.visee = Math.max(0.2, Math.min(10, this.visee * facteur));
    this.viseeT = maintenant;
    v.updateScale({ drawingDelay: 250, scaleFactor: this.visee / v.currentScale, origin: origine });
    this.zoom = String(v.currentScale);
    this.#retenirZoom();
  }
  zoomerPas(n) {
    if (this.seul) { this.seul.taille(n); return; }
    n > 0 ? this.viewer.increaseScale({ drawingDelay: 200 }) : this.viewer.decreaseScale({ drawingDelay: 200 });
    this.zoom = String(this.viewer.currentScale);
    this.#retenirZoom();
  }
  #echelle(v) {
    this.viewer.currentScaleValue = v;
    this.#centrer();
    this.zoom = v;
    this.#retenirZoom();
  }
  #retenirZoom() {
    if (reglages.mode !== 'tourner') this.d.zoom = this.zoom;
    donnees.garder();
  }
  #zoomDit() { if (this.pourcent) this.pourcent.textContent = Math.round(this.viewer.currentScale * 100) + ' %'; }

  largeurTexte() {
    const v = this.viewer._getVisiblePages().views[0];
    if (v) this.#cadrer(v.id, 0.5, 0.5, true);
  }

  /** Zoome pile sur la largeur de la colonne, sans les marges ; une seconde fois, on revient. */
  async #cadrer(n, fx, fy, toute = false) {
    const col = colonne(await dessiner(await this.pdf.getPage(n), 420, { rotation: this.viewer.pagesRotation }), fx, fy, toute);
    if (!col) return;
    const v = this.viewer, vue = v.getPageView(n - 1), s = this.defil;
    const cible = Math.min(2.4, (s.clientWidth - 40) / ((col[1] - col[0]) * vue.width / vue.scale));
    if (Math.abs(cible - v.currentScale) < 0.03 && !toute) { this.#echelle('auto'); return; }
    const avant = vue.div.getBoundingClientRect(), y = avant.top + fy * avant.height;
    v.currentScale = Math.round(cible * 100) / 100;
    this.zoom = String(v.currentScale);
    this.#retenirZoom();
    const r = vue.div.getBoundingClientRect(), c = s.getBoundingClientRect();
    s.scrollLeft += r.left + (col[0] + col[1]) / 2 * r.width - (c.left + s.clientWidth / 2);
    if (!toute) s.scrollTop += r.top + fy * r.height - y;
  }

  // --- La pilule d'outils ------------------------------------------------------------------------

  outils() {
    const p = this.pilule;
    p.className = 'pilule';
    if (this.seul) {
      p.replaceChildren(outil('plus_petit', 'Plus petit', 'Réduire le texte (Ctrl −)', () => this.seul.taille(-1)),
        outil('plus_grand', 'Plus grand', 'Agrandir le texte (Ctrl +)', () => this.seul.taille(1)),
        outil('affichage', 'Affichage', 'Couleur du papier et façon de lire', () => this.affichage()),
        outil('ecouter', 'Écouter', 'Une voix lit le PDF', () => this.ecouter()),
        outil('document', 'Page', 'Revenir aux pages du PDF (Échap)', () => this.texteSeul(false)));
      return;
    }
    this.pourcent = el('button.pourcent', { type: 'button', title: 'Choisir le zoom', onclick: () => this.#menuZoom() });
    p.replaceChildren(
      outil('pages', 'Pages', 'Miniatures et sommaire (F4)', () => this.panneauPages()),
      outil('chercher', 'Chercher', 'Chercher dans ce PDF (Ctrl+F)', () => this.chercher()),
      outil('affichage', 'Affichage', 'Couleur du papier et façon de lire', () => this.affichage()),
      outil('ecouter', 'Écouter', 'Une voix lit le PDF', () => this.ecouter()),
      outil('signer', 'Signer', 'Signer ce PDF', () => this.signer()),
      outil('imprimer', 'Imprimer', 'Imprimer (Ctrl+P)', () => this.imprimer()),
      outil('partager', 'Partager', 'Envoyer ou copier le fichier', () => partager(this.d)),
      ...(this.rempli ? [outil('enregistrer', 'Enregistrer', 'Enregistrer le formulaire rempli (Ctrl+S)', () => this.enregistrer())] : []),
      el('span.trait'),
      el('div.zoom', {}, rond('moins', 'Dézoomer (Ctrl −)', () => this.zoomerPas(-1)), this.pourcent, rond('ajouter', 'Zoomer (Ctrl +)', () => this.zoomerPas(1))));
    this.#zoomDit();
  }

  #menuZoom() {
    menu(this.pourcent, [
      ['colonne', 'Largeur du texte', () => this.largeurTexte(), 'Ctrl 2'],
      ['largeur', 'Largeur de la page', () => this.#echelle('page-width')],
      ['page_entiere', 'Page entière', () => this.#echelle('page-fit'), 'Ctrl 0'],
      ['une', 'Taille réelle, 100 %', () => this.#echelle('1'), 'Ctrl 1'],
      ['verifie', 'Automatique', () => this.#echelle('auto')],
    ]);
  }

  plus(b) {
    menu(b, [
      ['texte', this.seul ? 'Revenir aux pages' : 'Texte seul', () => this.texteSeul(!this.seul)],
      ['pivoter', 'Faire pivoter les pages', () => this.pivoter()],
      ['plein_ecran', 'Plein écran', () => this.pleinEcran(true), 'F11'],
      null,
      ['enregistrer', 'Enregistrer une copie…', () => this.enregistrer(), 'Ctrl S'],
      PEUT.dossier && ['dossier', 'Afficher dans le dossier', () => montrer(this.d)],
      PEUT.fenetre && ['fenetre', 'Ouvrir dans une nouvelle fenêtre', () => hote('fenetre', { chemin: this.d.chemin })],
      PEUT.autreApp && ['lien', 'Ouvrir avec une autre app…', () => hote('autreApp', { chemin: this.d.chemin })],
      null,
      ['info', 'Informations', () => this.informations()],
    ]);
  }

  #menuPage(e) {
    e.preventDefault();
    const s = getSelection().toString().trim();
    if (s) {
      menu({ x: e.clientX, y: e.clientY }, [
        ['copier', 'Copier', () => { navigator.clipboard.writeText(s); dire('Copié'); }, 'Ctrl C'],
        ['web', 'Chercher sur le Web', () => hote('naviguer', { adresse: 'https://www.google.com/search?q=' + encodeURIComponent(s.slice(0, 300)) })],
        ['chercher', 'Chercher dans ce PDF', () => this.chercher(s.replace(/\s+/g, ' ').slice(0, 120))],
        ['ecouter', 'Écouter à partir d’ici', () => this.ecouter(+(e.target.closest('.page')?.dataset.pageNumber ?? this.viewer.currentPageNumber) - 1, s)],
      ]);
      return;
    }
    const n = +(e.target.closest('.page')?.dataset.pageNumber ?? this.viewer?.currentPageNumber ?? 1);
    if (!this.pret) return;
    menu({ x: e.clientX, y: e.clientY }, [
      ['ecouter', 'Écouter cette page', () => this.ecouter(n - 1)],
      ['texte', 'Texte seul', () => this.texteSeul(true)],
      ['colonne', 'Largeur du texte', () => this.largeurTexte(), 'Ctrl 2'],
      ['pivoter', 'Faire pivoter les pages', () => this.pivoter()],
      null,
      ['signer', 'Signer ici', () => this.signer({ x: e.clientX, y: e.clientY })],
      ['imprimer', 'Imprimer', () => this.imprimer(), 'Ctrl P'],
    ]);
  }

  affichage() {
    const refaire = () => this.app.regler();
    const poser = k => v => { reglages[k] = v; donnees.garder(); refaire(); };
    const f = feuille('Affichage', el('div', {},
      el('h4', {}, 'Couleur du papier'), segments([['blanc', 'soleil', 'Blanc'], ['sepia', 'sepia', 'Sépia'], ['nuit', 'lune', 'Nuit']], reglages.papier, poser('papier')),
      !this.seul && [el('h4', {}, 'Façon de lire'), segments([['defiler', 'defiler', 'Défiler'], ['tourner', 'tourner', 'Tourner les pages']], reglages.mode, poser('mode')),
        el('h4', {}, 'Pages à l’écran'), segments([['auto', 'livre', 'Auto'], ['une', 'une', 'Une'], ['deux', 'deux', 'Deux']], reglages.pages, poser('pages')),
        interrupteur('Laisser la première page seule, comme une couverture', reglages.couverture, poser('couverture'))],
      ligne('texte', this.seul ? 'Revenir aux pages' : 'Texte seul', () => { f.fermer(); this.texteSeul(!this.seul); },
        this.seul ? null : 'Le texte s’adapte à la fenêtre, à la taille que tu veux')));
  }

  // --- Recherche ---------------------------------------------------------------------------------

  chercher(q = null) {
    if (this.seul) this.texteSeul(false);
    if (!this.pret) return;
    if (!this.recherche) {
      let m;
      this.champ = el('input', { type: 'text', placeholder: 'Chercher dans ce PDF', spellcheck: false,
        oninput: () => { clearTimeout(m); m = setTimeout(() => this.#lancer(), this.champ.value.trim().length < 2 ? 700 : 220); },
        onkeydown: e => {
          if (e.key === 'Enter') { e.preventDefault(); this.#suivant(e.shiftKey); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.finChercher(); }
        } });
      this.compte = el('span.compte', { role: 'status' });
      this.recherche = el('div.recherche', { role: 'search' }, icone('chercher', 22), this.champ, this.compte,
        rond('haut', 'Résultat précédent (Maj+Entrée)', () => this.#suivant(true)), rond('bas', 'Résultat suivant (Entrée)', () => this.#suivant(false)),
        rond('fermer', 'Fermer (Échap)', () => this.finChercher()));
      this.scene.append(this.recherche);
    }
    if (q != null) this.champ.value = q;
    this.champ.focus();
    this.champ.select();
    if (this.champ.value) this.#lancer();
  }
  #lancer(type = '', avant = false) {
    this.cherchee = this.champ.value.trim();
    this.compte.textContent = this.cherchee ? '…' : '';
    this.bus.dispatch('find', { source: this, type, query: this.cherchee, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: avant, matchDiacritics: false });
  }
  #suivant(avant) {
    if (!this.recherche) { this.chercher(); return; }
    if (this.champ.value.trim() !== this.cherchee) this.#lancer();
    else this.#lancer('again', avant);
  }
  #compter(c, etat) {
    if (!this.recherche || !this.cherchee) return;
    if (c?.total) this.compte.textContent = `${c.current || 1} sur ${c.total}`;
    else if (etat === 1) {
      this.compte.textContent = 'Aucun';
      clearTimeout(this.vide);
      this.vide = setTimeout(async () => {
        const t = await this.flux.page(this.viewer.currentPageNumber - 1);
        if (!t.length && this.recherche && this.compte.textContent === 'Aucun') dire('Ce PDF est une image scannée : il ne contient pas de texte à chercher.');
      }, 700);
    } else if (etat === 3) this.compte.textContent = '…';
  }
  finChercher() {
    this.bus.dispatch('findbarclose', { source: this });
    this.recherche?.remove();
    this.recherche = null;
    this.defil.focus({ preventScroll: true });
  }

  // --- Pages, texte seul, voix -------------------------------------------------------------------

  panneauPages(oui = !this.panneau) {
    if (!oui) { this.panneau?.fermer(); this.panneau = null; return; }
    if (this.panneau || !this.pret) return;
    this.panneau = new PanneauPages(this);
    this.racine.prepend(this.panneau.racine);
    this.panneau.suivre(this.viewer.currentPageNumber, true);
  }

  aller(n) {
    n = Math.max(1, Math.min(this.pdf.numPages, n));
    if (this.seul) this.seul.aller(n - 1); else this.viewer.currentPageNumber = n;
  }
  allerA() {
    if (!this.pdf) return;
    const c = el('input.saisie', { type: 'number', min: 1, max: this.pdf.numPages, value: this.d.page + 1 });
    const go = () => { f.fermer(); if (+c.value) this.aller(+c.value); };
    c.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const f = feuille('Aller à la page', el('div', {}, c, el('div.boutons', {}, bouton('Annuler', () => f.fermer()), bouton('Aller', go, true))));
    c.focus();
    c.select();
  }

  texteSeul(oui) {
    if (!!this.seul === oui || !this.pret) return;
    if (this.recherche) this.finChercher();
    if (oui) {
      this.panneauPages(false);
      this.seul = new TexteSeul(this, this.d.page);
      this.scene.insertBefore(this.seul.racine, this.bulle);
      this.seul.racine.focus({ preventScroll: true });
    } else {
      const n = this.seul.page();
      this.seul.fermer();
      this.seul = null;
      this.viewer.currentPageNumber = n + 1;
      this.defil.focus({ preventScroll: true });
    }
    this.racine.classList.toggle('seul', oui);
    if (this.voix) this.voix.montrer(); else this.outils();
    this.app.titres();
  }

  ecouter(page = this.seul ? this.seul.page() : this.viewer.currentPageNumber - 1, debut = null) {
    if (!this.pret) return;
    this.voix?.arreter();
    this.voix = new Voix(this, page, debut);
    this.voix.commandes(this.pilule);
  }
  finVoix() {
    this.voix?.arreter();
    this.voix = null;
    this.outils();
  }

  // --- Actions -----------------------------------------------------------------------------------

  signer(ou = null) {
    if (!this.pret) return;
    if (this.seul) this.texteSeul(false);
    if (this.voix) this.finVoix();
    signer(this, ou);
  }

  pivoter() {
    this.d.rotation = this.viewer.pagesRotation = (this.viewer.pagesRotation + 90) % 360;
    this.panneau?.refaire();
    donnees.garder();
  }

  imprimer() { if (this.pdf) imprimer(this); }

  /** Les octets du PDF, avec ce qui a été écrit dans ses champs. */
  octets() { return this.rempli ? this.pdf.saveDocument() : this.pdf.getData(); }

  async enregistrer() {
    if (!this.pdf) return;
    try {
      const c = this.rempli ? await ecrire({ nom: `${this.d.nom} (rempli)`, demander: true, pres: this.d.origineChemin ?? this.d.chemin }, await this.octets())
        : await hote('copie', { chemin: this.d.chemin, nom: this.d.nom });
      if (!c) return;
      dire('Enregistré : ' + c.split('\\').pop(), PEUT.dossier ? { nom: 'Afficher', faire: () => hote('montrer', { chemin: c }) } : null);
    } catch (e) {
      console.error(e);
      dire('Enregistrement impossible à cet endroit. Choisis un autre dossier.');
    }
  }

  async pleinEcran(oui = !this.ecran) {
    if (!this.pret || oui === !!this.ecran) return;
    if (this.seul) this.texteSeul(false);
    this.panneauPages(false);
    const n = this.viewer.currentPageNumber;
    this.ecran = oui;
    document.body.classList.toggle('ecran', oui);
    await hote('pleinEcran', { oui });
    this.#mise();
    this.viewer.currentPageNumber = n;
    if (oui) { this.discret(true); dire('Échap pour quitter le plein écran'); }
  }

  /** Un lien du document ou du sommaire : on y va, et on peut revenir d'où l'on vient. */
  async #suivre(dest, aller) {
    const d = this.d;
    if (this.seul) {
      const e = typeof dest === 'string' ? await this.pdf.getDestination(dest) : await dest, p = e?.[0];
      if (p != null) this.seul.aller(Number.isInteger(p) ? p : await this.pdf.getPageIndex(p));
      return;
    }
    const avant = { page: d.page, haut: d.haut, gauche: d.gauche };
    await aller(dest);
    (this.retours ??= []).push(avant);
    dire(`Page ${this.viewer.currentPageNumber}`, { nom: 'Revenir', faire: () => this.revenir() });
  }
  revenir() {
    const r = this.retours?.pop();
    if (!r) return;
    taire();
    this.viewer.scrollPageIntoView({ pageNumber: r.page + 1, destArray: [null, { name: 'XYZ' }, r.gauche ?? 0, r.haut, null], allowNegativeOffset: true });
  }

  #lien(url) {
    const f = feuille('Ouvrir ce lien ?', el('div', {}, el('p.adresse', {}, url),
      el('div.boutons', {}, bouton('Copier l’adresse', () => { navigator.clipboard.writeText(url); f.fermer(); dire('Copié'); }),
        bouton('Ouvrir', () => { f.fermer(); hote('naviguer', { adresse: url }); }, true))));
  }

  async informations() {
    const m = await this.pdf.getMetadata().catch(() => null), i = m?.info ?? {}, d = this.d, p = await this.pdf.getPage(1), v = p.getViewport({ scale: 1 });
    const cm = x => (x / 72 * 2.54).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const L = [['Nom', d.nom], ['Pages', d.pages], ['Format', `${cm(v.width)} × ${cm(v.height)} cm`], ['Taille', taille(d.taille ?? 0)], ['Reçu par', d.source],
      ['Date', d.date && `${jour(d.date)}, ${heure(d.date)}`], ['Titre', i.Title], ['Auteur', i.Author], ['Créé avec', i.Creator || i.Producer], ['Emplacement', d.origineChemin ?? d.chemin]].filter(x => x[1]);
    feuille('Informations', el('dl.infos', {}, ...L.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, String(b))])));
  }
}
