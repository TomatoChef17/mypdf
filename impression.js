// Imprimer : chaque page devient une image nette, puis Windows prend la suite.
import { pdfjs } from './moteur.js';
import { bouton, dire, el, feuille } from './ui.js';

export async function imprimer(l) {
  const n = l.pdf.numPages, zone = document.getElementById('impression');
  if (zone.childElementCount) return;
  const barre = el('i'), dit = el('p', {}, 'Page 1');
  let arret = false;
  const f = n > 3 ? feuille('Préparation de l’impression', el('div', {}, dit, el('div.jauge', {}, barre), el('div.boutons', {}, bouton('Annuler', () => f.fermer()))), { surFermer: r => { if (r !== 'fini') arret = true; } }) : null;
  const ppp = n > 60 ? 170 : n > 20 ? 220 : 300;
  const formats = new Map(), urls = [];
  const style = el('style');
  try {
    zone.append(style);
    for (let i = 1; i <= n; i++) {
      if (arret) return;
      const page = await l.pdf.getPage(i), un = 1 / (page.facteur ?? 1), v = page.getViewport({ scale: un, rotation: (page.rotate + (l.viewer?.pagesRotation ?? 0)) % 360 });
      const cle = `${Math.round(v.width)}x${Math.round(v.height)}`;
      if (!formats.has(cle)) formats.set(cle, { nom: 'f' + formats.size, w: v.width, h: v.height });
      const k = Math.min(ppp / 72, Math.sqrt(36e6 / (v.width * v.height)));
      const canvas = document.createElement('canvas'), vue = page.getViewport({ scale: k * un, rotation: v.rotation });
      canvas.width = Math.floor(vue.width);
      canvas.height = Math.floor(vue.height);
      await page.render({ canvas, viewport: vue, intent: 'print', annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE, printAnnotationStorage: l.pdf.annotationStorage.print }).promise;
      const u = URL.createObjectURL(await new Promise(o => canvas.toBlob(o, 'image/jpeg', 0.93)));
      urls.push(u);
      const img = el('img', { src: u, alt: '' });
      const feuillet = el('div.feuillet', {}, img);
      feuillet.style.page = formats.get(cle).nom;
      await img.decode();
      zone.append(feuillet);
      canvas.width = canvas.height = 0;
      dit.textContent = `Page ${i} sur ${n}`;
      barre.style.width = 100 * i / n + '%';
    }
    style.textContent = [...formats.values()].map(x => `@page ${x.nom}{size:${x.w}pt ${x.h}pt;margin:0}`).join('') + `@page{size:${[...formats.values()][0].w}pt ${[...formats.values()][0].h}pt;margin:0}`;
    f?.fermer('fini');
    await new Promise(oui => {
      addEventListener('afterprint', oui, { once: true });
      requestAnimationFrame(() => window.print());
    });
  } catch (e) {
    console.error(e);
    f?.fermer('fini');
    dire('Impression impossible pour ce PDF.');
  } finally {
    zone.replaceChildren();
    urls.forEach(u => URL.revokeObjectURL(u));
  }
}
