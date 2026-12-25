/**
 * LES TORCHES.
 *
 * Éteinte, la tête est grise. Allumée, elle brûle, et le décor suit
 * (la lueur chaude au sol est peinte par la scène, pas ici).
 */

import { CASE } from '../coeur/dimensions.js';
import { clamp } from '../coeur/geometrie.js';
import type { Torche } from '../coeur/types.js';
import type { Ecran } from './ecran.js';
import { poserHalo } from './lueurs.js';
import { tuiles } from './tuiles.js';

const HAUT = CASE * 0.42; // hauteur du manche
const LARGE = CASE * 0.1; // largeur du manche
const TETE = CASE * 0.17; // côté de la tête

/** Les trois langues : couleur, demi-largeur, hauteur (en têtes), vitesse. */
const LANGUES = [
  ['rgba(255,122,48,0.85)', 0.62, 2.5, 7],
  ['rgba(255,184,84,0.95)', 0.44, 1.8, 9],
  ['rgba(255,247,214,1)', 0.25, 1.1, 12],
] as const;

/**
 * `vive` : ce qu'il reste de flamme, de 0 (éteinte) à 1. `temps` sert au
 * battement de la tête allumée — le seul mouvement qu'on s'autorise.
 */
export function dessinerTorche(ecran: Ecran, t: Torche, vive: number, temps: number): void {
  const { ctx, cam } = ecran;
  const x = t.x - cam.x;
  const y = t.y - cam.y;
  const v = clamp(vive, 0, 1);

  const t2 = tuiles();
  // --- le manche : du bois et un collier, dessinés dans la planche ---
  ctx.save();
  ctx.globalAlpha = v > 0 ? 1 : 0.85; // morte, elle se fait discrète
  ctx.drawImage(t2.torche, x - LARGE / 2, y - HAUT * 0.35, LARGE, HAUT);
  ctx.restore();

  // --- la tête : du charbon quand elle est morte, du feu quand elle brûle ---
  const bat = v > 0 ? 1 + Math.sin(temps * 9 + t.phase) * 0.08 : 1;
  const cote = TETE * bat;
  const ty = y - HAUT * 0.35 - cote * 0.55;
  if (v > 0) {
    // LA FLAMME. Trois langues emboîtées qui ondulent chacune à son rythme, et
    // deux escarbilles. Un carré jaune qui bat ne brûlait pas.
    poserHalo(ctx, x, ty - cote * 0.3, cote * 2.6, '#ffb05c', 0.55 + v * 0.3);
    for (const [couleur, l, h, w] of LANGUES) {
      const penche = Math.sin(temps * w + t.phase) * cote * 0.28;
      const haut = cote * h * (0.62 + v * 0.38) * (1 + Math.sin(temps * w * 1.7) * 0.1);
      const large = cote * l;
      const pied = ty + cote * 0.45;
      ctx.fillStyle = couleur;
      ctx.beginPath();
      ctx.moveTo(x - large, pied - large * 0.4);
      ctx.quadraticCurveTo(x - large, pied - haut * 0.5, x + penche, pied - haut);
      ctx.quadraticCurveTo(x + large, pied - haut * 0.5, x + large, pied - large * 0.4);
      ctx.quadraticCurveTo(x, pied + large * 0.7, x - large, pied - large * 0.4);
      ctx.fill();
    }
    for (let i = 0; i < 2; i++) {
      const u = (temps * 0.9 + t.phase + i * 0.5) % 1;
      ctx.fillStyle = `rgba(255,206,130,${(1 - u) * v})`;
      ctx.fillRect(x + Math.sin(u * 7 + i * 3) * 5, ty - cote * 1.2 - u * 22, 1.8, 1.8);
    }
  } else {
    ctx.drawImage(t2.charbon, x - cote / 2, ty - cote / 2, cote, cote);
  }
}
