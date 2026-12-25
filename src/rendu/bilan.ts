/**
 * LE BILAN D'UN ÉTAGE, dessiné : le plan entier vu de haut, et trois chiffres.
 *
 * C'est le seul moment où l'on voit la zone en entier — tout le reste du jeu
 * se joue dans un halo d'une case et demie. On y découvre les salles qu'on n'a
 * jamais allumées, et c'est exactement ce qui donne envie d'y retourner.
 *
 * La caméra recule : le plan grandit depuis la position de Falot jusqu'à tenir
 * dans l'écran. Ce n'est pas un écran qui s'ouvre, c'est un dézoom.
 */

import { CASE } from '../coeur/dimensions.js';
import { EMOTIONS, RALLUME } from '../coeur/formes.js';
import { clamp, TAU } from '../coeur/geometrie.js';
import { POSE, sansFaute } from '../coeur/regles/bilan.js';
import type { Partie } from '../coeur/types.js';
import { etoilesDe } from '../interface/score.js';
import type { Ecran } from './ecran.js';
import { poserHalo } from './lueurs.js';
import { poser, rebondir } from './mouvement.js';
import { RECIT, TITRAGE, texteCerne } from './texte.js';

/** L'épaisseur d'une barre de bilan : on la regarde plusieurs secondes,
 *  immobile, pendant que tout l'écran attend qu'on lève le doigt. */
const EPAISSEUR = 11;

/**
 * Une ligne de bilan : un mot, un chiffre, et une barre qui se remplit.
 *
 * `avance` MESURE LE REMPLISSAGE, SÉPARÉMENT DE `vu` QUI MESURE L'APPARITION :
 * `vu` fait entrer la ligne, `avance` fait ensuite courir la barre et compter
 * le chiffre, sur son propre tempo, plus lent. C'est ce qui fait qu'on voit un
 * bilan s'écrire, et pas un bilan déjà écrit.
 */
function ligne(
  ecran: Ecran,
  y: number,
  mot: string,
  valeur: string,
  part: number,
  couleur: string,
  vu: number,
  avance: number,
  mx: number,
): void {
  if (vu <= 0.01) return;
  const { ctx, W } = ecran;
  const large = Math.min(W * 0.78, 340);
  const x0 = mx - large / 2;
  ctx.save();
  ctx.globalAlpha = vu;
  ctx.translate(0, (1 - vu) * 18);
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${TITRAGE}`;
  ctx.fillStyle = '#c9cee0';
  ctx.fillText(mot, x0, y);
  ctx.textAlign = 'right';
  ctx.font = `900 19px ${TITRAGE}`;
  ctx.fillStyle = couleur;
  ctx.fillText(valeur, x0 + large, y);
  const by = y + 10;
  ctx.fillStyle = '#1b1d2b';
  ctx.beginPath();
  ctx.roundRect(x0, by, large, EPAISSEUR, EPAISSEUR / 2);
  ctx.fill();
  const l = large * clamp(part, 0, 1) * clamp(avance, 0, 1);
  if (l > 1) {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    ctx.roundRect(x0, by, Math.max(l, EPAISSEUR), EPAISSEUR, EPAISSEUR / 2);
    ctx.fill();
    // le front de la barre luit tant qu'il court
    if (avance < 1) poserHalo(ctx, x0 + l, by + EPAISSEUR / 2, 22, couleur, 1 - avance);
  }
  ctx.restore();
}

/** Une étoile à cinq branches, aux pointes douces. */
function etoile(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/**
 * UN CHIFFRE QUI MONTE. Le pourcentage, le compte de lumières, le nombre de
 * morts — les trois s'écrivaient déjà à leur valeur finale dès que `vu`
 * dépassait son seuil. Ils comptent maintenant depuis zéro, au même rythme
 * que la barre qu'ils surmontent (`avance`) : c'est ce qui fait qu'on VOIT le
 * bilan se calculer, plutôt que de le lire tout fait.
 */
const monte = (cible: number, avance: number): number =>
  Math.round(cible * clamp(avance, 0, 1));

export function dessinerBilan(ecran: Ecran, partie: Partie, temps: number): void {
  const bilan = partie.bilan;
  if (!bilan) return;
  const { ctx, W, H } = ecran;
  const zone = partie.zone;

  ctx.fillStyle = '#08080e';
  ctx.fillRect(0, 0, W, H);

  // LE DÉZOOM. On part de l'échelle du jeu, centrée sur Falot, et on recule
  // jusqu'à ce que tout l'étage tienne dans la moitié haute de l'écran.
  const k = clamp(bilan.t / 1.1, 0, 1);
  const doux = 1 - (1 - k) * (1 - k) * (1 - k);
  // Couché, le plan passe à gauche et les comptes à droite : empilés, il ne
  // restait au plan que la hauteur d'un timbre-poste.
  const couche = W > H * 1.25;
  const pw = couche ? W * 0.5 : W;
  const ph = couche ? H : Math.min(H * 0.52, H - 345);
  const mx = couche ? W * 0.74 : W / 2;
  const haut = couche ? Math.max(28, H / 2 - 160) : ph;
  const vise = Math.min((pw * 0.86) / zone.largeur, (ph * 0.82) / zone.hauteur);
  const ech = 1 + (vise - 1) * doux;
  const cx = partie.joueur.x + (zone.largeur / 2 - partie.joueur.x) * doux;
  const cy = partie.joueur.y + (zone.hauteur / 2 - partie.joueur.y) * doux;

  ctx.save();
  ctx.translate(W / 2 + (pw / 2 - W / 2) * doux, ph / 2);
  ctx.scale(ech, ech);
  ctx.translate(-cx, -cy);

  // LE PLAN, comme une maquette : son contour de pierre, son épaisseur, et le
  // plancher creusé dedans. Tout est tracé en trois chemins, donc sans joint
  // entre deux cases — on voyait un quadrillage gris à la place des salles.
  const sol = new Path2D();
  const clair = new Path2D();
  const depart = zone.depart;
  // la lumière se répand depuis l'entrée, comme on a traversé l'étage
  const front = poser((bilan.t - 0.7) / 1.7) * Math.hypot(zone.largeur, zone.hauteur);
  for (let y = 0; y < zone.lignes; y++)
    for (let x = 0; x < zone.cols; x++) {
      if (zone.mur[y][x]) continue;
      sol.rect(x * CASE - 0.5, y * CASE - 0.5, CASE + 1, CASE + 1);
      if (!zone.vues[y][x]) continue;
      if (Math.hypot((x + 0.5) * CASE - depart.x, (y + 0.5) * CASE - depart.y) > front)
        continue;
      clair.rect(x * CASE - 0.5, y * CASE - 0.5, CASE + 1, CASE + 1);
    }
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(0, CASE * 0.42);
  ctx.strokeStyle = '#090a11';
  ctx.lineWidth = CASE * 0.75;
  ctx.stroke(sol);
  ctx.restore();
  ctx.strokeStyle = '#353a54';
  ctx.stroke(sol);
  ctx.strokeStyle = '#1f2233';
  ctx.lineWidth = CASE * 0.58;
  ctx.stroke(sol);
  ctx.fillStyle = '#10111b';
  ctx.fill(sol);
  ctx.save();
  ctx.clip(sol);
  ctx.strokeStyle = 'rgba(255,190,100,0.16)';
  ctx.lineWidth = CASE * 1.1;
  ctx.stroke(clair); // la lueur qui déborde un peu de ce qu'on a éclairé
  ctx.fillStyle = '#b9803f';
  ctx.fill(clair);
  // le dallage, et l'ombre du mur du haut : c'est elle qui creuse la salle
  ctx.strokeStyle = 'rgba(20,12,16,0.16)';
  ctx.lineWidth = 5;
  ctx.stroke(sol);
  ctx.fillStyle = 'rgba(12,9,20,0.45)';
  for (let y = 0; y < zone.lignes; y++)
    for (let x = 0; x < zone.cols; x++)
      if (!zone.mur[y][x] && (y === 0 || zone.mur[y - 1][x]))
        ctx.fillRect(x * CASE - 1, y * CASE, CASE + 2, CASE * 0.36);
  for (const q of [...zone.torches.filter((f) => f.reste > 0), ...zone.braises])
    if (Math.hypot(q.x - depart.x, q.y - depart.y) < front)
      poserHalo(ctx, q.x, q.y, q.r * 1.15, '#ffe9a8', 0.95);
  ctx.restore();

  // le Seuil, et les lumières qui y sont entrées
  const s = zone.sortie;
  poserHalo(ctx, s.x, s.y, CASE * (2.5 + Math.sin(temps * 3) * 0.2), '#ffe9a8', 0.85);
  ctx.fillStyle = '#fff8e2';
  ctx.beginPath();
  ctx.arc(s.x, s.y, CASE * 0.42, 0, TAU);
  ctx.fill();
  // et celles restées en bas : on voit où elles attendent
  for (const q of zone.persos) {
    if (q.livre || q.emotion === EMOTIONS.COLERE) continue;
    const teinte = q.calme ? RALLUME : '#8fd0ff';
    poserHalo(ctx, q.x, q.y, CASE * (0.9 + Math.sin(temps * 2.4 + q.x) * 0.2), teinte, 0.7);
    ctx.fillStyle = teinte;
    ctx.beginPath();
    ctx.roundRect(
      q.x - CASE * 0.26,
      q.y - CASE * 0.26,
      CASE * 0.52,
      CASE * 0.52,
      CASE * 0.17,
    );
    ctx.fill();
  }
  ctx.restore();

  // --- les trois chiffres ---
  const vu = clamp((bilan.t - 0.45) / 0.5, 0, 1);
  if (vu <= 0.01) return;
  const parfait = sansFaute(bilan);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.globalAlpha = vu;
  ctx.font = `800 15px ${TITRAGE}`;
  ctx.fillStyle = '#ffc873';
  ctx.fillText(`Étage ${bilan.etage}`, mx, haut + 6);
  ctx.font = `650 31px ${RECIT}`;
  ctx.fillStyle = '#fff1d2';
  ctx.fillText(zone.nom || 'Le Puits sans fin', mx, haut + 40);
  ctx.restore();

  // LES ÉTOILES tombent l'une après l'autre, une fois les barres remplies.
  const gagnees = etoilesDe(bilan);
  for (let i = 0; i < 3; i++) {
    const ex = mx + (i - 1) * 46;
    const ey = haut + 74 - (i === 1 ? 5 : 0);
    ctx.fillStyle = `rgba(120,134,180,${0.22 * vu})`;
    etoile(ctx, ex, ey, 17);
    ctx.fill();
    const k = (bilan.t - 2.35 - i * 0.24) / 0.42;
    if (i >= gagnees || k <= 0) continue;
    const e = rebondir(k);
    poserHalo(ctx, ex, ey, 44 * e, '#ffc873', 0.7);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate((1 - Math.min(1, k)) * -1.4);
    const teinte = ctx.createLinearGradient(0, -18, 0, 18);
    teinte.addColorStop(0, parfait ? '#e2ffef' : '#fff0c4');
    teinte.addColorStop(1, parfait ? '#6fcf9e' : '#f2a13d');
    ctx.fillStyle = teinte;
    etoile(ctx, 0, 0, 19 * Math.max(0, e));
    ctx.fill();
    ctx.restore();
  }

  // LE REMPLISSAGE, DÉCALÉ APRÈS L'APPARITION, ET DÉCALÉ ENTRE LES TROIS
  // LIGNES. `vu` fait apparaître le texte en une demi-seconde ; une fois là,
  // chaque barre part 0,18 s après la précédente et met 1,1 s à courir
  // jusqu'à sa valeur — c'est ce petit décalage en cascade qui donne
  // l'impression d'un calcul qui se fait ligne par ligne, pas d'un tableau
  // qui s'affiche d'un bloc. Ease-out (le même cube qu'utilise déjà le
  // dézoom) : ça part vite, ça se pose en douceur.
  const DEBUT = 0.95; // vu a fini de monter vers 0,45 + 0,5
  const DUREE = 1.1;
  const DECALAGE = 0.18;
  const dou = (x: number) => 1 - (1 - x) ** 3;
  const avanceA = dou(clamp((bilan.t - DEBUT) / DUREE, 0, 1));
  const avanceB = dou(clamp((bilan.t - DEBUT - DECALAGE) / DUREE, 0, 1));
  const avanceC = dou(clamp((bilan.t - DEBUT - DECALAGE * 2) / DUREE, 0, 1));

  const passer = (i: number) => poser((bilan.t - 0.6 - i * 0.13) / 0.5);
  const y0 = haut + 130;
  ligne(
    ecran,
    y0,
    'Lumière',
    `${monte(Math.round(bilan.lumiere * 100), avanceA)} %`,
    bilan.lumiere,
    '#ffe9a8',
    passer(0),
    avanceA,
    mx,
  );
  ligne(
    ecran,
    y0 + 52,
    'Lumières remontées',
    `${monte(bilan.lumieres, avanceB)} / ${bilan.lumieresTotal}`,
    bilan.lumieresTotal ? bilan.lumieres / bilan.lumieresTotal : 1,
    RALLUME,
    passer(1),
    avanceB,
    mx,
  );
  ligne(
    ecran,
    y0 + 104,
    'Pris',
    bilan.morts === 0 ? 'jamais' : `${monte(bilan.morts, avanceC)} fois`,
    bilan.morts === 0 ? 1 : 1 / (1 + bilan.morts),
    bilan.morts === 0 ? '#a8f0c8' : '#ff7a6b',
    passer(2),
    avanceC,
    mx,
  );

  if (parfait) {
    ctx.font = `italic 500 17px ${RECIT}`;
    texteCerne(
      ecran,
      'Rien n’est resté dans le noir.',
      mx,
      y0 + 160,
      `rgba(168,240,200,${(0.8 + Math.sin(temps * 3) * 0.2) * vu})`,
      3.5,
    );
  }

  // et comment on s'en va
  if (bilan.t > POSE) {
    ctx.textAlign = 'center';
    ctx.font = `800 15px ${TITRAGE}`;
    ctx.fillStyle = `rgba(255,233,168,${(0.55 + 0.35 * Math.sin(temps * 3.4)) * vu})`;
    ctx.fillText('Touche pour monter', mx, H - 34);
  }
}
