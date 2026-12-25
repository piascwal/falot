/**
 * LES PAROIS — la hauteur des murs, vue de haut.
 *
 * Un mur était une tuile posée à plat : de la brique vue de face, au même
 * niveau que le sol. On ne savait pas si on regardait une paroi ou un tapis.
 * Un mur vu de haut, c'est deux choses : son DESSUS (la tuile `dessus`, cuite
 * dans les blocs de `plancher.ts`) et sa FACE, qu'on voit d'autant mieux qu'on
 * s'en éloigne. C'est cette face qu'on dessine ici.
 *
 * LE POINT DE FUITE EST FALOT, pas le milieu de l'écran. Ce qu'il éclaire est
 * toujours une face tournée vers lui : la perspective et la lumière disent donc
 * exactement la même chose, et les faces glissent quand il marche. Un point de
 * fuite au centre de l'écran montrait, au bord d'une zone, des faces dans le
 * noir et rien là où l'on regarde.
 *
 * LA FACE MANGE LE MUR, JAMAIS LE SOL. Elle part du pied de la paroi et rentre
 * dans la pierre. Rien de ce sur quoi on marche n'est caché, et les collisions
 * restent là où on les voit.
 *
 * LE COÛT : tout est regroupé en quelques chemins remplis d'un motif, quel que
 * soit le nombre de murs. Pas un `drawImage` par paroi.
 */

import { CASE } from '../coeur/dimensions.js';
import { clamp } from '../coeur/geometrie.js';
import { porteeFaisceau, rayonHalo } from '../coeur/lectures.js';
import type { Partie } from '../coeur/types.js';
import type { Ecran } from './ecran.js';
import { tuiles } from './tuiles.js';

/** Ce qu'on voit d'une face quand on est à son pied, puis par pixel de recul. */
const PIED = 14;
const RECUL = 0.17;
/** Jamais plus des deux tiers du mur : il doit lui rester un dessus. */
const PROFOND = CASE * 0.7;
/** La face du fond se voit mieux que les autres : la caméra penche un rien. */
const PENCHE = 1.35;

/** De combien le haut d'une paroi s'écarte de son pied, à `d` pixels de Falot.
 *  Doux autour de zéro : sans ça, un angle sautait d'un côté à l'autre au
 *  moment précis où Falot passait devant. */
export function ecartDuHaut(d: number): number {
  const e = PIED * Math.tanh(d / 16) + d * RECUL;
  return clamp(e, -PROFOND, PROFOND);
}

let motifs: { face: CanvasPattern | null; cote: CanvasPattern | null } | null = null;

/** La brique des faces : la même que l'ancien mur, deux fois plus claire. Une
 *  face reçoit la lumière de plein fouet, un dessus ne la reçoit qu'en rasant. */
function briques(ctx: CanvasRenderingContext2D): NonNullable<typeof motifs> {
  if (motifs) return motifs;
  const t = tuiles();
  const deux = document.createElement('canvas');
  deux.width = t.taille * 2;
  deux.height = t.taille;
  const c = deux.getContext('2d');
  if (c) {
    for (const [i, v] of [2, 4].entries()) {
      const poser = () =>
        c.drawImage(
          t.mur,
          v * t.taille,
          0,
          t.taille,
          t.taille,
          i * t.taille,
          0,
          t.taille,
          t.taille,
        );
      c.globalCompositeOperation = 'source-over';
      poser();
      c.globalCompositeOperation = 'lighter';
      poser();
      c.globalAlpha = 0.5;
      poser();
      c.globalAlpha = 1;
    }
  }
  motifs = {
    face: ctx.createPattern(deux, 'repeat'),
    cote: ctx.createPattern(deux, 'repeat'),
  };
  return motifs;
}

/** Les cases de pierre dont on voit la face du bas : c'est là que pend le
 *  lierre, et `sol.ts` l'y repose par-dessus la brique. */
export type FaceDuFond = (cx: number, cy: number) => void;

export function dessinerParois(
  ecran: Ecran,
  partie: Partie,
  c0x: number,
  c1x: number,
  c0y: number,
  c1y: number,
  garnir: FaceDuFond,
): void {
  const { ctx, cam } = ecran;
  const { zone, joueur } = partie;
  const { x: fx, y: fy } = joueur;
  const pierre = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= zone.cols || cy >= zone.lignes || zone.mur[cy][cx] === 1;

  // SEULEMENT CE QUI EST ÉCLAIRÉ. Le reste est sous une nuit opaque : on le
  // dessinerait pour personne.
  const lampes: [number, number, number][] = [
    [fx, fy, Math.max(rayonHalo(partie), porteeFaisceau(joueur)) + CASE],
  ];
  for (const t of zone.torches) if (t.reste > 0) lampes.push([t.x, t.y, t.r + CASE]);
  for (const b of zone.braises) lampes.push([b.x, b.y, b.r + CASE]);
  for (const p of zone.persos)
    if (p.calme || p.eclaire || p.rayonsVue) lampes.push([p.x, p.y, CASE * 6]);
  const eclairee = (x: number, y: number) =>
    lampes.some(([lx, ly, r]) => Math.abs(lx - x) < r && Math.abs(ly - y) < r);

  const fond = new Path2D(); // la face du mur du haut
  const bas = new Path2D();
  const cotes = new Path2D();
  const ombre = new Path2D(); // la moitié basse de toutes les faces
  const pied = new Path2D(); // la jointure avec le sol
  const crete = new Path2D(); // l'arête du haut
  const aGarnir: [number, number][] = [];

  const haut = (x: number, y: number): [number, number] => {
    const dy = ecartDuHaut(y - fy);
    return [ecartDuHaut(x - fx), dy < 0 ? Math.max(-PROFOND, dy * PENCHE) : dy];
  };

  /**
   * Une face, du pied `a → b` vers la pierre. Aux deux bouts, le haut ne
   * s'écarte le long du mur que s'il reste au-dessus de la pierre : sinon il
   * déborderait sur le sol d'à côté.
   */
  const face = (
    chemin: Path2D,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    debordeA: boolean,
    debordeB: boolean,
    horizontale: boolean,
  ) => {
    let [ha, va] = haut(ax, ay);
    let [hb, vb] = haut(bx, by);
    if (horizontale) {
      if (ha < 0 && debordeA) ha = 0;
      if (hb > 0 && debordeB) hb = 0;
    } else {
      if (va < 0 && debordeA) va = 0;
      if (vb > 0 && debordeB) vb = 0;
    }
    const x0 = ax - cam.x;
    const y0 = ay - cam.y;
    const x1 = bx - cam.x;
    const y1 = by - cam.y;
    const quad = (c: Path2D, k: number) => {
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.lineTo(x1 + hb * k, y1 + vb * k);
      c.lineTo(x0 + ha * k, y0 + va * k);
      c.closePath();
    };
    quad(chemin, 1);
    quad(ombre, 0.42);
    pied.moveTo(x0, y0);
    pied.lineTo(x1, y1);
    crete.moveTo(x0 + ha, y0 + va);
    crete.lineTo(x1 + hb, y1 + vb);
  };

  for (let cy = c0y - 1; cy <= c1y + 1; cy++)
    for (let cx = c0x - 1; cx <= c1x + 1; cx++) {
      if (pierre(cx, cy)) continue;
      const x = cx * CASE;
      const y = cy * CASE;
      if (!eclairee(x + CASE / 2, y + CASE / 2)) continue;
      const x1 = x + CASE;
      const y1 = y + CASE;
      if (pierre(cx, cy - 1) && y < fy) {
        face(fond, x, y, x1, y, !pierre(cx - 1, cy - 1), !pierre(cx + 1, cy - 1), true);
        aGarnir.push([cx, cy - 1]);
      }
      if (pierre(cx, cy + 1) && y1 > fy)
        face(bas, x, y1, x1, y1, !pierre(cx - 1, cy + 1), !pierre(cx + 1, cy + 1), true);
      if (pierre(cx - 1, cy) && x < fx)
        face(cotes, x, y, x, y1, !pierre(cx - 1, cy - 1), !pierre(cx - 1, cy + 1), false);
      if (pierre(cx + 1, cy) && x1 > fx)
        face(cotes, x1, y, x1, y1, !pierre(cx + 1, cy - 1), !pierre(cx + 1, cy + 1), false);
    }

  const m = briques(ctx);
  const e = CASE / tuiles().taille;
  // Les assises sont tassées d'un tiers : on regarde la paroi en plongée.
  m.face?.setTransform(new DOMMatrix().translate(-cam.x, -cam.y).scale(e, e * 0.66));
  ctx.fillStyle = m.face ?? '#34343f';
  ctx.fill(fond);
  ctx.fill(bas);
  // Sur un côté, les assises courent le long du mur : la même brique, tournée.
  m.cote?.setTransform(
    new DOMMatrix()
      .translate(-cam.x, -cam.y)
      .rotate(90)
      .scale(e, e * 0.66),
  );
  ctx.fillStyle = m.cote ?? '#2c2c36';
  ctx.fill(cotes);
  // Trois valeurs pour trois orientations : c'est ce qui fait lire un volume
  // avant même qu'on ait vu la brique. Le fond reste le plus clair.
  ctx.fillStyle = 'rgba(8,8,18,0.26)';
  ctx.fill(cotes);
  ctx.fillStyle = 'rgba(8,8,18,0.42)';
  ctx.fill(bas);
  ctx.fillStyle = 'rgba(5,5,12,0.3)';
  ctx.fill(ombre);

  for (const [cx, cy] of aGarnir) garnir(cx, cy);

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(3,3,8,0.6)';
  ctx.lineWidth = 4;
  ctx.stroke(pied);
  // L'ARÊTE : une ombre juste derrière, un liseré clair dessus. C'est le
  // détail qui dit que le dessus est plus haut que la face.
  ctx.strokeStyle = 'rgba(4,4,10,0.5)';
  ctx.lineWidth = 4.5;
  ctx.stroke(crete);
  ctx.strokeStyle = 'rgba(176,188,226,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke(crete);
  ctx.lineCap = 'butt';
}
