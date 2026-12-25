/**
 * LA FIN, dessinée.
 *
 * Cinq temps, toujours les mêmes formes que le reste du jeu : des carrés
 * arrondis, des cônes, des ronds de lumière, du noir.
 *
 *   1. L'ESCORTE — Falot, en bleu, mène son convoi de lumières vers le haut.
 *      C'est la dernière fois qu'on le voit faire ce qu'il a fait douze fois.
 *   2. LE FIL — elles le quittent et prennent un fil, exactement celui qu'il
 *      laisse derrière lui en jouant, qui se sépare en quatre.
 *   3. LES QUATRE — l'écran se coupe en quatre et chaque lumière allume sa
 *      scène : une veilleuse, une bougie, un lampadaire, un phare.
 *   4. LA SIENNE — sa fenêtre. Elle l'attend, et plus il s'approche, moins il
 *      l'éclaire : une lumière est toujours à l'autre bout du faisceau.
 *   5. LA CHUTE — il recule, il redescend, et sa fenêtre reste allumée.
 *
 * `regles/fin.ts` compte le temps ; ce fichier ne fait que regarder.
 */

import { CASE, D } from '../coeur/dimensions.js';
import { clamp, TAU } from '../coeur/geometrie.js';
import { tempsFin } from '../coeur/regles/fin.js';
import { decouper } from '../coeur/texte.js';
import { FIN } from '../coeur/textes.js';
import type { Partie } from '../coeur/types.js';
import type { Ecran } from './ecran.js';
import { dalleDePierre, paroisDePierre } from './puits.js';
import {
  balayage,
  FOYER,
  HAUT,
  LARGE,
  masque,
  peindreJour,
  pluie,
  poserNuit,
  preparerLesQuatre,
  VOLUME,
} from './quatre.js';
import { RECIT, texteCerne } from './texte.js';
import { bouche, dessinerVille, FOYERS, MONDE, SOL } from './ville.js';
import { dessinerOmbre, dessinerTete } from './visages.js';

/** Le bleu de Falot. Il ne change plus : il a tout donné, il reste Peureux.
 *  C'est aussi ce qui sépare ce qu'il EST de ce qu'il DONNE — l'or, jamais
 *  pour lui. */
const BLEU = '#8fd0ff';
/** Le vert d'une lumière qu'on a rallumée, celui du jeu. */
const VERT = '168,240,200';
/** L'or de là-haut : ce que les lumières deviennent une fois posées. */
const OR = '255,214,140';

/** Le corps de Falot pendant la scène : il n'a plus de zone où être. */
const corps = {
  x: 0,
  y: 0,
  sx: 1,
  sy: 1,
  vsx: 0,
  vsy: 0,
  vx: 0,
  vy: 0,
  regard: -Math.PI / 2,
  tremble: 0,
  aveugle: 0,
  cligne: 0,
};

/** Une phrase posée en haut, qui apparaît et s'efface avec son temps. */
function phrase(ecran: Ecran, txt: string, y: number, k: number): void {
  const { ctx, W } = ecran;
  const vu = clamp(k / 0.16, 0, 1) * clamp((1 - k) / 0.16, 0, 1);
  if (vu <= 0.01) return;
  ctx.textAlign = 'center';
  ctx.font = `italic 500 20px ${RECIT}`;
  // Deux lignes de même longueur, jamais un mot seul en bas : on resserre tant
  // que ça ne coûte pas une ligne de plus.
  let large = Math.max(20, Math.min(44, Math.floor(W / 14.5)));
  let lignes = decouper(txt, large);
  while (large > 12) {
    const plus = decouper(txt, --large);
    if (plus.length > lignes.length) break;
    lignes = plus;
  }
  for (let i = 0; i < lignes.length; i++)
    texteCerne(ecran, lignes[i], W / 2, y + i * 27, `rgba(244,240,248,${0.96 * vu})`, 4);
}

/** Un halo rond. Toute la lumière de cette fin passe par là. */
function halo(
  ecran: Ecran,
  x: number,
  y: number,
  r: number,
  teint: string,
  a: number,
): void {
  if (a <= 0.005 || r <= 0) return;
  const { ctx } = ecran;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${teint},${a})`);
  g.addColorStop(0.55, `rgba(${teint},${a * 0.32})`);
  g.addColorStop(1, `rgba(${teint},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** Une petite lumière : le cœur presque blanc, et son halo autour. */
function lumiere(ecran: Ecran, x: number, y: number, r: number, a = 1): void {
  const { ctx } = ecran;
  halo(ecran, x, y, r * 7, VERT, 0.5 * a);
  ctx.fillStyle = `rgba(226,255,238,${0.94 * a})`;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/**
 * UN CÔNE DE LUMIÈRE, celui du jeu : il part d'un point, il a une longueur et
 * une ouverture. C'est la forme la plus chargée de la fin — c'est elle qui dit
 * que la lumière est toujours à l'autre bout d'elle-même.
 */
function cone(
  ecran: Ecran,
  x: number,
  y: number,
  angle: number,
  portee: number,
  ouverture: number,
  teint: string,
  a: number,
): void {
  if (a <= 0.005 || portee <= 1) return;
  const { ctx } = ecran;
  const g = ctx.createRadialGradient(x, y, 0, x, y, portee);
  g.addColorStop(0, `rgba(${teint},${a * 0.55})`);
  g.addColorStop(1, `rgba(${teint},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, portee, angle - ouverture / 2, angle + ouverture / 2);
  ctx.closePath();
  ctx.fill();
}

/** Où brûle la lumière de chaque case, en fraction de la case : le fil de la
 *  lumière s'y rend. On le DÉDUIT du point où la scène peint sa lampe, et du
 *  cadrage qu'on lui donne : écrit deux fois, ça dérivait. */
function feu(i: number, cx: number, cy: number, cw: number, ch: number): [number, number] {
  const { ox, oy, e } = cadrage(cx, cy, cw, ch);
  return [ox + FOYER[i][0] * e, oy + FOYER[i][1] * e];
}

/** La scène remplit toute sa case, sans se déformer : ce qui dépasse se coupe. */
function cadrage(cx: number, cy: number, cw: number, ch: number) {
  const e = Math.max(cw / LARGE, ch / HAUT);
  return { e, ox: cx + (cw - LARGE * e) / 2, oy: cy + (ch - HAUT * e) / 2 };
}

/** Au-delà de deux pixels par point, l'œil ne suit plus et le téléphone paie. */
const FINESSE = 2;

/**
 * Les toiles où l'on découpe chaque scène allumée dans la forme de sa lumière.
 *
 * Une par scène, REFAITES À TOUR DE RÔLE : les quatre d'un coup coûtaient plus
 * qu'une image entière du jeu. Des gens qui respirent se contentent de quinze
 * images par seconde. Celle qui s'allume passe à chaque image, et la pluie, les
 * halos et le fil restent toujours peints par-dessus.
 */
const decoupes: (CanvasRenderingContext2D | null)[] = [null, null, null, null];
let tour = 0;

/**
 * UNE SCÈNE, ÉTEINTE PUIS RÉVÉLÉE.
 *
 * On pose d'abord la scène telle qu'elle est dans le noir — on devine un lit,
 * une table, un mât, et rien de plus. Puis on DÉCOUPE la même scène allumée
 * dans la forme de sa lumière et on la pose par-dessus. Ce n'est pas un fondu :
 * à mi-chemin, le coin du lit est encore bleu nuit pendant que la table de
 * chevet est déjà chaude. C'est la lumière qui avance, pas le contraste.
 */
function dessinerScene(
  ecran: Ecran,
  i: number,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  k: number,
  temps: number,
): void {
  const { ctx, DPR } = ecran;
  const { ox, oy, e } = cadrage(cx, cy, cw, ch);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(e, e);
  poserNuit(ctx, i, e * Math.min(FINESSE, DPR));
  ctx.restore();
  if (k > 0.004) {
    const c = decouperLaLumiere(i, cw, ch, Math.min(FINESSE, DPR), k, temps);
    ctx.drawImage(c.canvas, cx, cy, cw, ch);
  }
  if (i === 2) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(e, e);
    pluie(ctx, temps, k);
    ctx.restore();
  }
  // LE VOLUME DE LUMIÈRE, pour les deux scènes qui en ont un : la lumière qu'on
  // voit dans l'air, par-dessus ce qu'elle révèle.
  const v = VOLUME[i];
  if (v && k > 0.01) {
    const [vx, vy, ang, portee, ouv] = v;
    cone(
      ecran,
      ox + vx * e,
      oy + vy * e,
      ang + (i === 3 ? balayage(temps) : 0),
      portee * e * k,
      ouv * 2,
      OR,
      (i === 3 ? 0.75 : 0.5) * k,
    );
  }
}

/** La scène allumée, découpée dans la forme de sa lumière. */
function decouperLaLumiere(
  i: number,
  cw: number,
  ch: number,
  dpr: number,
  k: number,
  temps: number,
): CanvasRenderingContext2D {
  const l = Math.ceil(cw * dpr);
  const h = Math.ceil(ch * dpr);
  let c = decoupes[i];
  const neuve = !c || c.canvas.width !== l || c.canvas.height !== h;
  if (!c) {
    c = document.createElement('canvas').getContext('2d');
    if (!c) throw new Error('Pas de contexte 2D pour les scènes de la fin.');
    decoupes[i] = c;
  }
  if (neuve) {
    c.canvas.width = l;
    c.canvas.height = h;
  } else if (k >= 1 && (i + tour) % 4) return c;
  const { ox, oy, e } = cadrage(0, 0, cw, ch);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, l, h);
  c.setTransform(e * dpr, 0, 0, e * dpr, ox * dpr, oy * dpr);
  peindreJour(c, i, e * dpr, k, temps);
  // la forme de la lumière, et elle seule, garde ce qu'on vient de peindre
  const m = pochoir(l, h);
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.clearRect(0, 0, m.canvas.width, m.canvas.height);
  const q = POCHOIR * dpr;
  m.setTransform(e * q, 0, 0, e * q, ox * q, oy * q);
  masque(i, m, k, temps);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(m.canvas, 0, 0, l, h);
  c.globalCompositeOperation = 'source-over';
  return c;
}

/** Le pochoir de la lumière : rien que du flou, donc au quart de la finesse. */
const POCHOIR = 0.25;
let pochoirCtx: CanvasRenderingContext2D | null = null;
function pochoir(l: number, h: number): CanvasRenderingContext2D {
  if (!pochoirCtx) {
    const c = document.createElement('canvas').getContext('2d');
    if (!c) throw new Error('Pas de contexte 2D pour les scènes de la fin.');
    pochoirCtx = c;
  }
  const pl = Math.ceil(l * POCHOIR);
  const ph = Math.ceil(h * POCHOIR);
  if (pochoirCtx.canvas.width !== pl || pochoirCtx.canvas.height !== ph) {
    pochoirCtx.canvas.width = pl;
    pochoirCtx.canvas.height = ph;
  }
  return pochoirCtx;
}

/** Un point du chemin, et de quoi le parcourir. */
type Etape = { x: number; y: number };

/** Longueur cumulée d'une polyligne : on s'en sert pour avancer dessus à
 *  vitesse constante, sinon un coude court se parcourt aussi vite qu'un long. */
function longueurs(pts: Etape[]): number[] {
  const l = [0];
  for (let i = 1; i < pts.length; i++)
    l.push(l[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return l;
}

/** Trace le chemin jusqu'à la fraction `t`, et rend le point qu'on y atteint. */
function tracerChemin(ecran: Ecran, pts: Etape[], t: number): Etape {
  const { ctx } = ecran;
  const l = longueurs(pts);
  const cible = l[l.length - 1] * t;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  let bout = pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (l[i] <= cible) {
      ctx.lineTo(pts[i].x, pts[i].y);
      bout = pts[i];
      continue;
    }
    const u = (cible - l[i - 1]) / (l[i] - l[i - 1]);
    bout = {
      x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u,
      y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u,
    };
    ctx.lineTo(bout.x, bout.y);
    break;
  }
  ctx.stroke();
  return bout;
}

/**
 * L'ÉCRAN COUPÉ EN QUATRE, et les fils qui y mènent.
 *
 * LES FILS SUIVENT LES CADRES. Ils montaient en courbe à travers les cases,
 * chacun sur sa diagonale, et ça passait par-dessus les scènes sans rien dire.
 * Maintenant ils remontent la gouttière centrale, prennent le bras horizontal
 * de la croix, et ne quittent le cadre qu'au dernier moment, d'un seul trait
 * perpendiculaire, pour tomber sur la lumière qu'ils vont allumer.
 *
 * C'est le fil que Falot laisse derrière lui en jouant : la seule chose du jeu
 * qui dise « quelqu'un est passé par là ».
 */
function dessinerQuatre(ecran: Ecran, k: number, enRoute: boolean, temps: number): void {
  const { ctx, W, H } = ecran;
  const cw = W / 2;
  const ch = H / 2;
  tour++;
  const cases: [number, number][] = [
    [0, 0],
    [cw, 0],
    [0, ch],
    [cw, ch],
  ];
  // le chemin de chacune : la gouttière verticale, le bras de la croix, la
  // descente (ou la montée) dans la case
  const chemins = cases.map(([cx, cy], i): Etape[] => {
    const [bx, by] = feu(i, cx, cy, cw, ch);
    return [
      { x: cw, y: H + 24 },
      { x: cw, y: ch },
      { x: bx, y: ch },
      { x: bx, y: by },
    ];
  });
  // Elles partent l'une après l'autre : quatre fils qui montent ensemble font
  // un bouquet, quatre qui se suivent font un convoi — et c'en est un.
  const avance = (i: number) => (enRoute ? clamp((k - i * 0.1) / 0.62, 0, 1) : 1);
  const allume = (i: number) => (enRoute ? clamp((avance(i) - 0.86) / 0.14, 0, 1) : 1);

  for (let i = 0; i < 4; i++) {
    const [cx, cy] = cases[i];
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cw, ch);
    ctx.clip();
    ctx.fillStyle = '#08080e';
    ctx.fillRect(cx, cy, cw, ch);
    // Chaque scène prend TOUTE sa case : une marge laissait les fonds (la
    // mer, le trottoir) s'arrêter net au milieu du noir, et ça se voyait.
    const kk = allume(i);
    dessinerScene(ecran, i, cx, cy, cw, ch, kk, temps);
    // LA FLORAISON : une lampe qui vient de s'allumer déborde d'elle-même.
    if (kk > 0.01) {
      const [hx, hy] = feu(i, cx, cy, cw, ch);
      halo(ecran, hx, hy, cw * 0.34, OR, 0.5 * kk);
      // l'éclair de l'allumage : bref, plus large, et il retombe
      const eclair = enRoute ? Math.sin(kk * Math.PI) : 0;
      halo(ecran, hx, hy, cw * 0.9, OR, 0.6 * eclair);
    }
    ctx.restore();
  }

  // la croix noire qui sépare les quatre : c'est elle qui fait le quadriptyque
  ctx.fillStyle = '#08080e';
  ctx.fillRect(cw - 3, 0, 6, H);
  ctx.fillRect(0, ch - 3, W, 6);

  // les fils par-dessus, et la lumière qui glisse dessus
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const t = avance(i);
    if (t <= 0.001) continue;
    // une fois posée, la lumière n'a plus de fil : il s'efface derrière elle
    const reste = enRoute ? 1 : 0;
    if (reste > 0) {
      ctx.strokeStyle = `rgba(${VERT},0.3)`;
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,0)';
      ctx.lineWidth = 0;
    }
    const bout = tracerChemin(ecran, chemins[i], t);
    if (t < 1) lumiere(ecran, bout.x, bout.y, 3.6);
  }
}

/**
 * L'ERRANCE — il cherche la sienne, et il n'y en a pas.
 *
 * Il sort sur un monde DÉJÀ ALLUMÉ : des fenêtres, un réverbère, une bougie,
 * un phare au loin. Il va vers l'une, puis une autre, puis une troisième, et
 * chaque fois il tend un fil — et chaque fois il donne un peu de ce qu'il
 * avait gardé, qui entre dans la lampe et n'en ressort pas. Elles ont déjà
 * quelqu'un ; elles n'ont pas besoin de lui.
 *
 * Pendant ce temps les fenêtres s'éteignent une à une. Le monde ne s'éteint
 * pas à cause de lui : il va se coucher, c'est tout, et c'est bien pire.
 *
 * À la fin il vire au ROUGE. Une lumière restée éteinte trop longtemps finit
 * par devenir un Guet — c'est écrit dans la bible, et c'est ce qui le guette
 * là, à deux doigts. Il se secoue la tête, il redevient bleu, ça recommence,
 * il se secoue encore. Il gagne. Et, épuisé d'avoir gagné, il tombe dans le
 * trou par lequel il était monté.
 *
 * C'est la scène qui remplace le cadre où il n'entrait pas : elle n'a aucune
 * règle à faire comprendre, elle se regarde.
 */

/** Le rouge d'un Guet, en composantes : c'est vers LUI qu'il glisse, et c'est
 *  exactement le même que celui du jeu — sinon la menace ne se reconnaît pas. */
const ROUGE = [255, 122, 107] as const;

/** Les trois qu'il tente, et quand. */
const TENTATIVES = [
  { foyer: 0, debut: 0.12, fin: 0.26 },
  { foyer: 1, debut: 0.36, fin: 0.5 },
  { foyer: 2, debut: 0.58, fin: 0.72 },
] as const;

/**
 * Sa place dans le monde, de 0 à 1 : il avance, il s'arrête devant une
 * lumière, il repart. Sans les plateaux, il glisse devant elles sans avoir
 * l'air de rien tenter.
 */
function errer(k: number): number {
  const etapes: [number, number, number, number][] = [
    [0, 0.12, 0, 0.3],
    [0.12, 0.26, 0.3, 0.3],
    [0.26, 0.36, 0.3, 0.56],
    [0.36, 0.5, 0.56, 0.56],
    [0.5, 0.58, 0.56, 0.82],
    [0.58, 0.72, 0.82, 0.82],
    [0.72, 0.84, 0.82, 1],
  ];
  for (const [k0, k1, p0, p1] of etapes) {
    if (k > k1) continue;
    const u = clamp((k - k0) / (k1 - k0), 0, 1);
    return p0 + (p1 - p0) * (u * u * (3 - 2 * u)); // adouci aux deux bouts
  }
  return 1;
}

/**
 * Ce qu'il lui reste, de 1 à 0,2 : il en laisse un tiers à chaque tentative.
 *
 * Il ne descend PAS à zéro ici. Vidé pour de bon, il n'est plus qu'un contour,
 * et un contour n'a pas de couleur à virer au rouge — on ne verrait rien du
 * moment qui compte. Le vrai vide vient après, et il a sa propre courbe.
 */
function reste(k: number): number {
  let perdu = 0;
  for (const t of TENTATIVES) perdu += clamp((k - t.debut) / (t.fin - t.debut), 0, 1);
  return 0.2 + 0.8 * clamp(1 - perdu / 3, 0, 1);
}

/** Le vide, pour de bon : il n'est plus qu'un contour, et il tombe. */
const vide = (k: number) => clamp((k - 0.93) / 0.07, 0, 1);

/**
 * Le rouge qui monte, et les deux fois où il se secoue la tête.
 *
 * Il ne bascule jamais vraiment : il monte à un cheveu, se secoue, redescend,
 * remonte plus haut, se secoue encore, et gagne. C'est ce qu'il reste de lui à
 * la fin — pas de la lumière, une décision.
 */
function bascule(k: number): number {
  if (k < 0.72 || k > 0.93) return 0;
  // il monte lentement, il se secoue, ça retombe d'un coup
  const a = clamp((k - 0.72) / 0.05, 0, 1) - clamp((k - 0.77) / 0.015, 0, 1);
  const b = clamp((k - 0.82) / 0.06, 0, 1) - clamp((k - 0.88) / 0.015, 0, 1);
  return clamp(Math.max(a * 0.72, b), 0, 1);
}

/** L'errance : la ville défile, et lui se vide. */
function dessinerErrance(ecran: Ecran, k: number, temps: number): void {
  const { ctx, W, H } = ecran;
  const cam = errer(k) * (MONDE - 1) * W;
  const nuit = clamp(k / 0.95, 0, 1);
  const force = reste(k);
  const rouge = bascule(k);
  const sol = H * SOL;

  dessinerVille(ecran, cam, nuit, k, temps);

  // LUI. Il reste à sa place dans le cadre, c'est le monde qui défile — sinon
  // on le perd de vue à chaque arrêt, et c'est lui qu'on regarde.
  //
  // IL DESCEND, tout du long : à mesure qu'il se vide il tient moins haut, et
  // à la fin il est au ras du trou. La chute n'arrive donc pas d'un coup, on
  // la voit venir pendant quatorze secondes.
  const creux = vide(k);
  const fx = W * 0.44;
  const troux = W * 0.44;
  const trouy = sol + H * 0.028;
  const fy =
    H * (0.36 + (1 - force) * 0.24) +
    Math.sin(temps * 0.9) * H * 0.02 * force +
    (trouy - H * 0.6) * creux * creux;

  // LE TROU par lequel il est sorti : une bouche ouverte dans le trottoir. Il
  // apparaît bien avant la fin, on doit le voir l'attendre.
  const ouvert = clamp((k - 0.62) / 0.16, 0, 1);
  bouche(ctx, troux, trouy, D.taille * 1.9, ouvert);

  // LES TENTATIVES : un fil qui se tend, et ce qu'il y laisse. Ce sont des
  // grains de SA lumière qui partent vers la lampe et n'en reviennent pas.
  for (const t of TENTATIVES) {
    const u = clamp((k - t.debut) / (t.fin - t.debut), 0, 1);
    if (u <= 0 || u >= 1) continue;
    const f = FOYERS[t.foyer];
    const cx = f.wx * MONDE * W - cam;
    const cy = f.y * H;
    const vu = Math.sin(u * Math.PI); // il se tend, puis il lâche
    ctx.strokeStyle = `rgba(${VERT},${0.34 * vu})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    for (let g = 0; g < 7; g++) {
      const p = (u * 1.6 + g / 7) % 1;
      lumiere(ecran, fx + (cx - fx) * p, fy + (cy - fy) * p, 2.4, (1 - p) * vu);
    }
  }

  // Sa couleur : bleue, sauf quand ça remonte. Il ne bascule jamais vraiment.
  const bleu = [143, 208, 255] as const;
  const melange = bleu.map((v, i) => Math.round(v + (ROUGE[i] - v) * rouge));
  const teint = `rgb(${melange[0]},${melange[1]},${melange[2]})`;
  // Son halo est plus fort que celui d'une fenêtre : au milieu d'une ville
  // allumée, un petit bleu discret se noie dans le doré et on le perd.
  halo(
    ecran,
    fx,
    fy,
    D.taille * (2.6 + force * 3.2),
    melange.join(','),
    0.16 + 0.24 * force,
  );
  corps.x = fx;
  corps.y = fy;
  corps.sx = 1;
  corps.sy = 1;
  corps.regard = 0;
  // IL SE SECOUE LA TÊTE. C'est ça qui le ramène au bleu, et c'est la seule
  // chose qu'il fasse de toute la scène qui ne soit pas subie.
  corps.tremble = rouge > 0.35 ? 1 : 0;
  dessinerOmbre(ecran, corps, D.taille, 0.3 * force);
  dessinerTete(
    ecran,
    corps,
    teint,
    D.taille,
    creux < 0.5, // vidé pour de bon : plus que le contour
    1 - creux * 0.35,
    rouge > 0.35 ? 'acharne' : force < 0.4 ? 'peur' : 'inquiet',
    temps,
    1,
  );
  corps.tremble = 0;
}

export function dessinerFin(ecran: Ecran, partie: Partie, temps: number): void {
  const fin = partie.fin;
  if (!fin) return;
  const { ctx, W, H } = ecran;
  const { etape, k } = tempsFin(fin.t);

  // La caméra du jeu n'a plus de sens ici : la scène se dessine en
  // coordonnées d'écran, et `dessinerTete` lit `cam`. Sans cette remise à
  // zéro, Falot se dessinait quelque part hors champ, dans l'étage d'avant.
  ecran.cam.x = 0;
  ecran.cam.y = 0;
  ctx.fillStyle = '#08080e';
  ctx.fillRect(0, 0, W, H);
  const haut = Math.min(H * 0.16, 96);

  // --- 1. L'ESCORTE : la dernière fois qu'il fait ce qu'il sait faire ---
  if (etape === 'escorte') {
    preparerLesQuatre(cadrage(0, 0, W / 2, H / 2).e * Math.min(FINESSE, ecran.DPR));
    // Combien il en a remontées. Au moins trois, sinon le convoi ne raconte
    // rien ; jamais plus que ce que la colonne peut montrer.
    const remontees = partie.montee.reduce((a, m) => a + m.lumieres, 0);
    const combien = clamp(Math.max(3, remontees), 3, 7);
    const monte = k * k * 0.5 + k * 0.5; // il accélère un peu vers la sortie
    const fyF = H * 0.88 - monte * H * 0.58;
    // les parois du puits, qui s'écartent à mesure qu'on approche du dehors
    // Elles s'écartaient si vite (×3,4) que sur un téléphone elles quittaient
    // l'écran au bout de deux secondes : on ne voyait jamais leur pierre. Elles
    // ne s'ouvrent plus qu'aux trois quarts de la montée, quand le dehors
    // approche.
    const large = Math.min(W * 0.3, CASE * 2.6) * (1 + monte * monte * 1.6);
    // LA MÊME CAGE QU'À CHAQUE ÉTAGE (`puits.ts`) : la pierre du jeu sur les
    // côtés, qui défile vers le bas quand il monte, et de vraies dalles au
    // lieu de traits. C'étaient deux aplats et des lignes : la dernière montée
    // ne ressemblait à aucune des onze autres.
    const gauche = Math.max(0, W / 2 - large);
    const droite = Math.min(W, W / 2 + large);
    const montee = monte * H * 0.58;
    paroisDePierre(ecran, gauche, droite, -montee);
    // LES PALIERS QUI DÉFILENT. Sans eux on ne monte pas : deux murs qui
    // s'écartent dans du noir, ça ne bouge pas, ça grandit.
    const ecartE = 150;
    const defileE = montee % ecartE;
    for (let i = -1; i < H / ecartE + 2; i++) {
      const y = i * ecartE + defileE;
      dalleDePierre(
        ecran,
        gauche,
        W / 2 - D.taille * 1.4,
        W / 2 + D.taille * 1.4,
        droite,
        y,
        0.8 * (1 - monte * 0.5),
        -montee,
      );
    }
    // le fil qu'il laisse derrière lui, celui du jeu
    ctx.strokeStyle = `rgba(${VERT},0.16)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(W / 2, fyF);
    ctx.lineTo(W / 2, H + 20);
    ctx.stroke();
    // elles le suivent en file, chacune avec son retard : c'est le convoi du
    // jeu, à la verticale, et c'est la dernière fois qu'on le voit
    for (let i = combien; i >= 1; i--) {
      const ky = clamp(k - i * 0.05, 0, 1);
      const y = H * 0.88 - (ky * ky * 0.5 + ky * 0.5) * H * 0.58;
      const balance = Math.sin(temps * 2 + i) * (W * 0.04);
      lumiere(ecran, W / 2 + balance, y + i * 44, 3.6);
    }
    corps.x = W / 2;
    corps.y = fyF;
    corps.sx = 1;
    corps.sy = 1;
    corps.regard = -Math.PI / 2;
    dessinerTete(ecran, corps, BLEU, D.taille, true, 1, 'apaise', temps, 1);
    phrase(ecran, FIN.escorte, haut, k);
    return;
  }

  // --- 2 et 3. LE FIL, PUIS LES QUATRE ---
  if (etape === 'fil' || etape === 'quatre') {
    dessinerQuatre(ecran, k, etape === 'fil', temps);
    if (etape === 'quatre') phrase(ecran, FIN.quatre, haut, clamp((k - 0.45) / 0.55, 0, 1));
    return;
  }

  // --- 4. L'ERRANCE ---
  if (etape === 'errance') {
    dessinerErrance(ecran, k, temps);
    // Une phrase par temps fort, jamais deux à la fois, et jamais avant
    // l'image : chacune tombe sur ce qu'on vient de voir.
    if (k < 0.22) phrase(ecran, FIN.cherche, haut, clamp(k / 0.22, 0, 1));
    else if (k > 0.42 && k < 0.62) phrase(ecran, FIN.prises, haut, (k - 0.42) / 0.2);
    else if (k > 0.72) phrase(ecran, FIN.vide, haut, clamp((k - 0.72) / 0.28, 0, 1));
    return;
  }

  // --- 5. LA CHUTE : il n'y a plus de dehors, il n'y a que le puits ---
  const chute = k * k; // elle accélère
  const fy = H * 0.3 + chute * H * 0.5;
  // IL TOMBE VIDE, ET IL SE RALLUME EN TOMBANT. Il est arrivé au trou réduit à
  // un contour ; à mi-chute la petite lumière revient. Ce n'est pas une
  // consolation — c'est la raison pour laquelle il recommence : en bas, il en
  // reste à remonter, et lui, il tient encore.
  const reprend = clamp((chute - 0.45) / 0.3, 0, 1);
  const large = Math.min(W * 0.34, CASE * 2.2);
  // la cage de pierre, comme à chaque étage — mais c'est elle qui file vers
  // le haut, de plus en plus vite
  const tombe = chute * 2600;
  paroisDePierre(ecran, W / 2 - large, W / 2 + large, tombe);
  const ecart = 160;
  const defile = tombe % ecart;
  for (let i = -1; i < H / ecart + 2; i++) {
    const y = i * ecart - defile;
    dalleDePierre(
      ecran,
      W / 2 - large,
      W / 2 - D.taille * 1.3,
      W / 2 + D.taille * 1.3,
      W / 2 + large,
      y,
      0.85,
      tombe,
    );
  }
  // CE QU'IL A LAISSÉ EN MONTANT. À chaque palier, les petites lumières qu'il
  // y a rallumées ; elles défilent à l'envers pendant qu'il retombe. C'est
  // tout le tunnel qu'il vient de faire, repris en cinq secondes — et c'est la
  // seule chose de cette fin qui lui reste vraiment.
  for (let i = -1; i < H / ecart + 2; i++) {
    const y = i * ecart - defile;
    for (let g = 0; g < 3; g++) {
      const lx = W / 2 - large + 14 + g * 13 + ((i * 7 + g) % 3) * 9;
      lumiere(ecran, lx, y - 9, 2.2, 0.5 * (1 - chute * 0.7));
      lumiere(ecran, W - lx, y - 9, 2.2, 0.5 * (1 - chute * 0.7));
    }
  }
  // et tout en haut, le trou par lequel il était sorti, qui s'éloigne
  const carre = Math.max(0, 30 * (1 - chute * 1.4));
  if (carre > 1) {
    const wy = H * 0.12 - chute * H * 0.26;
    halo(ecran, W / 2, wy, carre * 4, OR, 0.26 * (1 - chute));
    ctx.fillStyle = `rgba(${OR},${0.34 * (1 - chute)})`;
    ctx.beginPath();
    ctx.ellipse(W / 2, wy, carre, carre * 0.42, 0, 0, TAU);
    ctx.fill();
  }
  // Ce qui lui reste de lumière le suit avec du retard : des filets, pas des
  // boules — une traîne ronde se lit comme une chenille.
  for (let i = 1; i < 12; i++) {
    const ty = fy - i * 22 * (0.5 + chute);
    ctx.fillStyle = `rgba(143,208,255,${0.2 * (1 - i / 12) * reprend})`;
    ctx.fillRect(W / 2 - 1.2, ty, 2.4, 10 + 14 * chute);
  }
  corps.x = W / 2;
  corps.y = fy;
  corps.sx = 0.86;
  corps.sy = 1.16; // étiré par la chute
  corps.regard = -Math.PI / 2;
  dessinerTete(ecran, corps, BLEU, D.taille, reprend > 0.5, 1, 'inquiet', temps, 1);
  phrase(ecran, FIN.chute, haut, clamp((k - 0.25) / 0.7, 0, 1));
  // le noir se referme à la toute fin
  if (k > 0.82) {
    ctx.fillStyle = `rgba(8,8,14,${(k - 0.82) / 0.18})`;
    ctx.fillRect(0, 0, W, H);
  }
}
