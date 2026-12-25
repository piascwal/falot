/**
 * Le texte dans le monde, et les flèches de bord d'écran.
 *
 * `shadowBlur` sur du texte est ce qui coûte le plus cher de toute l'image :
 * mesuré, les deux lignes du portail à elles seules prenaient 11 ms sur 60
 * (processeur étranglé six fois), et elles sont dessinées à CHAQUE image. Un
 * liseré sombre donne la même lisibilité pour presque rien.
 */

import { rgba } from '../coeur/couleurs.js';
import { TAU } from '../coeur/geometrie.js';
import type { Ecran } from './ecran.js';
import { poserHalo } from './lueurs.js';

/** Les deux voix du jeu : `TITRAGE` pour ce qui compte et ce qui nomme, `RECIT`
 *  pour ce qui raconte. Les mêmes que dans `styles.css`. */
export const TITRAGE = "'Nunito Variable', system-ui, sans-serif";
export const RECIT = "'Fraunces Variable', Georgia, serif";

export function texteCerne(
  ecran: Ecran,
  txt: string,
  x: number,
  y: number,
  couleur: string,
  epaisseur?: number,
): void {
  const { ctx } = ecran;
  ctx.lineJoin = 'round';
  ctx.lineWidth = epaisseur || 3.5;
  ctx.strokeStyle = 'rgba(6,7,12,0.92)';
  ctx.strokeText(txt, x, y);
  ctx.fillStyle = couleur;
  ctx.fillText(txt, x, y);
}

export function flecheVers(
  ecran: Ecran,
  wx: number,
  wy: number,
  couleur: string,
  temps: number,
): void {
  const { ctx, cam, W, H } = ecran;
  const x = wx - cam.x,
    y = wy - cam.y;
  if (x > 30 && x < W - 30 && y > 80 && y < H - 30) return; // déjà à l'écran
  // Au bord de l'écran, dans sa direction : une pastille qui respire et une
  // pointe qui pousse vers dehors.
  const a = Math.atan2(y - H / 2, x - W / 2);
  const rx = W / 2 - 34;
  const ry = H / 2 - 96;
  const e = Math.min(
    rx / Math.max(0.001, Math.abs(Math.cos(a))),
    ry / Math.max(0.001, Math.abs(Math.sin(a))),
  );
  const pousse = Math.abs(Math.sin(temps * 3)) * 4;
  ctx.save();
  ctx.translate(W / 2 + Math.cos(a) * e, H / 2 + Math.sin(a) * e);
  poserHalo(ctx, 0, 0, 34, couleur, 0.5);
  ctx.fillStyle = 'rgba(14,13,20,0.9)';
  ctx.strokeStyle = rgba(couleur, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, TAU);
  ctx.fill();
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(25 + pousse, 0);
  ctx.lineTo(17 + pousse, 6);
  ctx.lineTo(17 + pousse, -6);
  ctx.fill();
  ctx.restore();
}
