/**
 * LES COURBES DU MOUVEMENT.
 *
 * Presque tout apparaissait d'un coup ou battait sur un `Math.sin`. Un objet
 * qui arrive accélère, dépasse un peu sa place et se pose : ces trois courbes
 * servent partout, pour que tout bouge comme venant de la même main. Le CSS a
 * les siennes, réglées pareil (`--ressort` et `--sortie` dans `styles.css`).
 */

import { clamp } from '../coeur/geometrie.js';

/** Part vite, se pose doucement. */
export const poser = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;

/** Doux aux deux bouts. */
export const glisserEntre = (k: number): number => {
  const u = clamp(k, 0, 1);
  return u * u * (3 - 2 * u);
};

/** Dépasse sa place d'un dixième, puis y revient. */
export const rebondir = (k: number): number => {
  const u = clamp(k, 0, 1) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};

/** 0 → 1 → 0, sur la durée de `k`. */
export const passage = (k: number, entree = 0.15, sortie = 0.25): number =>
  clamp(k / entree, 0, 1) * clamp((1 - k) / sortie, 0, 1);
