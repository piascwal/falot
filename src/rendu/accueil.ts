/**
 * L'ACCUEIL — Falot, tout seul au fond du puits.
 *
 * L'écran-titre était du texte sur un dégradé. On ne voyait ni le jeu ni son
 * héros avant d'avoir appuyé. Il se joue maintenant sur la toile du jeu : le
 * puits, les lampes mortes qui se balancent, une lumière qui tombe de temps en
 * temps, des yeux dans le noir. Et choisir un étage fait MONTER la vue dans la
 * cage, parce que c'est ce que raconte le jeu.
 *
 * Le menu lui-même reste du DOM (`interface/ouverture.ts`), posé par-dessus.
 */

import { rgba } from '../coeur/couleurs.js';
import { clamp, TAU } from '../coeur/geometrie.js';
import type { Corps } from '../coeur/types.js';
import type { Ecran } from './ecran.js';
import { poserEtincelle, poserHalo } from './lueurs.js';
import { rebondir } from './mouvement.js';
import { hasard } from './semis.js';
import { tuiles } from './tuiles.js';
import { dessinerTete } from './visages.js';

const BLEU = '#8fd0ff';
const OR = '#ffcf87';

/** La hauteur de vue demandée, en écrans au-dessus du fond, et celle où l'on
 *  en est : la caméra glisse de l'une à l'autre. */
let visee = 0;
let hauteur = 0;
let avant = 0;
let debut = -1;

/** 0 : au fond, avec Falot. 1 : un écran plus haut, pour choisir un étage. */
export function monterLaVue(ecrans: number): void {
  visee = ecrans;
}

/** Le menu se rouvre : la scène repart de son début. */
export function reposerLAccueil(): void {
  debut = -1;
}

const corps: Corps = {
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

/** Les lampes pendues : place (en largeurs), hauteur (en écrans depuis le
 *  fond), taille, et ce qu'il leur reste de flamme. */
const PENDUES = [
  { x: 0.13, y: 0.7, t: 1.15, feu: 0 },
  { x: 0.86, y: 0.78, t: 0.95, feu: 0.55 },
  { x: 0.27, y: 1.0, t: 0.7, feu: 0 },
  { x: 0.08, y: 1.32, t: 0.9, feu: 0.8 },
  { x: 0.93, y: 1.45, t: 1.1, feu: 0 },
  { x: 0.2, y: 1.75, t: 0.8, feu: 0.6 },
  { x: 0.82, y: 1.85, t: 0.75, feu: 0.9 },
] as const;

let brique: CanvasPattern | null = null;

function murDuFond(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (brique) return brique;
  const t = tuiles();
  const deux = document.createElement('canvas');
  deux.width = t.taille * 3;
  deux.height = t.taille;
  const c = deux.getContext('2d');
  if (!c) return null;
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++)
    c.drawImage(t.mur, 0, 0, t.taille * 3, t.taille, 0, 0, t.taille * 3, t.taille);
  brique = ctx.createPattern(deux, 'repeat');
  return brique;
}

/** Couché, les boutons passent à droite : lui se met à gauche, sous le titre. */
const couche = (W: number, H: number): boolean => W > H && H <= 560;
const axe = (W: number, H: number): number => W * (couche(W, H) ? 0.225 : 0.5);

interface Cuit {
  cle: string;
  image: HTMLCanvasElement;
}
let fondCuit: Cuit | null = null;
let bord: Cuit | null = null;

/** Une toile de côté, à `e` pixel par point. */
function toile(W: number, H: number, e: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas').getContext('2d');
  if (!c) throw new Error("Pas de contexte 2D pour l'accueil.");
  c.canvas.width = Math.ceil(W * e);
  c.canvas.height = Math.ceil(H * e);
  c.scale(c.canvas.width / W, c.canvas.height / H);
  return c;
}

/** Le mur du fond, et le jour qui descend de tout en haut. */
function leFond(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  monte: number,
  haut: number,
): void {
  ctx.fillStyle = '#07070d';
  ctx.fillRect(0, 0, W, H);
  const m = murDuFond(ctx);
  if (m) {
    m.setTransform(new DOMMatrix().translate(0, monte * 0.55).scale(0.62));
    ctx.fillStyle = m;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  const cx = axe(W, H);
  const jour = ctx.createRadialGradient(cx, -H * 0.15, 0, cx, -H * 0.15, H * 1.15);
  jour.addColorStop(0, `rgba(120,160,220,${0.24 + haut * 0.1})`);
  jour.addColorStop(0.5, 'rgba(34,42,74,0.3)');
  jour.addColorStop(1, 'rgba(7,7,13,0.92)');
  ctx.fillStyle = jour;
  ctx.fillRect(0, 0, W, H);
}

/** Une lampe au bout de sa chaîne. Son verre est vide, ou presque. */
function pendue(
  ecran: Ecran,
  x: number,
  y: number,
  t: number,
  feu: number,
  temps: number,
  i: number,
): void {
  const { ctx } = ecran;
  const angle = Math.sin(temps * (0.55 + hasard(i, 1, 61) * 0.3) + i * 2) * 0.07;
  const chaine = 420;
  ctx.save();
  ctx.translate(x, y - chaine);
  ctx.rotate(angle);
  ctx.strokeStyle = '#1d1d29';
  ctx.lineWidth = 2.4 * t;
  ctx.setLineDash([6 * t, 3 * t]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, chaine);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(0, chaine);
  ctx.scale(t, t);
  const vif = feu * (0.82 + 0.18 * Math.sin(temps * 9 + i) * Math.sin(temps * 3.1 + i));
  if (feu > 0) poserHalo(ctx, 0, 24, 120, OR, 0.5 * vif);
  // le chapeau, le verre, le socle
  ctx.fillStyle = '#23222e';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  ctx.moveTo(-17, 14);
  ctx.quadraticCurveTo(-10, 3, 0, 3);
  ctx.quadraticCurveTo(10, 3, 17, 14);
  ctx.fill();
  ctx.fillStyle = feu > 0 ? rgba(OR, 0.25 + 0.4 * vif) : 'rgba(96,108,146,0.16)';
  ctx.beginPath();
  ctx.roundRect(-12, 14, 24, 24, 5);
  ctx.fill();
  if (feu > 0) {
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.ellipse(0, 28, 3, 5.5 * vif + 1, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#2d2c3a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-12, 14, 24, 24, 5);
  ctx.moveTo(0, 14);
  ctx.lineTo(0, 38);
  ctx.stroke();
  ctx.fillStyle = '#23222e';
  ctx.beginPath();
  ctx.roundRect(-15, 37, 30, 6, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,176,220,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-15, 12.5);
  ctx.quadraticCurveTo(-9, 4, 0, 4);
  ctx.stroke();
  ctx.restore();
}

export function dessinerAccueil(ecran: Ecran, temps: number): void {
  const { ctx, W, H } = ecran;
  if (debut < 0) debut = temps;
  const t = temps - debut;
  const dt = clamp(temps - avant, 0, 0.05);
  avant = temps;
  hauteur += (visee - hauteur) * (1 - (1 - 0.055) ** (dt * 60));
  ecran.cam.x = 0;
  ecran.cam.y = 0;
  const monte = hauteur * H;

  const cx = axe(W, H);
  // le mur ne bouge que quand la vue monte : au repos on le repose tout fait
  if (Math.abs(visee - hauteur) > 0.0015) leFond(ctx, W, H, monte, hauteur);
  else {
    const cle = `${W}/${H}/${visee}`;
    if (!fondCuit || fondCuit.cle !== cle) {
      const c = toile(W, H, 1);
      leFond(c, W, H, visee * H, visee);
      fondCuit = { cle, image: c.canvas };
    }
    ctx.drawImage(fondCuit.image, 0, 0, W, H);
  }

  // --- le rai de lumière, jusqu'à lui ---
  // posé juste au-dessus des boutons, quelle que soit la hauteur du téléphone
  const pied = couche(W, H) ? H * 0.88 : Math.max(H * 0.45, Math.min(H * 0.64, H - 345));
  const solY = pied + monte;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const l = W * (0.1 + i * 0.07);
    const d = Math.sin(temps * 0.23 + i * 1.7) * W * 0.02;
    const g = ctx.createLinearGradient(0, 0, 0, solY);
    g.addColorStop(0, 'rgba(143,190,255,0.1)');
    g.addColorStop(1, 'rgba(143,190,255,0.015)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - l * 0.45 + d, 0);
    ctx.lineTo(cx + l * 0.45 + d, 0);
    ctx.lineTo(cx + l * 1.5, solY);
    ctx.lineTo(cx - l * 1.5, solY);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  for (let i = 0; i < PENDUES.length; i++) {
    const p = PENDUES[i];
    const y = H * (1 - p.y) + monte * (0.7 + p.t * 0.3);
    if (y < -80 || y > H + 60) continue;
    pendue(ecran, p.x * W, y, p.t, p.feu, temps, i);
  }

  // --- LES LUMIÈRES QUI TOMBENT : tout le jeu, en un trait ---
  for (let i = 0; i < 3; i++) {
    const cycle = 7 + i * 2.3;
    const n = Math.floor(temps / cycle + i * 0.37);
    const u = (temps / cycle + i * 0.37) % 1;
    if (u > 0.36) continue;
    const k = u / 0.36;
    const x = W * (0.12 + hasard(n, i, 71) * 0.76);
    const y = k * k * (H * 0.75) + monte * 0.8 - 20;
    const g = ctx.createLinearGradient(0, y - 90 * k - 12, 0, y);
    g.addColorStop(0, rgba(OR, 0));
    g.addColorStop(1, rgba(OR, 0.5 * (1 - k)));
    ctx.fillStyle = g;
    ctx.fillRect(x - 1, y - 90 * k - 12, 2, 90 * k + 12);
    poserEtincelle(ctx, x, y, 2.6, OR, (1 - k) * 1.2);
  }

  if (monte < H * 0.7) lePied(ecran, solY, temps, t);

  // --- la poussière du rai ---
  for (let i = 0; i < 46; i++) {
    const a = hasard(i, 1, 73);
    const u = (hasard(i, 2, 73) + temps * (0.012 + a * 0.02)) % 1;
    const x = cx + (a - 0.5) * W * 0.95 + Math.sin(temps * 0.5 + i) * 16;
    const y = H * (1 - u) + ((monte * 0.9) % H);
    const vu = Math.sin(u * Math.PI) * (1 - Math.abs(a - 0.5) * 1.5);
    ctx.fillStyle = `rgba(206,224,255,${0.42 * Math.max(0, vu)})`;
    const c = 1 + hasard(i, 3, 73) * 1.6;
    ctx.fillRect(x, y > H ? y - H : y, c, c);
  }

  // le bord de l'écran se referme : on regarde par un trou
  const mi = W / 2;
  if (!bord || bord.cle !== `${W}/${H}`) {
    const c = toile(W, H, 0.125);
    const v = c.createRadialGradient(
      mi,
      H * 0.48,
      Math.max(W, H) * 0.26,
      mi,
      H * 0.48,
      Math.max(W, H) * 0.72,
    );
    v.addColorStop(0, 'rgba(4,4,9,0)');
    v.addColorStop(1, 'rgba(4,4,9,0.86)');
    c.fillStyle = v;
    c.fillRect(0, 0, W, H);
    bord = { cle: `${W}/${H}`, image: c.canvas };
  }
  ctx.drawImage(bord.image, 0, 0, W, H);
}

/** Le fond du puits : le tas de lampes mortes, les yeux, et lui dessus. */
function lePied(ecran: Ecran, solY: number, temps: number, t: number): void {
  const { ctx, W, H } = ecran;
  const cx = axe(W, H);
  // des yeux, dans les coins : ils s'ouvrent, ils se ferment
  for (let i = 0; i < 5; i++) {
    const cote = i % 2 ? 1 : -1;
    const x = cx + cote * W * (0.27 + hasard(i, 4, 79) * 0.17);
    const y = solY - 24 - hasard(i, 5, 79) * H * 0.14;
    const o = clamp(Math.sin(temps * 0.5 + i * 1.9) * 3 - 0.6, 0, 1);
    if (o < 0.02) continue;
    const r = 2.6 + hasard(i, 6, 79) * 1.6;
    for (const dx of [-r * 1.7, r * 1.7]) {
      ctx.fillStyle = `rgba(214,222,242,${0.42 * o})`;
      ctx.beginPath();
      ctx.ellipse(x + dx, y, r, r * o, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(8,8,14,0.9)';
      ctx.beginPath();
      ctx.arc(x + dx - cote * r * 0.4, y, r * 0.45 * o, 0, TAU);
      ctx.fill();
    }
  }

  // le tas : trois rangs de silhouettes, du plus loin au plus proche
  const rangs = ['#12131f', '#0d0e17', '#08080f'];
  for (let r = 0; r < 3; r++) {
    const base = solY + 8 + r * H * 0.045;
    ctx.fillStyle = rangs[r];
    ctx.beginPath();
    ctx.moveTo(-10, H + 10);
    ctx.lineTo(-10, base + 30);
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const bosse = Math.sin(u * Math.PI) * H * 0.035 * (1 - r * 0.45);
      const x = u * W * 1.06 - W * 0.03;
      ctx.lineTo(x, base + 24 - bosse - hasard(i, r, 83) * 13);
      ctx.lineTo(x + W * 0.03, base + 24 - bosse - hasard(i, r, 89) * 13);
    }
    ctx.lineTo(W + 10, H + 10);
    ctx.fill();
    ctx.strokeStyle = `rgba(143,190,255,${0.15 - r * 0.045})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (r === 0) lui(ecran, cx, solY, temps, t);
  }
}

function lui(ecran: Ecran, x: number, solY: number, temps: number, t: number): void {
  const { ctx, W, H } = ecran;
  const taille = Math.min(86, W * 0.2, H * 0.12);
  // Il arrive comme dans le jeu : il tombe, et il se pose.
  const chute = clamp(t / 0.7, 0, 1);
  const pose = rebondir((t - 0.7) / 0.5);
  const y = solY - taille * 0.52 - (1 - chute * chute) * H * 0.7;
  const respire = 1 + Math.sin(temps * 1.7) * 0.05;
  ctx.globalCompositeOperation = 'lighter';
  poserHalo(ctx, x, y, taille * 4.4 * respire, BLEU, 0.3);
  poserHalo(ctx, x, y, taille * 1.7, BLEU, 0.42);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, solY + 6, taille * 0.46 * chute, taille * 0.09, 0, 0, TAU);
  ctx.fill();
  corps.x = x;
  corps.y = y;
  corps.sx = t < 0.7 ? 0.86 : 1.22 - 0.22 * pose;
  corps.sy = t < 0.7 ? 1.2 : 0.74 + 0.26 * pose;
  // il regarde autour de lui, et de temps en temps vers le haut
  const n = Math.floor(temps / 2.6);
  corps.regard = hasard(n, 8, 97) < 0.4 ? -Math.PI / 2 : hasard(n, 9, 97) * TAU;
  dessinerTete(ecran, corps, BLEU, taille, true, 1, 'inquiet', temps, 0);
}
