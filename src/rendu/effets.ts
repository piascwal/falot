/**
 * CE QUI BOUGE AUTOUR DU JEU, et que le jeu ignore : la poussière dans la
 * lumière, celle que Falot soulève en courant, la secousse d'un coup, l'iris
 * qui s'ouvre sur un étage.
 *
 * Tout l'état d'ici est du rendu, avec son propre hasard et sa propre horloge :
 * la simulation n'en sait rien, et une partie rejouée reste la même.
 */

import { CASE, D } from '../coeur/dimensions.js';
import { clamp, TAU } from '../coeur/geometrie.js';
import type { Partie, Perso } from '../coeur/types.js';
import type { Ecran } from './ecran.js';
import { poserHalo } from './lueurs.js';
import { poser, rebondir } from './mouvement.js';
import { hasard } from './semis.js';

// ---------------------------------------------------------------------------
// LA POUSSIÈRE EN SUSPENSION
// ---------------------------------------------------------------------------

const GRAINS = 54;

/**
 * Des grains accrochés au monde, dessinés SOUS la nuit : on ne les voit donc
 * que dans la lumière, exactement comme de la vraie poussière dans un rayon.
 */
export function dessinerPoussiere(ecran: Ecran, temps: number): void {
  const { ctx, cam, W, H } = ecran;
  const LW = W + 80;
  const LH = H + 80;
  for (let i = 0; i < GRAINS; i++) {
    const a = hasard(i, 3, 41);
    const b = hasard(i, 7, 43);
    const pres = 0.9 + hasard(i, 11, 47) * 0.5; // les plus proches filent plus vite
    const x = a * LW + Math.sin(temps * 0.4 + i) * 14 + temps * 5 * (b - 0.5);
    const y = b * LH - temps * (4 + a * 7);
    const sx = ((((x - cam.x * pres) % LW) + LW) % LW) - 40;
    const sy = ((((y - cam.y * pres) % LH) + LH) % LH) - 40;
    const eclat = 0.16 + 0.26 * (0.5 + 0.5 * Math.sin(temps * 1.3 + i * 2.1));
    const cote = 1 + pres * 0.9;
    ctx.fillStyle = `rgba(214,228,255,${eclat})`;
    ctx.fillRect(sx, sy, cote, cote);
  }
}

// ---------------------------------------------------------------------------
// LES FOULÉES
// ---------------------------------------------------------------------------

interface Bouffee {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  max: number;
  r: number;
}
const bouffees: Bouffee[] = [];
let resteBouffee = 0;
let avant = 0;

/** Le temps écoulé depuis l'image d'avant, borné : revenir d'une autre
 *  application ne doit pas lancer mille bouffées. */
function pasDeTemps(temps: number): number {
  const dt = clamp(temps - avant, 0, 0.05);
  avant = temps;
  return dt;
}

export function dessinerFoulees(ecran: Ecran, partie: Partie, temps: number): void {
  const dt = pasDeTemps(temps);
  const { ctx, cam } = ecran;
  const j = partie.joueur;
  const v = Math.hypot(j.vx, j.vy);
  if (v > 120 && partie.eclosion > 0.9 && !partie.gele) {
    resteBouffee += dt * (v / 26);
    while (resteBouffee >= 1) {
      resteBouffee--;
      bouffees.push({
        x: j.x + (Math.random() - 0.5) * D.taille * 0.6,
        y: j.y + D.taille * 0.62 + (Math.random() - 0.5) * 5,
        vx: -j.vx * 0.12 + (Math.random() - 0.5) * 26,
        vy: -j.vy * 0.12 - 6 - Math.random() * 10,
        t: 0,
        max: 0.35 + Math.random() * 0.3,
        r: 2.5 + Math.random() * 4,
      });
    }
  }
  for (let i = bouffees.length - 1; i >= 0; i--) {
    const b = bouffees[i];
    b.t += dt;
    if (b.t >= b.max) {
      bouffees.splice(i, 1);
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const k = b.t / b.max;
    ctx.fillStyle = `rgba(170,180,210,${0.2 * (1 - k)})`;
    ctx.beginPath();
    ctx.arc(b.x - cam.x, b.y - cam.y, b.r * (0.6 + poser(k)), 0, TAU);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// LE CLIGNEMENT DE FALOT
// ---------------------------------------------------------------------------

/** Falot clignait des yeux jamais : c'est la première chose qui fait mort. Une
 *  fois toutes les trois ou quatre secondes, parfois deux de suite. */
export function cligne(temps: number): boolean {
  const n = Math.floor(temps / 3.4);
  const t = temps - n * 3.4 - hasard(n, 1, 5) * 2.4;
  return (t > 0 && t < 0.11) || (hasard(n, 2, 5) < 0.3 && t > 0.22 && t < 0.32);
}

// ---------------------------------------------------------------------------
// L'ALERTE D'UN GUET
// ---------------------------------------------------------------------------

const alertes = new WeakMap<Perso, number>();

/** Depuis combien de temps ce Guet est en éveil : son signe saute à l'écran au
 *  lieu d'y être. */
export function eveil(p: Perso, actif: boolean, temps: number): number {
  if (!actif) {
    alertes.delete(p);
    return 0;
  }
  const depuis = alertes.get(p);
  if (depuis === undefined) {
    alertes.set(p, temps);
    return 0;
  }
  return temps - depuis;
}

// ---------------------------------------------------------------------------
// LA SECOUSSE
// ---------------------------------------------------------------------------

let secousse = 0;
let mortsVues = 0;

/** Décale la caméra après un coup. À remettre d'aplomb une fois l'image faite :
 *  c'est `cadrer` qui possède la caméra. */
export function secouer(ecran: Ecran, partie: Partie, temps: number): () => void {
  if (partie.morts > mortsVues) secousse = 1;
  mortsVues = partie.morts;
  if (secousse < 0.02) return () => {};
  const { x, y } = ecran.cam;
  const f = 9 * secousse * secousse;
  ecran.cam.x += Math.sin(temps * 71) * f;
  ecran.cam.y += Math.cos(temps * 57) * f;
  secousse *= 0.9;
  return () => {
    ecran.cam.x = x;
    ecran.cam.y = y;
  };
}

// ---------------------------------------------------------------------------
// L'IRIS
// ---------------------------------------------------------------------------

let scene = '';
let ouvertA = -10;

/** Ce qu'on regarde. Quand ça change, l'image se rouvre depuis le noir. */
function sceneDe(partie: Partie): string {
  if (partie.bilan) return 'bilan';
  if (partie.fin) return 'fin';
  if (partie.puits) return 'puits';
  return `zone${partie.numeroZone}`;
}

/** Rejoue l'ouverture à la prochaine image : le menu vient de se fermer. */
export function rouvrirLIris(): void {
  scene = '';
}

/**
 * L'IRIS : un rond de lumière qui s'ouvre sur Falot, et se referme sur lui
 * quand il s'en va. Le jeu passait d'un étage au bilan, du bilan à la cage, par
 * des coupes franches. Une seule forme sert partout, et c'est celle du jeu : un
 * halo dans le noir.
 */
export function dessinerIris(ecran: Ecran, partie: Partie, temps: number): void {
  const vue = sceneDe(partie);
  if (vue !== scene) {
    scene = vue;
    ouvertA = temps;
  }
  const { ctx, cam, W, H } = ecran;
  let ouvert = poser((temps - ouvertA) / 0.85);
  let x = W / 2;
  let y = H * 0.45;
  const dehors = vue.startsWith('zone');
  if (dehors) {
    x = partie.joueur.x - cam.x;
    y = partie.joueur.y - cam.y;
    const e = partie.envol;
    if (e?.raison === 'seuil') ouvert = 1 - poser((e.t / e.duree - 0.45) / 0.5);
    else if (e) ouvert = 1 - poser((e.t / e.duree - 0.55) / 0.42) * 0.96;
  }
  if (ouvert >= 0.995) return;
  const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 20;
  const r = R * ouvert * ouvert;
  ctx.fillStyle = '#05050a';
  ctx.beginPath();
  ctx.rect(-2, -2, W + 4, H + 4);
  ctx.arc(x, y, r, 0, TAU, true);
  ctx.fill();
  // le bord de l'iris luit, et s'éteint en s'ouvrant
  ctx.strokeStyle = `rgba(143,208,255,${0.4 * (1 - ouvert)})`;
  ctx.lineWidth = 2 + 10 * (1 - ouvert);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// LE SEUIL
// ---------------------------------------------------------------------------

const OR = '#ffe9a8';
let pleines = 0;
let livreeA = -10;

/**
 * LE SEUIL. C'était un anneau de deux traits. C'est maintenant une margelle de
 * pierre creusée d'une niche par lumière demandée : on voit combien il en
 * manque à ce qui reste vide. Quand elles y sont toutes, il s'ouvre pour de
 * bon : un puits de lumière monte.
 */
export function dessinerSeuil(ecran: Ecran, partie: Partie, temps: number): void {
  const { ctx, cam, W, H } = ecran;
  const { sortie, requis, numero } = partie.zone;
  const x = sortie.x - cam.x;
  const y = sortie.y - cam.y;
  const cle = numero * 100 + sortie.lumieres;
  if (cle !== pleines) {
    if (sortie.lumieres > 0) livreeA = temps;
    pleines = cle;
  }
  if (x < -CASE * 3 || y < -CASE * 3 || x > W + CASE * 3 || y > H + CASE * 4) return;
  const ouverte = sortie.lumieres >= requis;
  const part = clamp(sortie.lumieres / requis, 0, 1);
  const choc = 1 - poser((temps - livreeA) / 0.7);
  const R = sortie.r * (1 + choc * 0.14);

  ctx.save();
  ctx.translate(x, y);

  // le fond du puits
  const g = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
  g.addColorStop(0, ouverte ? 'rgba(255,244,206,0.95)' : `rgba(255,214,130,${part * 0.5})`);
  g.addColorStop(0.55, ouverte ? 'rgba(255,206,112,0.55)' : 'rgba(24,18,24,0.9)');
  g.addColorStop(1, 'rgba(8,7,12,0.95)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();

  // la spirale, qui tourne de plus en plus vite à mesure qu'il se remplit
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = temps * (0.5 + part * 1.6) + (i * TAU) / 3;
    ctx.strokeStyle = `rgba(255,233,168,${0.1 + part * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const u = s / 12;
      const rr = R * (0.16 + u * 0.66);
      const b = a + u * 2.4;
      if (s === 0) ctx.moveTo(Math.cos(b) * rr, Math.sin(b) * rr);
      else ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr);
    }
    ctx.stroke();
  }

  // la margelle : un anneau de pierre, son arête claire au-dessus
  ctx.strokeStyle = '#3a3a4a';
  ctx.lineWidth = R * 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.08, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,10,18,0.55)';
  ctx.lineWidth = 1.5;
  const blocs = Math.max(8, requis * 2);
  for (let i = 0; i < blocs; i++) {
    const a = ((i + 0.5) / blocs) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94);
    ctx.lineTo(Math.cos(a) * R * 1.23, Math.sin(a) * R * 1.23);
    ctx.stroke();
  }
  ctx.strokeStyle = ouverte ? 'rgba(255,233,168,0.9)' : 'rgba(170,180,214,0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.23, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.93, 0, TAU);
  ctx.stroke();

  // les niches, et les lumières qui s'y tiennent
  for (let i = 0; i < requis; i++) {
    const a = -Math.PI / 2 + (i / requis) * TAU;
    const nx = Math.cos(a) * R * 1.08;
    const ny = Math.sin(a) * R * 1.08;
    ctx.fillStyle = '#101018';
    ctx.beginPath();
    ctx.arc(nx, ny, 5.5, 0, TAU);
    ctx.fill();
    if (i >= sortie.lumieres) continue;
    const neuve = i === sortie.lumieres - 1 ? rebondir((temps - livreeA) / 0.5) : 1;
    poserHalo(ctx, nx, ny, (17 + Math.sin(temps * 3 + i) * 2) * neuve, OR, 0.9);
    ctx.fillStyle = '#fff8e2';
    ctx.beginPath();
    ctx.arc(nx, ny, 3.6 * Math.max(0, neuve), 0, TAU);
    ctx.fill();
  }

  if (ouverte) {
    // LA COLONNE : de la lumière qui monte, et des poussières prises dedans
    ctx.globalCompositeOperation = 'lighter';
    const haut = CASE * 2.6;
    const col = ctx.createLinearGradient(0, 0, 0, -haut);
    col.addColorStop(0, `rgba(255,226,150,${0.4 + Math.sin(temps * 2.6) * 0.06})`);
    col.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-R * 0.82, 0);
    ctx.lineTo(-R * 1.1, -haut);
    ctx.lineTo(R * 1.1, -haut);
    ctx.lineTo(R * 0.82, 0);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const u = (temps * (0.24 + hasard(i, 1, 9) * 0.2) + hasard(i, 2, 9)) % 1;
      const px = (hasard(i, 3, 9) - 0.5) * R * 1.6 + Math.sin(temps * 2 + i) * 4;
      poserHalo(ctx, px, -u * haut, 6, OR, (1 - u) * 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // une lumière vient d'entrer : l'onde qui le dit
  if (choc > 0.01) {
    ctx.strokeStyle = `rgba(255,233,168,${choc * 0.8})`;
    ctx.lineWidth = 1 + choc * 5;
    ctx.beginPath();
    ctx.arc(0, 0, R * (1.2 + (1 - choc) * 1.9), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
