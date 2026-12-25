/**
 * LES HALOS, cuits une fois par couleur.
 *
 * Chaque point lumineux fabriquait son `createRadialGradient` à chaque image.
 * Une étincelle est toujours le même rond flou : on le peint une fois par
 * couleur, et on le pose à la taille qu'il faut. C'est ce qui permet d'en
 * mettre partout sans que le téléphone le sente.
 */

import { rgba } from '../coeur/couleurs.js';
import { TAU } from '../coeur/geometrie.js';

const COTE = 64;
const cuits = new Map<string, HTMLCanvasElement>();

function halo(couleur: string): HTMLCanvasElement {
  const deja = cuits.get(couleur);
  if (deja) return deja;
  const t = document.createElement('canvas');
  t.width = COTE;
  t.height = COTE;
  const c = t.getContext('2d');
  if (c) {
    const m = COTE / 2;
    const g = c.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, rgba(couleur, 1));
    g.addColorStop(0.18, rgba(couleur, 0.62));
    g.addColorStop(0.45, rgba(couleur, 0.2));
    g.addColorStop(1, rgba(couleur, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, COTE, COTE);
  }
  cuits.set(couleur, t);
  return t;
}

/** Un halo de rayon `r`. `couleur` en `#rrggbb`. */
export function poserHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  couleur: string,
  a = 1,
): void {
  if (a <= 0.01 || r <= 0.2) return;
  const avant = ctx.globalAlpha;
  ctx.globalAlpha = avant * Math.min(1, a);
  ctx.drawImage(halo(couleur), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = avant;
}

/** Un point de lumière : son halo, et un cœur presque blanc. */
export function poserEtincelle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  couleur: string,
  a = 1,
): void {
  poserHalo(ctx, x, y, r * 4.5, couleur, a * 0.8);
  ctx.fillStyle = `rgba(255,255,255,${0.9 * Math.min(1, a)})`;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, TAU);
  ctx.fill();
}
