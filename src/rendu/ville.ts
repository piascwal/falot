/**
 * LA VILLE D'EN HAUT, celle que Falot traverse à la fin.
 *
 * C'est la seule chose du jeu qui ne soit pas sous terre, et il faut qu'on le
 * sente tout de suite : un ciel, de l'air entre les plans, des rez-de-chaussée
 * habités. Même trait que les quatre scènes (`quatre.ts`) : des formes rondes,
 * des couleurs franches, et des gens derrière les vitres.
 *
 * `nuit` va de 0 (il vient de sortir) à 1 (tout s'est éteint). La ville ne
 * devient jamais noire : elle s'endort, elle ne disparaît pas.
 */

import { clamp, TAU } from '../coeur/geometrie.js';
import type { Ecran } from './ecran.js';
import { poserHalo } from './lueurs.js';

/** Largeur du monde d'en haut, en écrans. */
export const MONDE = 3.4;
/** Le haut du trottoir, en fraction de l'écran. Tout s'y accroche. */
export const SOL = 0.8;

const OR = '#ffd68c';

/**
 * LES TROIS LUMIÈRES QU'IL TENTE. `wx` est leur place dans le monde (0 à 1),
 * `y` leur hauteur à l'écran, et `mort` le moment où l'on s'y couche.
 */
export const FOYERS = [
  { wx: 0.3, y: 0.52, genre: 'fenetre', mort: 0.74 },
  { wx: 0.56, y: 0.6, genre: 'lampadaire', mort: 0.9 },
  { wx: 0.82, y: 0.56, genre: 'bougie', mort: 0.93 },
] as const;

/** Combien d'immeubles tiennent dans le monde, et leur décalage. Choisis pour
 *  que les deux fenêtres qu'il tente tombent au milieu d'une façade. */
const COMBIEN = 17.3;
const DECALAGE = -0.31;

/**
 * Un pseudo-hasard stable : la ville doit être la même à chaque fois. Un
 * `Math.random()` ici et les immeubles clignoteraient d'une image à l'autre.
 */
function graine(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Une couleur du soir, tirée vers le bleu de la nuit. */
function soir(r: number, v: number, b: number, nuit: number): string {
  const f = (x: number, vers: number) => Math.round(x + (vers - x) * nuit * 0.62);
  return `rgb(${f(r, 11)},${f(v, 14)},${f(b, 34)})`;
}

type Ctx = CanvasRenderingContext2D;

function bloc(c: Ctx, x: number, y: number, l: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, l, h, r);
  c.fill();
}

function ciel(ecran: Ecran, cam: number, nuit: number): void {
  const { ctx, W, H } = ecran;
  const sol = H * SOL;
  const g = ctx.createLinearGradient(0, 0, 0, sol);
  g.addColorStop(0, soir(20, 25, 66, nuit));
  g.addColorStop(0.5, soir(48, 49, 108, nuit));
  g.addColorStop(1, soir(122, 82, 128, nuit));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, sol);
  // les étoiles : très loin, donc presque immobiles
  ctx.fillStyle = '#e9ecff';
  for (let i = 0; i < 80; i++) {
    const x = (graine(i) * W * 1.3 - cam * 0.04 + W * 1.3) % (W * 1.3);
    const t = 1 + graine(i + 60) * 1.6;
    ctx.globalAlpha = (0.15 + graine(i + 900) * 0.6) * (0.55 + nuit * 0.45);
    ctx.fillRect(x, graine(i + 500) * sol * 0.55, t, t);
  }
  ctx.globalAlpha = 1;
  // la lune : un croissant, dessiné comme tel — un disque mordu par un disque
  // couleur de ciel se voyait dès que le ciel changeait
  const lx = W * 0.84 - cam * 0.03;
  const ly = sol * 0.31;
  poserHalo(ctx, lx, ly, 130, '#c6d6ff', 0.4);
  ctx.fillStyle = '#f3ecd2';
  ctx.beginPath();
  ctx.arc(lx, ly, 19, 0.386, 4.779);
  ctx.arc(lx + 8, ly - 5, 15.5, -2.02, 0.902, true);
  ctx.fill();
}

/** Les deux plans lointains : des toits, quelques lampes, et le phare. */
function lointain(ecran: Ecran, cam: number, nuit: number): void {
  const { ctx, W, H } = ecran;
  const sol = H * SOL;
  for (const [plan, vite, teinte, haut] of [
    [0, 0.18, soir(66, 60, 118, nuit), 0.3],
    [1, 0.36, soir(48, 48, 98, nuit), 0.2],
  ] as const) {
    const pas = W * 0.13 + 18;
    const premier = Math.floor((cam * vite) / pas) - 1;
    ctx.fillStyle = teinte;
    for (let i = premier; i * pas - cam * vite < W + pas; i++) {
      const x = i * pas - cam * vite;
      const h = H * (haut + graine(i + 40 + plan * 90) * 0.17);
      const y = sol - h;
      ctx.fillRect(x, y, pas + 1, h);
      const toit = graine(i + 300 + plan * 50);
      if (toit < 0.3) {
        ctx.beginPath();
        ctx.moveTo(x, y + 1);
        ctx.lineTo(x + pas / 2, y - pas * 0.32);
        ctx.lineTo(x + pas, y + 1);
        ctx.fill();
      } else if (toit < 0.55) ctx.fillRect(x + pas * 0.6, y - 9, 7, 10);
    }
    ctx.fillStyle = OR;
    ctx.globalAlpha = 0.5 * (1 - nuit * 0.9);
    for (let i = premier; i * pas - cam * vite < W + pas; i++)
      for (let f = 0; f < 3; f++) {
        if (graine(i * 5 + f + plan * 77) > 0.6) continue;
        const y = sol - H * (0.1 + haut * 0.4 + graine(i * 9 + f) * haut * 0.45);
        ctx.fillRect(i * pas - cam * vite + 7 + f * pas * 0.28, y, 3, 4.5);
      }
    ctx.globalAlpha = 1;
  }
  // LE PHARE, tout au bout : la seule lumière qui ne s'éteindra pas
  const x = W * 1.62 - cam * 0.36;
  if (x < -90 || x > W + 90) return;
  const y = sol - H * 0.43;
  ctx.fillStyle = soir(236, 224, 220, nuit);
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x + 7, y);
  ctx.lineTo(x + 13, sol);
  ctx.lineTo(x - 13, sol);
  ctx.fill();
  ctx.fillStyle = soir(214, 88, 78, nuit);
  ctx.fillRect(x - 8, y + 15, 16, 14);
  bloc(ctx, x - 7, y - 16, 14, 5, 2.5);
  poserHalo(ctx, x, y - 6, 80, OR, 0.9);
  ctx.fillStyle = '#fff0c4';
  bloc(ctx, x - 5, y - 12, 10, 12, 2);
}

const FACADES = [
  [70, 72, 134],
  [96, 70, 128],
  [54, 84, 132],
  [116, 74, 112],
  [62, 64, 116],
  [50, 92, 118],
] as const;
const STORES = [
  [232, 112, 92],
  [95, 179, 165],
  [242, 161, 61],
] as const;

/** Une vitre : éteinte elle reste là, un ton sous la façade. Sans elle, une
 *  fenêtre allumée flotte et l'on ne comprend pas qu'une autre s'est éteinte. */
function vitre(
  c: Ctx,
  x: number,
  y: number,
  l: number,
  h: number,
  cle: number,
  nuit: number,
): void {
  const mort = 0.18 + graine(cle + 3000) * 0.78;
  const vif = graine(cle) < 0.46 ? clamp((mort - nuit) / 0.05, 0, 1) : 0;
  c.fillStyle = soir(36, 40, 86, nuit);
  bloc(c, x, y, l, h, 3);
  if (vif < 0.02) return;
  poserHalo(c, x + l / 2, y + h / 2, h * 1.5, OR, 0.34 * vif);
  c.globalAlpha = vif * (0.75 + graine(cle + 60) * 0.25);
  c.fillStyle = graine(cle + 61) < 0.3 ? '#ffb877' : OR;
  bloc(c, x, y, l, h, 3);
  const quoi = graine(cle + 62);
  c.fillStyle = 'rgba(94,52,74,0.75)';
  if (quoi < 0.2) {
    // quelqu'un, à contre-jour
    bloc(c, x + l * 0.3, y + h * 0.34, l * 0.4, l * 0.4, l * 0.15);
    bloc(c, x + l * 0.2, y + h * 0.34 + l * 0.44, l * 0.6, h * 0.66 - l * 0.44, 3);
  } else if (quoi < 0.42) {
    // un rideau tiré à moitié
    c.fillStyle = 'rgba(232,130,96,0.6)';
    bloc(c, x, y, l * 0.36, h, 3);
  } else if (quoi < 0.55) {
    // une plante sur l'appui
    c.fillStyle = 'rgba(70,120,96,0.95)';
    c.beginPath();
    c.arc(x + l * 0.6, y + h * 0.78, l * 0.25, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}

function immeubles(ecran: Ecran, cam: number, nuit: number): void {
  const { ctx, W, H } = ecran;
  const sol = H * SOL;
  const pas = (W * MONDE) / COMBIEN;
  const rez = Math.min(H * 0.105, 84);
  for (let i = -1; i < COMBIEN + 2; i++) {
    const x = (i + DECALAGE) * pas - cam;
    if (x > W + 20 || x + pas < -20) continue;
    const foyer = FOYERS.find(
      (f) => f.genre !== 'lampadaire' && Math.floor(f.wx * COMBIEN - DECALAGE) === i,
    );
    // une façade qui porte un de ses foyers doit monter plus haut que lui
    const haut = sol - (foyer ? H * 0.42 : H * (0.24 + graine(i + 100) * 0.24));
    const [r, v, b] = FACADES[(i + 12) % FACADES.length];
    // le toit : un pignon, une cheminée, une antenne
    const toit = graine(i + 210);
    ctx.fillStyle = soir(r * 0.62, v * 0.62, b * 0.74, nuit);
    if (toit < 0.4) {
      ctx.beginPath();
      ctx.moveTo(x - 3, haut + 1);
      ctx.lineTo(x + pas * 0.2, haut - 22);
      ctx.lineTo(x + pas * 0.8, haut - 22);
      ctx.lineTo(x + pas + 3, haut + 1);
      ctx.fill();
      bloc(ctx, x + pas * 0.62, haut - 34, 10, 20, 2);
    } else {
      bloc(ctx, x + pas * 0.2, haut - 13, 14, 16, 2);
      ctx.fillRect(x + pas * 0.7, haut - 22, 1.6, 22);
      ctx.fillRect(x + pas * 0.7 - 5, haut - 18, 11, 1.6);
    }
    ctx.fillStyle = soir(r, v, b, nuit);
    ctx.fillRect(x, haut, pas + 1, sol - haut);
    // le pan d'ombre contre le voisin, et la corniche
    ctx.fillStyle = 'rgba(12,12,40,0.2)';
    ctx.fillRect(x + pas - 7, haut, 8, sol - haut);
    ctx.fillStyle = soir(r * 1.3, v * 1.3, Math.min(255, b * 1.25), nuit);
    bloc(ctx, x - 2, haut - 2, pas + 4, 5, 2);

    // les étages
    const cols = Math.max(2, Math.round(pas / 32));
    const fw = pas / cols;
    const lv = Math.min(17, fw * 0.5);
    const hv = lv * 1.4;
    const zone = sol - rez - haut;
    const rangs = Math.max(1, Math.floor(zone / (hv * 1.85)));
    const fh = zone / rangs;
    for (let l = 0; l < rangs; l++)
      for (let c = 0; c < cols; c++) {
        const fx = x + c * fw + (fw - lv) / 2;
        const fy = haut + l * fh + (fh - hv) / 2 + 2;
        // la baie qu'il tente prend la place des fenêtres ordinaires
        if (foyer && Math.abs(fy + hv / 2 - foyer.y * H) < 34 + hv / 2) continue;
        vitre(ctx, fx, fy, lv, hv, i * 131 + c * 17 + l * 7, nuit);
      }

    // LE REZ-DE-CHAUSSÉE : une porte ou une boutique. C'est ce qui donne
    // l'échelle, et ce qui fait d'un mur percé une rue.
    ctx.fillStyle = soir(r * 0.6, v * 0.6, b * 0.72, nuit);
    ctx.fillRect(x, sol - rez, pas + 1, rez);
    if (graine(i + 400) < 0.55) {
      const [sr, sv, sb] = STORES[(i + 9) % STORES.length];
      const ouvert = clamp((0.2 + graine(i + 410) * 0.5 - nuit) / 0.05, 0, 1);
      ctx.fillStyle = soir(34, 36, 76, nuit);
      bloc(ctx, x + 8, sol - rez + 20, pas - 16, rez - 28, 4);
      if (ouvert > 0.02) {
        poserHalo(ctx, x + pas / 2, sol - rez * 0.45, pas * 0.9, OR, 0.4 * ouvert);
        ctx.globalAlpha = 0.9 * ouvert;
        ctx.fillStyle = '#ffcf87';
        bloc(ctx, x + 8, sol - rez + 20, pas - 16, rez - 28, 4);
        ctx.globalAlpha = 1;
      }
      const n = Math.max(4, Math.round(pas / 13));
      const lb = (pas - 6) / n;
      for (let s = 0; s < n; s++) {
        ctx.fillStyle = s % 2 ? soir(238, 226, 212, nuit) : soir(sr, sv, sb, nuit);
        ctx.beginPath();
        ctx.roundRect(x + 3 + s * lb, sol - rez + 6, lb + 0.5, 19, [0, 0, lb / 2, lb / 2]);
        ctx.fill();
      }
    } else {
      const px = x + pas * 0.5 - 12;
      ctx.fillStyle = soir(150, 92, 86, nuit);
      ctx.beginPath();
      ctx.roundRect(px, sol - 46, 24, 46, [11, 11, 0, 0]);
      ctx.fill();
      ctx.fillStyle = OR;
      ctx.globalAlpha = 0.85 * (1 - nuit);
      bloc(ctx, px + 7, sol - 38, 10, 9, 4);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px + 19, sol - 21, 1.5, 0, TAU);
      ctx.fill();
    }
  }
}

/** Le trottoir, sa bordure, la chaussée, et les arbres qui la longent. */
function rue(ecran: Ecran, cam: number, nuit: number, temps: number): void {
  const { ctx, W, H } = ecran;
  const sol = H * SOL;
  const bord = sol + H * 0.055;
  ctx.fillStyle = soir(98, 98, 146, nuit);
  ctx.fillRect(0, sol, W, bord - sol);
  ctx.fillStyle = soir(80, 80, 126, nuit);
  for (let x = -(cam % 46); x < W; x += 46) ctx.fillRect(x, sol, 1.5, bord - sol);
  ctx.fillStyle = soir(136, 136, 182, nuit);
  ctx.fillRect(0, bord, W, 5);
  ctx.fillStyle = soir(44, 46, 84, nuit);
  ctx.fillRect(0, bord + 5, W, H - bord);
  ctx.fillStyle = soir(120, 122, 164, nuit);
  for (let x = -(cam % 74); x < W; x += 74)
    bloc(ctx, x, bord + (H - bord) * 0.5, 34, 3.5, 1.7);

  const pas = W * 0.62 + 60;
  for (let i = Math.floor(cam / pas) - 1; i * pas - cam < W + 60; i++) {
    const x = i * pas + pas * 0.12 - cam;
    const vent = Math.sin(temps * 0.9 + i * 2) * 1.6;
    ctx.fillStyle = soir(86, 62, 88, nuit);
    bloc(ctx, x - 3, sol - 44, 6, 48, 2);
    for (const [dx, dy, r, c] of [
      [-13, -54, 17, soir(46, 104, 112, nuit)],
      [13, -56, 18, soir(46, 104, 112, nuit)],
      [0, -73, 21, soir(58, 126, 124, nuit)],
      [-5, -79, 12, soir(78, 150, 138, nuit)],
    ] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x + dx + (vent * -dy) / 60, sol + dy, r, 0, TAU);
      ctx.fill();
    }
  }
}

/** Un lampadaire : un mât, une crosse, une tête ronde, et sa flaque au sol. */
function reverbere(ecran: Ecran, x: number, ty: number, vif: number, nuit: number): void {
  const { ctx, H } = ecran;
  const sol = H * SOL + H * 0.03;
  ctx.strokeStyle = soir(38, 42, 82, nuit);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 17, sol);
  ctx.lineTo(x + 17, ty + 11);
  ctx.quadraticCurveTo(x + 17, ty - 5, x, ty - 5);
  ctx.stroke();
  ctx.fillStyle = soir(38, 42, 82, nuit);
  bloc(ctx, x + 12, sol - 13, 10, 13, 3);
  if (vif > 0.02) {
    const g = ctx.createLinearGradient(0, ty, 0, sol);
    g.addColorStop(0, `rgba(255,214,140,${0.42 * vif})`);
    g.addColorStop(1, 'rgba(255,214,140,0.03)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 8, ty);
    ctx.lineTo(x + 8, ty);
    ctx.lineTo(x + 58, sol);
    ctx.lineTo(x - 58, sol);
    ctx.fill();
    ctx.save(); // la flaque sur le trottoir, écrasée
    ctx.translate(x, sol);
    ctx.scale(1, 0.2);
    poserHalo(ctx, 0, 0, 105, OR, 0.9 * vif);
    ctx.restore();
    poserHalo(ctx, x, ty, 62, OR, 0.85 * vif);
  }
  ctx.fillStyle = soir(38, 42, 82, nuit);
  bloc(ctx, x - 12, ty - 8, 24, 7, 3.5);
  ctx.fillStyle = vif > 0.4 ? '#fff0c4' : soir(120, 128, 170, nuit);
  bloc(ctx, x - 9, ty - 3, 18, 7, 3.5);
}

/** Une tête : le même carré arrondi que tout le monde ici, deux yeux clos ou
 *  ouverts, un sourire. */
function tete(
  c: Ctx,
  x: number,
  y: number,
  t: number,
  peau: string,
  cheveux: string,
  regard: number,
): void {
  c.fillStyle = cheveux;
  bloc(c, x - t * 0.58, y - t * 0.66, t * 1.16, t * 1.1, t * 0.5);
  c.fillStyle = peau;
  bloc(c, x - t * 0.46, y - t * 0.36, t * 0.92, t * 0.86, t * 0.32);
  c.fillStyle = cheveux;
  c.beginPath();
  c.roundRect(x - t * 0.5, y - t * 0.52, t, t * 0.32, [t * 0.3, t * 0.3, t * 0.1, t * 0.2]);
  c.fill();
  c.fillStyle = '#2a1a22';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(
      x + s * t * 0.17 + regard * t * 0.08,
      y + t * 0.1,
      t * 0.05,
      t * 0.07,
      0,
      0,
      TAU,
    );
    c.fill();
  }
  c.strokeStyle = '#2a1a22';
  c.lineWidth = Math.max(0.8, t * 0.045);
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x + regard * t * 0.08, y + t * 0.2, t * 0.08, 0.3, Math.PI - 0.3);
  c.stroke();
}

/**
 * LES TROIS QU'IL TENTE, et ceux qui y sont déjà. « Toutes ont déjà quelqu'un »
 * ne tient que si on les voit : quelqu'un et son chat, quelqu'un qui rentre un
 * casque sur les oreilles, deux qui se parlent devant une bougie.
 */
function foyers(ecran: Ecran, cam: number, k: number, nuit: number, temps: number): void {
  const { ctx, W, H } = ecran;
  for (const f of FOYERS) {
    const x = f.wx * MONDE * W - cam;
    if (x < -160 || x > W + 160) continue;
    const y = f.y * H;
    const vif = clamp((f.mort - k) / 0.05, 0, 1);
    const s = Math.sin(temps * 1.6);

    if (f.genre === 'lampadaire') {
      reverbere(ecran, x, y, vif, nuit);
      // il s'en va juste avant que la lampe s'éteigne
      ctx.globalAlpha = clamp((f.mort - 0.03 - k) / 0.05, 0, 1);
      const px = x - 26;
      const py = H * SOL + H * 0.03;
      ctx.fillStyle = '#2f3a5c';
      bloc(ctx, px - 8, py - 21, 7, 19, 3);
      bloc(ctx, px + 1, py - 21, 7, 19, 3);
      ctx.fillStyle = '#f5f0ea';
      bloc(ctx, px - 10, py - 5, 11, 6, 3);
      bloc(ctx, px + 1, py - 5, 11, 6, 3);
      ctx.fillStyle = '#ff8a4c';
      bloc(ctx, px - 13, py - 48 + s * 0.4, 26, 31, 9);
      tete(ctx, px, py - 61 + s * 0.6, 27, '#a86a4a', '#2b1a24', 0.8);
      ctx.strokeStyle = '#8fe0d0'; // le casque
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py - 61 + s * 0.6, 16, Math.PI * 1.02, Math.PI * 1.98);
      ctx.stroke();
      ctx.fillStyle = '#8fe0d0';
      bloc(ctx, px - 19, py - 65 + s * 0.6, 6, 12, 3);
      bloc(ctx, px + 13, py - 65 + s * 0.6, 6, 12, 3);
      ctx.globalAlpha = 1;
      continue;
    }

    const l = 58;
    const h = 60;
    poserHalo(ctx, x, y, 175, OR, 0.75 * vif);
    ctx.fillStyle = soir(240, 222, 200, nuit);
    bloc(ctx, x - l / 2 - 5, y - h / 2 - 5, l + 10, h + 10, 9);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x - l / 2, y - h / 2, l, h, 5);
    ctx.clip();
    ctx.fillStyle = '#ffd68c';
    ctx.fillRect(x - l / 2, y - h / 2, l, h);
    poserHalo(ctx, x, y - 4, 40, '#fff6dc', 0.8);
    if (f.genre === 'fenetre') {
      ctx.fillStyle = '#5fb3a5';
      bloc(ctx, x - 21, y + 15 + s * 0.4, 30, 30, 11);
      tete(ctx, x - 6, y + 3 + s * 0.6, 29, '#f3c6a5', '#8a4a34', 0.6);
      // le chat, sur l'appui
      ctx.fillStyle = '#4a3550';
      bloc(ctx, x + 11, y + 13, 14, 20, 6);
      bloc(ctx, x + 10, y + 5, 16, 13, 5);
      ctx.beginPath();
      ctx.moveTo(x + 11, y + 9);
      ctx.lineTo(x + 11.5, y);
      ctx.lineTo(x + 17, y + 6);
      ctx.moveTo(x + 25, y + 9);
      ctx.lineTo(x + 24.5, y);
      ctx.lineTo(x + 19, y + 6);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      if (temps % 4.3 > 0.16) {
        bloc(ctx, x + 13.5, y + 10, 2.4, 3, 1.2);
        bloc(ctx, x + 20, y + 10, 2.4, 3, 1.2);
      }
    } else {
      ctx.fillStyle = '#8a6ab0';
      bloc(ctx, x - 33, y + 14 + s * 0.4, 25, 30, 10);
      tete(ctx, x - 17, y + 3 + s * 0.5, 23, '#dda07a', '#3b2330', 1);
      ctx.fillStyle = '#e8705c';
      bloc(ctx, x + 8, y + 14 - s * 0.4, 25, 30, 10);
      tete(ctx, x + 17, y + 3 - s * 0.5, 23, '#8f5a40', '#e9e2ee', -1);
      ctx.fillStyle = '#fff4e0';
      bloc(ctx, x - 2.5, y + 14, 5, 18, 1.5);
      poserHalo(ctx, x, y + 9, 22, '#ffb347', 0.9);
      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.ellipse(x, y + 9, 2, 4.6 + Math.sin(temps * 9) * 0.5, 0, 0, TAU);
      ctx.fill();
    }
    // on se couche : la vitre redevient noire, eux avec
    ctx.fillStyle = `rgba(22,25,56,${0.96 * (1 - vif)})`;
    ctx.fillRect(x - l / 2, y - h / 2, l, h);
    ctx.restore();
    ctx.fillStyle = soir(240, 222, 200, nuit);
    bloc(ctx, x - l / 2 - 9, y + h / 2 + 2, l + 18, 7, 3);
  }
}

/** Toute la ville, du ciel au caniveau. `k` est l'avancée de la scène. */
export function dessinerVille(
  ecran: Ecran,
  cam: number,
  nuit: number,
  k: number,
  temps: number,
): void {
  const { W, H } = ecran;
  ciel(ecran, cam, nuit);
  lointain(ecran, cam, nuit);
  immeubles(ecran, cam, nuit);
  rue(ecran, cam, nuit, temps);
  // les lampadaires de la rue, qui s'éteignent tard
  const pas = (W * MONDE) / 5;
  for (let i = -1; i < 7; i++) {
    const x = i * pas + pas * 0.28 - cam;
    if (x < -120 || x > W + 120) continue;
    const vif = clamp((0.88 + graine(i + 7) * 0.12 - nuit) / 0.06, 0, 1);
    reverbere(ecran, x, H * 0.62, vif, nuit);
  }
  foyers(ecran, cam, k, nuit, temps);
}

/** LA BOUCHE par laquelle il est sorti, son cercle de fonte et son couvercle
 *  poussé de côté. `ouvert` la fait grandir : on doit la voir l'attendre. */
export function bouche(ctx: Ctx, x: number, y: number, r: number, ouvert: number): void {
  if (ouvert < 0.02) return;
  const e = ouvert;
  ctx.globalAlpha = Math.min(1, e * 1.6);
  const ovale = (dx: number, dy: number, q: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x + dx * e, y + dy, r * q * e, r * q * 0.32 * e, 0, 0, TAU);
    ctx.fill();
  };
  ovale(r * 1.55, 5, 0.95, '#12142c');
  ovale(r * 1.55, 0, 0.95, '#4a4f7d');
  ovale(r * 1.55, 0, 0.74, '#3a3f69');
  ovale(r * 1.55, 0, 0.5, '#4a4f7d');
  ovale(0, 0, 1.14, '#5d6496');
  ovale(0, 0, 1, '#05050b');
  ctx.globalAlpha = 1;
}
