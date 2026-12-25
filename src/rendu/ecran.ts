/**
 * L'ÉCRAN : le canvas, son calque d'obscurité, la caméra et le budget de pixels.
 *
 * Tout le rendu reçoit cet objet en premier argument, exactement comme les
 * règles reçoivent la partie. Rien ici ne décide quoi que ce soit du jeu — et
 * réciproquement, `coeur/` ne connaît pas ce fichier.
 */

import { clamp } from '../coeur/geometrie.js';
import type { Partie, Point } from '../coeur/types.js';

/** Le calque d'obscurité n'est que du dégradé : demi-résolution, invisible à
 *  l'œil et quatre fois moins cher à rastériser. */
export const QLUM = 0.5;

/**
 * LES CALQUES DANS LA PAGE, en option seulement (`?calques=1`).
 *
 * Poser la nuit, les lumières et le dessus comme trois toiles superposées
 * divisait par deux le calcul sur notre machine de mesure — qui n'a pas de
 * carte graphique. Sur un téléphone, c'est l'inverse qui compte : trois toiles
 * plein écran de plus à composer à chaque image, dont une en `plus-lighter`
 * qui oblige le navigateur à relire tout ce qu'il y a dessous. C'est du
 * remplissage de pixels, précisément ce qui manque à une carte graphique de
 * téléphone, et le jeu s'est remis à ramer juste après. Par défaut, tout se
 * compose donc à nouveau dans UNE seule toile.
 */
export const CALQUES = (() => {
  try {
    return new URLSearchParams(location.search).get('calques') === '1';
  } catch {
    return false;
  }
})();

/** Le dernier palier passe sous le pixel d'écran : sur une machine qui peine,
 *  mieux vaut une image légèrement floue qu'une image en retard. */
const PALIERS = [2, 1.5, 1, 0.8];

/**
 * Le coût d'une image est proportionnel au NOMBRE DE PIXELS à remplir, pas à la
 * finesse de l'écran. Plafonner la densité ne suffit donc pas : sur une
 * tablette, 1,5 fois 1024x1366 fait encore trois millions de pixels, et on
 * mesurait 108 images sur 300 au-dessus de 20 ms alors que le même jeu sur
 * téléphone en ratait une. On se donne un budget en pixels et on en déduit la
 * densité : un téléphone garde toute sa finesse, un grand écran rend un peu
 * moins fin plutôt que de saccader.
 */
const BUDGET_PIXELS = 2.1e6;

/** `?finesse=2` : la densité imposée, sans adaptation. Pour mesurer sur un
 *  appareil si le coût d'une image dépend vraiment du nombre de pixels. */
const FINESSE = (() => {
  try {
    const v = Number.parseFloat(new URLSearchParams(location.search).get('finesse') ?? '');
    return v > 0 ? Math.min(3, Math.max(0.5, v)) : 0;
  } catch {
    return 0;
  }
})();

export interface Ecran {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Le calque d'obscurité, à demi-résolution. */
  lum: HTMLCanvasElement;
  lctx: CanvasRenderingContext2D;
  /**
   * LE CALQUE DES TROUS, même taille que `lum`.
   *
   * Les perçages ne mordent plus l'obscurité un par un : ils s'accumulent ici,
   * puis on ôte l'ensemble d'un seul coup, flouté. C'est ce qui rend la
   * pénombre abordable — un filtre par image au lieu d'un par source — et le
   * résultat est identique à l'ancien, parce qu'empiler des alphas en
   * `source-over` donne exactement le complément de les retrancher l'un après
   * l'autre en `destination-out`.
   */
  trou: HTMLCanvasElement;
  tctx: CanvasRenderingContext2D;
  /**
   * LES CALQUES POSÉS PAR-DESSUS LE JEU, dans la page et non plus dans l'image.
   *
   * L'obscurité était recopiée sur l'image à chaque image, étirée du double :
   * mesuré, cette seule copie prenait un cinquième du temps de calcul. Elle est
   * maintenant une toile posée sur le jeu (voir `obscurite.ts`), et c'est le
   * navigateur qui l'étire en composant la page — sur la carte graphique, pour
   * rien. Du coup, ce qui se dessinait APRÈS l'obscurité ne peut plus aller
   * dans l'image du dessous : il lui faut ses propres toiles, au-dessus.
   *
   *   — `lueur` : les lumières additives (halos chauds, balayages rouges, la
   *     lumière qui quitte le corps). Elle est fondue en `plus-lighter`,
   *     c'est-à-dire exactement le `lighter` du canevas, mais entre deux
   *     éléments de la page. Pleine résolution : les motes de la vidange ont
   *     un cœur blanc d'un pixel, qu'une demi-résolution éteignait ;
   *   — `dessus` : tout ce qui reste visible par-dessus la nuit (le fil, les
   *     lueurs aperçues, les textes, les jauges, la manche). Pleine résolution.
   */
  lueur: HTMLCanvasElement;
  luctx: CanvasRenderingContext2D;
  dessus: HTMLCanvasElement;
  dctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  DPR: number;
  cam: Point;
  /** L'avance que le cadre a prise sur Falot (voir `cadrer`). */
  avance?: Point;
  palier: number;
  /** Les derniers écarts entre images, pour décider de baisser la finesse. */
  fenetre: number[];
  /** Coût réel du corps de la boucle, sur les 240 dernières images. L'écart
   *  entre deux images ne dit rien tant qu'on est calé sur les 60 Hz. */
  coutsImage: number[];
  /** La cadence médiane juste avant la dernière baisse de finesse, le temps
   *  de vérifier qu'elle a servi à quelque chose (voir `surveillerCadence`). */
  essai?: number | null;
  /** Plus d'adaptation : une baisse n'a rien fait gagner. */
  figee?: boolean;
  /** Combien de secondes de cadence on a déjà vues. */
  secondes?: number;
  /** Combien de secondes lentes d'affilée. */
  lentes?: number;
}

export function creerEcran(canvas: HTMLCanvasElement): Ecran {
  const ctx = canvas.getContext('2d');
  const lum = document.createElement('canvas');
  const lctx = lum.getContext('2d');
  const trou = document.createElement('canvas');
  const tctx = trou.getContext('2d');
  const lueur = document.createElement('canvas');
  const luctx = lueur.getContext('2d');
  const dessus = document.createElement('canvas');
  const dctx = dessus.getContext('2d');
  if (!ctx || !lctx || !tctx || !luctx || !dctx)
    throw new Error('Pas de contexte 2D : ce navigateur ne peut pas jouer.');
  lueur.className = 'calque additif';
  dessus.className = 'calque';
  lueur.hidden = true;
  dessus.hidden = true;
  // dans cet ordre : le jeu, la nuit (posée juste après lui par
  // `obscurite.ts`), les lumières, puis ce qui passe au-dessus de tout
  if (CALQUES) canvas.after(lueur, dessus);
  const ecran: Ecran = {
    canvas,
    ctx,
    lum,
    lctx,
    trou,
    tctx,
    lueur,
    luctx,
    dessus,
    dctx,
    W: 0,
    H: 0,
    DPR: 1,
    cam: { x: 0, y: 0 },
    palier: 0,
    fenetre: [],
    coutsImage: [],
  };
  redimensionner(ecran);
  return ecran;
}

/**
 * LA TAILLE VISIBLE, MESURÉE SUR LE CANEVAS LUI-MÊME.
 *
 * On lisait `window.innerHeight`, qui est la hauteur de la MISE EN PAGE. Sur
 * iPad elle compte la bande qui passe sous la barre du navigateur : la mémoire
 * du canevas était donc plus haute que le morceau qu'on voit, et le bas de la
 * carte se retrouvait coupé hors de l'écran. Le canevas, lui, est étiré par le
 * CSS sur la hauteur réellement affichée — c'est lui qui a raison, et le
 * mesurer garantit que la mémoire et l'affichage disent la même chose.
 *
 * `clientWidth` vaut 0 tant que l'élément n'est pas dans la page : on retombe
 * alors sur la fenêtre, faute de mieux.
 */
function vue(canvas: HTMLCanvasElement): { W: number; H: number } {
  return {
    W: canvas.clientWidth || window.innerWidth,
    H: canvas.clientHeight || window.innerHeight,
  };
}

export function redimensionner(ecran: Ecran): void {
  const v = vue(ecran.canvas);
  ecran.W = v.W;
  ecran.H = v.H;
  const tenable = Math.sqrt(BUDGET_PIXELS / Math.max(1, ecran.W * ecran.H));
  ecran.DPR =
    FINESSE ||
    clamp(Math.min(window.devicePixelRatio || 1, PALIERS[ecran.palier], tenable), 0.75, 3);
  ecran.canvas.width = Math.round(ecran.W * ecran.DPR);
  ecran.canvas.height = Math.round(ecran.H * ecran.DPR);
  ecran.lum.width = Math.ceil(ecran.canvas.width * QLUM);
  ecran.lum.height = Math.ceil(ecran.canvas.height * QLUM);
  ecran.trou.width = ecran.lum.width;
  ecran.trou.height = ecran.lum.height;
  // sans calques, ces deux toiles ne servent pas : pas de mémoire pour rien
  ecran.lueur.width = CALQUES ? ecran.canvas.width : 1;
  ecran.lueur.height = CALQUES ? ecran.canvas.height : 1;
  ecran.dessus.width = CALQUES ? ecran.canvas.width : 1;
  ecran.dessus.height = CALQUES ? ecran.canvas.height : 1;
  ecran.ctx.setTransform(ecran.DPR, 0, 0, ecran.DPR, 0, 0);
}

/**
 * LE GARDE-FOU DE L'AFFICHAGE, appelé à chaque image.
 *
 * Sur téléphone, revenir d'une autre application cassait l'écran une fois sur
 * trois. Trois causes, une seule réponse :
 *
 *   — le navigateur libère la mémoire d'un canevas laissé en arrière-plan.
 *     Quand il revient, le contexte est REMIS À ZÉRO, transformation comprise :
 *     tout se dessinait alors à l'échelle 1 au lieu de la densité de l'écran ;
 *   — la barre d'adresse se replie ou se déplie pendant qu'on est ailleurs, et
 *     l'événement `resize` qui va avec n'arrive pas toujours ;
 *   — une rotation faite dans une autre application n'est jamais annoncée.
 *
 * On ne se fie donc à aucun événement : on compare, à chaque image, ce que le
 * canevas EST à ce qu'il devrait être, et on repose la transformation. Deux
 * lectures et une affectation — c'est moins cher que d'y penser.
 */
export function veillerSurLEcran(ecran: Ecran): boolean {
  const { W, H } = vue(ecran.canvas);
  const derive =
    W !== ecran.W ||
    H !== ecran.H ||
    ecran.canvas.width !== Math.round(ecran.W * ecran.DPR) ||
    ecran.lum.width !== Math.ceil(ecran.canvas.width * QLUM);
  if (derive) {
    redimensionner(ecran);
    return true;
  }
  // la transformation ne survit pas à une remise à zéro du contexte
  ecran.ctx.setTransform(ecran.DPR, 0, 0, ecran.DPR, 0, 0);
  return false;
}

/**
 * La cadence se surveille TOUT LE TEMPS. Elle ne l'était qu'avec le doigt sur
 * le joystick : au clavier, ou pendant qu'on vise, une machine qui peine ne se
 * rattrapait jamais.
 *
 * CHAQUE BAISSE EST VÉRIFIÉE. Mesuré sur un Galaxy S21 (`?diag`) : le jeu était
 * descendu jusqu'au dernier palier, 288 × 574 pixels pour un écran qui en a
 * 1080 de large, et prenait TOUJOURS 19 ms par image — pour 4 ms de calcul. Ce
 * qui coûtait là-bas ne dépendait pas du nombre de pixels : chaque baisse ne
 * faisait que rendre le jeu flou, et on ne remontait jamais. Maintenant, après
 * une baisse, on regarde la seconde suivante ; si elle n'est pas nettement plus
 * rapide, on remonte d'un cran et on n'y touche plus.
 *
 * Et on ne juge pas la première seconde : c'est celle où tout se prépare (la
 * pierre, les blocs du sol, les images qui arrivent), elle est lente partout
 * et ne dit rien de la suite.
 *
 * DEUX SECONDES LENTES D'AFFILÉE, pas une. Même vérifiée, la baisse se faisait
 * encore piéger : une seule seconde lente (l'entrée dans une zone, le sol qui
 * se peint), puis la suivante redevenue normale — qui passait pour un gain.
 * Le même S21 restait ainsi à 1,5 alors qu'imposé à 2 (`?finesse=2`), il
 * tenait 57 images par seconde, pleinement net. Un à-coup passe ; une lenteur
 * qui dure, non.
 */
export function surveillerCadence(ecran: Ecran, dt: number): void {
  if (FINESSE || ecran.figee) return;
  ecran.fenetre.push(dt);
  if (ecran.fenetre.length < 60) return; // une seconde, pas une et demie
  const median = [...ecran.fenetre].sort((a, b) => a - b)[30];
  ecran.fenetre = [];
  ecran.secondes = (ecran.secondes ?? 0) + 1;
  if (ecran.secondes < 2) return;
  if (ecran.essai) {
    const avant = ecran.essai;
    ecran.essai = null;
    if (median > avant * 0.85) {
      ecran.palier--;
      ecran.figee = true;
      redimensionner(ecran);
    }
    return;
  }
  ecran.lentes = median > 0.021 ? (ecran.lentes ?? 0) + 1 : 0;
  if (ecran.lentes >= 2 && ecran.palier < PALIERS.length - 1) {
    ecran.lentes = 0;
    ecran.essai = median;
    ecran.palier++;
    redimensionner(ecran);
  }
}

/** La caméra suit Falot et s'arrête aux bords de la zone. */
export function cadrer(
  ecran: Ecran,
  partie: Partie,
  immediat: boolean,
  /** Le temps écoulé depuis l'image précédente. La caméra rattrapait 14 % de
   *  son retard PAR IMAGE : à 120 images par seconde elle suivait deux fois
   *  plus vite qu'à 60, et à cadence irrégulière elle avançait par à-coups. */
  dt = 1 / 60,
): void {
  const { joueur, zone } = partie;
  // ELLE REGARDE OÙ IL VA. En courant, le cadre prend un peu d'avance sur lui :
  // on voit venir. L'avance s'installe lentement et se retire de même — un
  // cadre qui répond au doigt donne le mal de mer.
  ecran.avance ??= { x: 0, y: 0 };
  const lent = immediat ? 1 : 1 - (1 - 0.035) ** (dt * 60);
  const vise = immediat ? 0 : 0.2;
  ecran.avance.x += (clamp(joueur.vx * vise, -56, 56) - ecran.avance.x) * lent;
  ecran.avance.y += (clamp(joueur.vy * vise, -56, 56) - ecran.avance.y) * lent;
  const cx = clamp(
    joueur.x + ecran.avance.x - ecran.W / 2,
    0,
    Math.max(0, zone.largeur - ecran.W),
  );
  const cy = clamp(
    joueur.y + ecran.avance.y - ecran.H / 2,
    0,
    Math.max(0, zone.hauteur - ecran.H),
  );
  if (immediat) {
    ecran.cam.x = cx;
    ecran.cam.y = cy;
    return;
  }
  const k = 1 - (1 - 0.14) ** (dt * 60);
  ecran.cam.x += (cx - ecran.cam.x) * k;
  ecran.cam.y += (cy - ecran.cam.y) * k;
}
