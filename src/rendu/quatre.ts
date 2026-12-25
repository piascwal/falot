/**
 * LES QUATRE SCÈNES DE LA FIN.
 *
 * Une veilleuse, une bougie, un lampadaire, un phare. Elles ont été peintes en
 * rectangles, puis découpées dans une planche de pixel art : un couple en
 * gilet, un monsieur en imperméable, une lanterne à gaz. C'était un autre
 * siècle et un autre jeu. Elles sont redessinées ici, au trait net, avec la
 * forme de Falot : des têtes en carrés arrondis, deux yeux, presque rien de
 * plus. Et ce sont des gens d'aujourd'hui.
 *
 * CHAQUE SCÈNE SE PEINT EN DEUX NUANCIERS : éteinte et allumée. Une chambre
 * dans le noir n'est pas une chambre jaune atténuée, c'est une chambre bleue.
 * La lumière ne s'ajoute pas par-dessus : elle RÉVÈLE la seconde à travers la
 * première, dans la forme que lui donne sa source (voir `masque`, et
 * `dessinerScene` dans `fin.ts`).
 *
 * CE QUI EST CUIT, CE QUI VIT. Le décor et la version éteinte sont peints une
 * fois par taille d'écran. Les gens, eux, sont redessinés à chaque image : ils
 * respirent, ils clignent des yeux, le chien remue la queue.
 */

import { TAU } from '../coeur/geometrie.js';

/** Le cadre d'une scène, en unités de dessin. `dessinerScene` le cadre en
 *  « cover » : un téléphone droit n'en montre que x 34..126, un écran large que
 *  y 51..141. Ce qui porte le sens tient dans les deux. */
export const LARGE = 160;
export const HAUT = 192;

/**
 * Où brûle la lumière de chaque scène. Une seule source de vérité : la scène
 * peint sa lampe là, le masque s'ouvre là, et le fil de la lumière s'y rend.
 */
export const FOYER: readonly (readonly [number, number])[] = [
  [108, 122], // la veilleuse, sur la table de nuit
  [80, 86], // la flamme de la bougie, entre eux deux
  [59, 62], // la tête du lampadaire
  [50, 60], // la lanterne du phare
];

/**
 * LE VOLUME DE LUMIÈRE — la colonne d'un lampadaire, le trait d'un phare : la
 * lumière qu'on voit dans l'air parce qu'il y a de la pluie ou des embruns. Une
 * bougie n'en a pas : elle fait une bulle, et la bulle, c'est le masque.
 */
export const VOLUME: readonly (readonly [number, number, number, number, number] | null)[] =
  [
    null,
    null,
    [59, 64, Math.PI / 2, 112, 0.62], // x, y, angle, portée, demi-ouverture
    [50, 60, 0.5, 170, 0.2],
  ];

/** Le phare balaie, et passe sur la barque : c'est là qu'il y a quelqu'un. */
export const balayage = (temps: number): number => Math.sin(temps * 0.9) * 0.42;

// ---------------------------------------------------------------------------
// LE PINCEAU
// ---------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;

/** La nuit d'une couleur : tout glisse vers le même bleu très sombre, en
 *  gardant un peu plus de ce qui est déjà clair. */
function eteindre(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const v = (n >> 8) & 255;
  const b = n & 255;
  const k = 0.1 + ((r + v + b) / 765) * 0.17;
  const f = (x: number, vers: number) => Math.round(x * k + vers * (1 - k));
  return `rgb(${f(r, 15)},${f(v, 21)},${f(b, 45)})`;
}

const chemins = new Map<string, Path2D>();
function chemin(d: string): Path2D {
  let p = chemins.get(d);
  if (!p) {
    p = new Path2D(d);
    chemins.set(d, p);
  }
  return p;
}

/** De quoi peindre une scène dans l'un ou l'autre nuancier, sans que le dessin
 *  ait à savoir lequel. */
class Pinceau {
  private readonly nuits = new Map<string, string>();
  constructor(
    readonly c: Ctx,
    readonly jour: boolean,
  ) {}

  t(hex: string): string {
    if (this.jour) return hex;
    let v = this.nuits.get(hex);
    if (!v) {
      v = eteindre(hex);
      this.nuits.set(hex, v);
    }
    return v;
  }
  bloc(x: number, y: number, l: number, h: number, r: number, couleur: string): void {
    const { c } = this;
    c.fillStyle = this.t(couleur);
    c.beginPath();
    c.roundRect(x, y, l, h, r);
    c.fill();
  }
  rond(x: number, y: number, rx: number, ry: number, couleur: string, a = 0): void {
    const { c } = this;
    c.fillStyle = this.t(couleur);
    c.beginPath();
    c.ellipse(x, y, rx, ry, a, 0, TAU);
    c.fill();
  }
  forme(d: string, couleur: string): void {
    this.c.fillStyle = this.t(couleur);
    this.c.fill(chemin(d));
  }
  trait(d: string, couleur: string, l: number): void {
    const { c } = this;
    c.strokeStyle = this.t(couleur);
    c.lineWidth = l;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke(chemin(d));
  }
  /** Le liseré chaud du côté de la lampe. Rien, la nuit. */
  lisere(d: string, l = 1.1, a = 0.8): void {
    if (!this.jour) return;
    const { c } = this;
    c.globalAlpha = a;
    this.trait(d, '#ffe3ae', l);
    c.globalAlpha = 1;
  }
}

/** Le regard : deux yeux et un sourire, la géométrie de Falot. `vx`, `vy` disent
 *  où il regarde ; `ferme` ferme les paupières. */
function visage(
  p: Pinceau,
  x: number,
  y: number,
  vx: number,
  vy: number,
  ferme: boolean,
  joue: string,
  e = 1,
): void {
  const { c } = p;
  const encre = '#2a1a22';
  for (const cote of [-1, 1]) {
    const ox = x + cote * 4.3 * e + vx * 1.6;
    if (ferme) {
      c.strokeStyle = p.t(encre);
      c.lineWidth = 0.95 * e;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(ox, y - 0.7 * e, 1.6 * e, 0.4, Math.PI - 0.4);
      c.stroke();
    } else {
      p.rond(ox, y, 1.35 * e, 1.8 * e, encre);
      if (p.jour)
        p.rond(ox + 0.45 * e + vx * 0.3, y - 0.7 * e, 0.5 * e, 0.6 * e, '#ffffff');
    }
    c.globalAlpha = 0.5;
    p.rond(ox + cote * 2 * e, y + 3.4 * e, 1.9 * e, 1.1 * e, joue);
    c.globalAlpha = 1;
  }
  c.strokeStyle = p.t(encre);
  c.lineWidth = 0.95 * e;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x + vx * 2.2, y + 2.2 * e + vy, 1.9 * e, 0.35, Math.PI - 0.35);
  c.stroke();
}

/** Chacun cligne à son heure. */
const paupieres = (temps: number, i: number): boolean => (temps + i * 1.37) % 3.7 < 0.13;

// ---------------------------------------------------------------------------
// 1. LA CHAMBRE — un enfant, son lapin, et une veilleuse qui ressemble à Falot
// ---------------------------------------------------------------------------

function chambreDecor(p: Pinceau): void {
  const { c } = p;
  p.bloc(0, 0, LARGE, HAUT, 0, '#7a5a78');
  // le papier peint : de larges bandes, à peine
  for (let x = 4; x < LARGE; x += 22) p.bloc(x, 0, 11, 152, 0, '#815f7e');
  // la fenêtre, et la lune dedans
  p.bloc(82, 14, 44, 56, 6, '#f0d9bd');
  p.bloc(85.5, 17.5, 37, 49, 3.5, '#27305c');
  p.rond(111, 32, 7.5, 7.5, '#f3ecd2');
  p.rond(114, 30, 6.8, 6.8, '#27305c');
  for (const [x, y] of [
    [92, 26],
    [99, 40],
    [91, 52],
    [116, 54],
    [106, 58],
  ])
    p.rond(x, y, 0.8, 0.8, '#e9ecff');
  p.bloc(103, 17.5, 2, 49, 0, '#f0d9bd');
  p.bloc(85.5, 41, 37, 2, 0, '#f0d9bd');
  p.forme('M78 10h13c1 22-3 43-13 62z', '#e58f79');
  p.forme('M130 10h-12c-1 22 3 43 12 62z', '#e58f79');
  p.trait('M75 10h58', '#5a3d4f', 2.4);
  // les dessins punaisés au mur
  c.save();
  c.translate(47, 38);
  c.rotate(-0.07);
  p.bloc(-9, -8, 18, 21, 1.5, '#fbf1de');
  p.bloc(-4.5, -3, 9, 8.5, 3, '#8fd0ff');
  p.rond(-1.8, 0.8, 0.8, 0.8, '#2a1a22');
  p.rond(1.8, 0.8, 0.8, 0.8, '#2a1a22');
  c.restore();
  c.save();
  c.translate(66, 30);
  c.rotate(0.1);
  p.bloc(-7, -7, 14, 15, 1.5, '#fbf1de');
  p.trait('M0-3v7M-3.5 0.5h7M-2.5-2l5 5M2.5-2l-5 5', '#f2a13d', 1.2);
  c.restore();
  // la guirlande de fanions
  p.trait('M0 12Q40 26 78 8', '#5a3d4f', 0.9);
  for (const [i, x] of [10, 25, 40, 55, 68].entries()) {
    const y = 12 + 24 * (x / 78) * (1 - x / 78) * 1.15 - x * 0.05;
    c.save();
    c.translate(x, y);
    p.forme('M-4 0h8L0 8z', ['#ffc66e', '#8fd0ff', '#a8f0c8'][i % 3]);
    c.restore();
  }
  // le plancher, le tapis
  p.bloc(0, 152, LARGE, 40, 0, '#a9704f');
  for (const y of [161, 172, 184]) p.bloc(0, y, LARGE, 0.9, 0, '#8f5a40');
  p.bloc(0, 148, LARGE, 4.5, 0, '#f0d9bd');
  p.rond(80, 174, 54, 9, '#e9b46f');
  p.rond(80, 174, 43, 6.6, '#f4cf95');
  // la table de nuit
  p.bloc(97, 134, 26, 4.5, 2, '#e2a86c');
  p.bloc(99, 138, 22, 22, 2, '#c98d57');
  p.bloc(102, 142, 16, 7, 1.5, '#b87b49');
  p.rond(110, 145.5, 1.2, 1.2, '#ffe3ae');
  p.bloc(100, 160, 2.6, 6, 1, '#9c6539');
  p.bloc(117, 160, 2.6, 6, 1, '#9c6539');
  // un livre ouvert à cheval sur le bord
  p.bloc(114, 131, 9, 3, 1, '#5fb3a5');
  // le lit, sa tête
  p.bloc(16, 88, 9, 74, 4, '#d9975c');
  p.bloc(18, 130, 76, 24, 6, '#c98d57');
  p.bloc(24, 154, 5, 11, 2, '#9c6539');
  p.bloc(83, 154, 5, 11, 2, '#9c6539');
  p.bloc(22, 122, 70, 16, 7, '#fbf1de');
  p.bloc(23, 100, 30, 27, 9, '#ffffff'); // l'oreiller, dressé
  p.bloc(26, 103, 24, 21, 7, '#ece6f2');
}

function chambreVie(p: Pinceau, temps: number): void {
  const { c } = p;
  const s = Math.sin(temps * 1.5);
  c.save();
  c.translate(0, s * 0.45);
  // le corps, en pyjama à étoiles
  p.forme('M41 132c-1-15 5-24 16-24s18 9 17 24z', '#6aa7d8');
  for (const [x, y] of [
    [50, 121],
    [58, 115],
    [66, 124],
    [55, 128],
  ])
    p.rond(x, y, 1.1, 1.1, '#ffe9a8');
  // les cheveux derrière, la tête, l'oreille
  p.bloc(43.5, 79, 29, 27, 12, '#3b2330');
  p.rond(44.5, 97, 2.6, 3.2, '#c98a66');
  p.bloc(45, 84, 26, 25, 9.5, '#dda07a');
  // la mèche en bataille
  p.forme(
    'M43.5 95c-2-13 5-19.5 15-19.5 9 0 15.5 5 14.5 15-4-1-6-4-7-6-2 4-6 6-10 6 1-1.5 1.5-3 1.5-4.5-3 5-8 7-10.5 6.5-1 0-2 1-3.5 2.5z',
    '#3b2330',
  );
  p.trait('M56 76c-1-4 1-6 4-6.5M61 76c1-3 3-4 5-3.5', '#3b2330', 1.7);
  visage(p, 60, 97.5, 0.9, 0.2, paupieres(temps, 0), '#e8705c');
  p.lisere('M70.8 90c.7 4 .5 10-2 14.5-1.5 2.5-4 4-7 4.3');
  c.restore();
  // le lapin, serré contre lui
  c.save();
  c.translate(76, 118 + s * 0.35);
  c.rotate(0.12);
  p.bloc(-5.5, -21, 4, 14, 2, '#f7ede6');
  p.bloc(1.5, -20, 4, 13, 2, '#f7ede6');
  p.bloc(-4.5, -18, 2, 9, 1, '#f2b7ab');
  p.bloc(-7, -10, 14.5, 12.5, 5, '#f7ede6');
  p.bloc(-6, 0, 12.5, 13, 5, '#f7ede6');
  p.rond(-2.2, -4.2, 0.9, 1.1, '#2a1a22');
  p.rond(3.2, -4.2, 0.9, 1.1, '#2a1a22');
  p.rond(0.5, -1.7, 1, 0.7, '#e8705c');
  p.lisere('M7-7c1 5 .2 8-.8 9.5', 1, 0.8);
  c.restore();
  // le bras qui le tient
  p.trait(`M62 ${116 + s * 0.4}q7 9 13 6`, '#5b97c9', 7);
  p.rond(75.5, 121.5 + s * 0.35, 3, 2.7, '#dda07a');
  // la couette, en gros plis
  p.forme(
    'M24 134c2-7 14-9 26-7 13 2 24-2 34 1 8 2.5 10 9 10 15v12c-20 5-50 5-70 0z',
    '#f2a13d',
  );
  p.forme(
    'M24 134c2-7 14-9 26-7 13 2 24-2 34 1 4 1.3 6.5 3.5 8 6-20-4-46 2-68 4z',
    '#ffcf87',
  );
  p.trait('M44 139c1 6 0 12-2 17M66 138c2 6 2 12 1 18', '#d98a2c', 1.1);
  p.lisere('M86 129.5c6 2.5 8 8 8 14', 1.2, 0.7);
}

/** La veilleuse : une petite lampe carrée, deux yeux. On sait qui c'est. */
function veilleuse(p: Pinceau, k: number, temps: number): void {
  const { c } = p;
  const e = 1 + Math.sin(temps * 2.1) * 0.02 * k;
  c.save();
  c.translate(108, 134);
  c.scale(e, e);
  p.bloc(-6, -3, 12, 3.5, 1.5, '#8a5a3a');
  p.bloc(-9, -21, 18, 18.5, 6, k > 0.02 ? '#fff0c4' : '#cfd6ea');
  if (k > 0.02) {
    c.globalAlpha = k;
    p.bloc(-7.5, -19.5, 15, 15.5, 5, '#fffaf0');
    c.globalAlpha = 1;
  }
  p.rond(-3.2, -13, 1.1, 1.5, '#6a4212');
  p.rond(3.2, -13, 1.1, 1.5, '#6a4212');
  p.trait('M-1.7-9.2q1.7 1.5 3.4 0', '#6a4212', 0.9);
  c.restore();
}

// ---------------------------------------------------------------------------
// 2. LE REPAS — deux amis, une panne de courant, des nouilles et une bougie
// ---------------------------------------------------------------------------

function repasDecor(p: Pinceau): void {
  const { c } = p;
  p.bloc(0, 0, LARGE, HAUT, 0, '#3f6f70');
  p.bloc(0, 118, LARGE, 38, 0, '#365f62');
  // la fenêtre sur la ville
  p.bloc(48, 12, 64, 50, 5, '#e9dcc4');
  p.bloc(51.5, 15.5, 57, 43, 3, '#28315a');
  for (const [x, y, l, h] of [
    [53, 40, 9, 19],
    [63, 32, 8, 27],
    [72, 44, 10, 15],
    [83, 36, 9, 23],
    [93, 27, 7, 32],
    [101, 42, 7, 17],
  ])
    p.bloc(x, y, l, h, 0.5, '#1c2345');
  for (const [x, y] of [
    [65, 36],
    [68, 42],
    [86, 41],
    [95, 32],
    [96, 40],
    [56, 45],
  ])
    p.bloc(x, y, 1.8, 2.4, 0.3, '#ffcf87');
  p.bloc(79, 15.5, 2, 43, 0, '#e9dcc4');
  p.bloc(45, 60, 70, 4, 1.5, '#f5ead6');
  // la plante sur l'appui
  p.bloc(98, 53, 9, 7.5, 1.5, '#d9775c');
  p.trait('M102 53c-1-6-5-8-7-8M103 53c0-7 1-10 3-13M103.5 53c1-5 5-6 7-5', '#6fbf7f', 2.4);
  // l'étagère et ses bocaux
  for (const x of [22, 122]) {
    p.bloc(x - 6, 66, 24, 2.6, 1, '#d9a468');
    p.bloc(x - 3, 56, 7, 10, 2, '#f2c078');
    p.bloc(x + 6, 58, 6, 8, 2, '#e58f79');
  }
  // l'ampoule au plafond : éteinte, c'est la panne
  p.trait('M80-2v7', '#22383d', 1.2);
  p.bloc(72, 3, 16, 7, 3.5, '#22383d');
  p.bloc(0, 156, LARGE, 36, 0, '#8a5b45');
  for (const y of [166, 178]) p.bloc(0, y, LARGE, 0.9, 0, '#754a38');
  c.globalAlpha = 0.4;
  p.rond(80, 166, 54, 6, '#4a2c28');
  c.globalAlpha = 1;
}

/** Quelqu'un attablé, tourné vers la droite. L'autre est son miroir. */
function convive(
  p: Pinceau,
  temps: number,
  i: number,
  tenue: string,
  ombre: string,
  peau: string,
  cheveux: (s: number) => void,
  joue: string,
): void {
  const { c } = p;
  const s = Math.sin(temps * 1.6 + i * 1.9);
  // la chaise
  p.bloc(19, 116, 4.5, 48, 2, '#5b3a35');
  p.bloc(19, 138, 27, 4.5, 2, '#5b3a35');
  p.bloc(41, 140, 4, 24, 2, '#5b3a35');
  // les jambes
  p.trait('M34 137h17l2 24', '#2f3a5c', 9);
  p.bloc(48, 160, 13, 5.5, 2.7, '#f5ead6');
  c.save();
  c.translate(0, s * 0.4);
  p.forme('M24 139c-3-17 1-31 14-32 12-.5 17 9 16 32z', tenue);
  p.forme('M24 139c-3-17 1-31 14-32-6 8-6 20-5 32z', ombre);
  c.save();
  c.translate(41, 91);
  c.rotate(0.05 + s * 0.018);
  cheveux(s);
  c.restore();
  // la tête est dessinée dans `cheveux`, entre ce qui passe derrière et devant
  c.save();
  c.translate(41, 91);
  c.rotate(0.05 + s * 0.018);
  visage(p, 3.2, 2, 0.9, 0.2, paupieres(temps, i + 1), joue);
  c.restore();
  // le bras, accoudé
  p.trait('M38 117q3 13 11 12l10-4', ombre, 7.5);
  p.rond(60, 124.5, 3.3, 3, peau);
  c.restore();
}

function repasVie(p: Pinceau, temps: number): void {
  const { c } = p;
  const chevelus: ((s: number) => void)[] = [
    // des boucles en boule, un casque autour du cou
    () => {
      for (const [x, y, r] of [
        [-9, -6, 8],
        [-4, -13, 8.5],
        [5, -14, 8],
        [11, -8, 6.5],
        [-10, 3, 6.5],
      ])
        p.rond(x, y, r, r, '#2b1a24');
      p.bloc(-11, -11, 25, 25, 9.5, '#a86a4a');
      for (const [x, y, r] of [
        [-8, -10, 5],
        [-1, -12.5, 5.5],
        [7, -12, 5],
        [12, -9, 3.5],
      ])
        p.rond(x, y, r, r, '#2b1a24');
      p.trait('M-9 14q9 6 19 0', '#f5ead6', 3.2);
      p.lisere('M13.8-3c.6 5 .2 11-3 15');
    },
    // un chignon haut, une frange, des lunettes rondes
    () => {
      p.rond(-3, -19, 6.5, 6, '#e07b4a');
      p.bloc(-13, -14, 27, 28, 12, '#e07b4a');
      p.bloc(-10, -11, 24, 25, 9.5, '#f3c6a5');
      p.forme(
        'M-12 0c-2-10 4-16 13-16 8 0 14 4 13.5 11-5 0-8-2-10-4-3 4-8 5-11 5-2 0-3.5 1.5-5.5 4z',
        '#e07b4a',
      );
      p.lisere('M13.8-3c.6 5 .2 11-3 15');
    },
  ];
  convive(p, temps, 0, '#ffc66e', '#e39a3c', '#a86a4a', chevelus[0], '#c94f3f');
  c.save();
  c.translate(LARGE, 0);
  c.scale(-1, 1);
  convive(p, temps, 1, '#8ec7b0', '#62a08c', '#f3c6a5', chevelus[1], '#ee7f6a');
  // les lunettes, par-dessus le visage
  c.save();
  c.translate(41, 91 + Math.sin(temps * 1.6 + 1.9) * 0.4);
  c.rotate(0.05);
  p.trait(
    'M-2.9 2a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0-6.6 0M5.7 2a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0-6.6 0M3.7 1.5h2',
    '#4a2c38',
    0.85,
  );
  c.restore();
  c.restore();
  // la table, par-dessus leurs genoux
  p.bloc(36, 126, 88, 5.5, 2.7, '#e9b77c');
  p.bloc(38, 131, 84, 2.2, 1, '#b87b49');
  p.bloc(76, 131, 8, 30, 1, '#a86d42');
  p.bloc(64, 160, 32, 5, 2.5, '#8f5a38');
  // deux boîtes de nouilles, et leur vapeur
  for (const [x, sens] of [
    [61, 1],
    [99, -1],
  ]) {
    c.save();
    c.translate(x, 126);
    c.scale(sens, 1);
    p.forme('M-7-9.5h14l-2 9.5h-10z', '#f7ede0');
    p.forme('M-7-9.5h14l-.5 2.6h-13z', '#e8705c');
    p.trait('M-5-10q2-3 4-.5t4-.5', '#ffdf9a', 1.7);
    p.trait('M1-10l7-11M3-10l7.5-10', '#7a4a34', 0.9);
    c.restore();
    if (!p.jour) continue;
    c.globalAlpha = 0.22;
    for (let v = 0; v < 2; v++) {
      const u = (temps * 0.35 + v * 0.5 + (sens > 0 ? 0 : 0.25)) % 1;
      c.globalAlpha = 0.26 * Math.sin(u * Math.PI);
      p.rond(
        x + Math.sin(u * 5 + v) * 2.5,
        113 - u * 17,
        2 + u * 2.5,
        2.5 + u * 3,
        '#ffffff',
      );
    }
    c.globalAlpha = 1;
  }
}

function bougie(p: Pinceau, k: number, temps: number): void {
  const { c } = p;
  p.bloc(72, 122.5, 16, 3.7, 1.8, '#5fb3a5');
  p.bloc(76.2, 97, 7.6, 27, 2, '#fff4e0');
  p.forme('M76.2 101q1.5 6 0 9zM83.8 99q-2 8-1 13l1 0z', '#f0d9bd');
  p.trait('M80 97v-3', '#3a2a2a', 0.9);
  if (k <= 0.02) return;
  const v = Math.sin(temps * 7) * 0.7 + Math.sin(temps * 11.3) * 0.4;
  c.save();
  c.translate(80, 95.5);
  c.scale(k, k);
  c.fillStyle = '#ffb347';
  c.beginPath();
  c.moveTo(-3.7, -3);
  c.quadraticCurveTo(-3.4, -9, v, -16);
  c.quadraticCurveTo(3.7, -9, 3.7, -3);
  c.quadraticCurveTo(0, 2.5, -3.7, -3);
  c.fill();
  c.fillStyle = '#fff6d6';
  c.beginPath();
  c.moveTo(-1.9, -2.5);
  c.quadraticCurveTo(-1.6, -6, v * 0.5, -10);
  c.quadraticCurveTo(1.9, -6, 1.9, -2.5);
  c.quadraticCurveTo(0, 0.8, -1.9, -2.5);
  c.fill();
  c.restore();
}

// ---------------------------------------------------------------------------
// 3. LA RUE — la dernière promenade du chien, sous la pluie
// ---------------------------------------------------------------------------

function rueDecor(p: Pinceau): void {
  const { c } = p;
  p.bloc(0, 0, LARGE, HAUT, 0, '#2c3a63');
  // les façades, deux plans
  for (const [x, y, l] of [
    [-4, 34, 34],
    [34, 18, 26],
    [64, 40, 34],
    [102, 24, 28],
    [134, 44, 30],
  ])
    p.bloc(x, y, l, 130, 1, '#34447a');
  for (let i = 0; i < 20; i++) {
    const x = 5 + (i % 7) * 22 + ((i * 7) % 5);
    const y = 50 + Math.floor(i / 7) * 21;
    p.bloc(x, y, 6, 8.5, 1, i % 3 === 0 ? '#ffcf87' : '#2a3866');
  }
  // l'épicerie du coin, rideau baissé et store
  p.bloc(82, 96, 82, 58, 2, '#4a4f7d');
  p.bloc(88, 112, 34, 40, 2, '#3a3f69');
  for (let y = 116; y < 150; y += 5) p.bloc(88, y, 34, 1, 0, '#4d5385');
  p.bloc(128, 112, 32, 42, 2, '#5d6496');
  for (let i = 0; i < 9; i++)
    p.forme(`M${82 + i * 9} 98h9v8a4.5 4.5 0 0 1-9 0z`, i % 2 ? '#f5ead6' : '#e8705c');
  p.bloc(80, 94, 84, 5, 1.5, '#e8705c');
  // le trottoir mouillé, la bordure, la chaussée
  p.bloc(0, 152, LARGE, 22, 0, '#6b7396');
  for (let x = -6; x < LARGE; x += 21) p.bloc(x, 152, 0.9, 20, 0, '#59607f');
  p.bloc(0, 172, LARGE, 4, 0, '#8d95b6');
  p.bloc(0, 176, LARGE, 16, 0, '#3a4060');
  c.globalAlpha = 0.5;
  p.rond(70, 164, 26, 3.6, '#ffd993'); // la flaque, qui rend la lumière
  p.rond(112, 184, 24, 3, '#6b7bb0');
  c.globalAlpha = 1;
  // le lampadaire : un mât fin, une crosse, une tête ronde
  p.bloc(41, 146, 9, 11, 2, '#232a47');
  p.trait('M45.5 150V66q0-13 13.5-13', '#232a47', 3.4);
  p.trait('M45 146V68', '#46507a', 0.9);
}

function rueVie(p: Pinceau, temps: number): void {
  const { c } = p;
  const s = Math.sin(temps * 1.8);
  // LE CHIEN, assis, qui attend que ça passe
  c.save();
  c.translate(60, 158);
  c.save();
  c.translate(-8, -5);
  c.rotate(Math.sin(temps * 9) * 0.32 - 0.5);
  p.trait('M0 0q-6-2-6-8', '#e39a4e', 4);
  c.restore();
  p.forme('M-9 0c-1-9 3-17 10-17s8 8 7 17z', '#e9a558');
  p.forme('M1-14c5 1 6 7 5 14h-5z', '#fbe9cf');
  p.bloc(2, -5, 3.6, 6, 1.7, '#fbe9cf');
  p.bloc(-9.5, -3, 10, 4, 2, '#e39a4e');
  c.translate(3, -20);
  c.rotate(Math.sin(temps * 0.8) * 0.09);
  p.forme('M-7-4l-.5-8 6 4zM7-4l.5-8-6 4z', '#c9803a');
  p.bloc(-7.5, -7.5, 15, 13, 5.5, '#e9a558');
  p.bloc(-3.5, -1, 9, 6.5, 3, '#fbe9cf');
  p.rond(1.2, 0.2, 1.3, 1, '#2a1a22');
  if (paupieres(temps, 4)) p.trait('M-4.5-2h2M3.5-2h2', '#2a1a22', 0.9);
  else {
    p.rond(-3.2, -2.2, 0.95, 1.2, '#2a1a22');
    p.rond(4.2, -2.2, 0.95, 1.2, '#2a1a22');
  }
  p.trait('M-.5 2.8q1.7 1.5 3.2 0', '#2a1a22', 0.8);
  c.restore();
  p.trait('M61 146q0-2 6-1', '#e8705c', 2.6); // le collier
  p.trait('M66 146q9 9 16-15', '#e8705c', 1); // la laisse

  // LA PROMENEUSE : ciré jaune trop grand, baskets, parapluie transparent
  c.save();
  c.translate(91, 0);
  p.bloc(-7, 143, 6, 14, 2, '#36406b');
  p.bloc(2, 143, 6, 14, 2, '#36406b');
  p.bloc(-10, 154, 10.5, 5.5, 2.7, '#f5f0ea');
  p.bloc(0, 154, 10.5, 5.5, 2.7, '#f5f0ea');
  p.bloc(-10, 158, 21, 1.6, 0.8, '#e8705c');
  c.translate(0, s * 0.35);
  p.forme('M-12 147c-1-20 2-34 12-34s13 14 12 34q-12 4-24 0z', '#ffc93f');
  p.forme('M3 113c7 2 10 15 9 34q-4 1.5-8 2 2-20-1-36z', '#e5a51e');
  p.trait('M0 118v29', '#e5a51e', 1);
  p.rond(-2.5, 126, 1, 1, '#a86f0a');
  p.rond(-2.5, 134, 1, 1, '#a86f0a');
  // la capuche, le visage, la frange noire
  p.bloc(-15, 85, 30, 31, 13, '#ffc93f');
  p.bloc(-12.5, 89, 24, 25, 10, '#e5a51e');
  p.bloc(-12, 90, 23, 23, 9, '#f0bd96');
  p.forme(
    'M-12.5 101c-1-9 4-12.5 12-12.5s12.5 3.5 11.5 12.5c-2-3-3-5-3.5-6.5-5 2-14 2-17 0-.5 2.5-1 4.5-3 6.5z',
    '#23202f',
  );
  visage(p, -2.5, 103, -0.6, 0.1, paupieres(temps, 5), '#ee7f6a');
  p.lisere('M-14.6 96c1-6 5-10.5 12-11', 1.3, 0.9);
  // le bras, et le parapluie qui penche un peu avec le vent
  p.trait('M-9 122q-5 5 0 9l9-3', '#f0b52c', 6.5);
  c.translate(3, 126);
  c.rotate(0.07 + Math.sin(temps * 1.1) * 0.025);
  p.trait('M0 4V-54', '#e9edf8', 1.3);
  p.rond(0, 0, 3.2, 3, '#f0bd96');
  c.globalAlpha = 0.34;
  p.forme(
    'M-33-37c2-19 17-26 33-26s31 7 33 26q-5.5-4-11 0-5.5-4-11 0-5.5-4-11 0-5.5-4-11 0-5.5-4-11 0-5.5-4-11 0z',
    '#cfe6ff',
  );
  c.globalAlpha = 1;
  p.trait(
    'M-33-37c2-19 17-26 33-26s31 7 33 26M0-63c-7 5-11 15-11 26M0-63c7 5 11 15 11 26M0-63v-3.5',
    '#eef6ff',
    1,
  );
  p.lisere('M-31-43c4-13 16-19 29-19.5', 1.6, 0.95);
  c.restore();
}

function lampadaire(p: Pinceau, k: number): void {
  p.bloc(51, 52, 17, 5.5, 2.7, '#232a47');
  p.bloc(53, 57, 13, 7, 3.5, k > 0.02 ? '#fff0c4' : '#aeb9dd');
}

// ---------------------------------------------------------------------------
// 4. LE LARGE — une barque, quelqu'un dedans, et le trait qui passe
// ---------------------------------------------------------------------------

function largeDecor(p: Pinceau): void {
  const { c } = p;
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, p.t('#22305f'));
  g.addColorStop(1, p.t('#55629a'));
  c.fillStyle = g;
  c.fillRect(0, 0, LARGE, HAUT);
  for (let i = 0; i < 34; i++)
    p.rond(
      (i * 47) % LARGE,
      (i * 29) % 92,
      0.45 + (i % 3) * 0.22,
      0.45 + (i % 3) * 0.22,
      '#e9ecff',
    );
  // des nuages bas, et la terre au loin
  for (const [x, y, l] of [
    [78, 88, 46],
    [104, 96, 60],
    [20, 100, 40],
  ])
    p.bloc(x, y, l, 7, 3.5, '#6673a8');
  p.forme('M96 122q12-9 26-6t42-7v14H96z', '#3a4678');
  p.bloc(0, 120, LARGE, 72, 0, '#2f5f86');
}

function vagues(
  p: Pinceau,
  temps: number,
  y: number,
  a: number,
  couleur: string,
  v: number,
): void {
  const { c } = p;
  c.fillStyle = p.t(couleur);
  c.beginPath();
  c.moveTo(0, HAUT);
  for (let x = 0; x <= LARGE; x += 5)
    c.lineTo(
      x,
      y +
        Math.sin(x * 0.085 + temps * v) * a +
        Math.sin(x * 0.2 - temps * v * 0.7) * a * 0.4,
    );
  c.lineTo(LARGE, HAUT);
  c.fill();
}

function largeVie(p: Pinceau, temps: number): void {
  const { c } = p;
  vagues(p, temps, 126, 1.1, '#356a93', 0.9);
  vagues(p, temps, 133, 1.6, '#3f7ba4', -1.1);

  // LE PHARE, sur son rocher
  p.forme('M10 156c1-18 10-29 24-31 14-2 28 1 35 11 6 8 8 14 9 20z', '#59607f');
  p.forme('M10 156c1-18 10-29 24-31-4 10-9 14-10 31z', '#737b9c');
  p.forme('M56 156c1-9 5-14 13-20 6 8 8 14 9 20z', '#474d6b');
  p.forme('M39.5 128L43 72h14l3.5 56z', '#fbf1e6');
  p.forme('M42.2 85h15.6l.9 13.5H41.3zM40.5 112h19l.8 13H39.7z', '#e8604f');
  c.globalAlpha = 0.16;
  p.forme('M39.5 128L43 72h4l-1.5 56z', '#1a2040');
  c.globalAlpha = 1;
  p.bloc(47, 117, 6.5, 11, 3.2, '#4a2c38');
  p.bloc(48, 100, 4.5, 6, 2.2, '#33406e');
  p.bloc(40, 69, 20, 3.6, 1.8, '#333c62');
  p.trait('M41 69v-5.5h18v5.5', '#333c62', 0.9);

  // LA BARQUE, qui prend la houle, et celle qui rentre
  const h = Math.sin(temps * 1.25);
  c.save();
  c.translate(101, 131 + h * 1.8);
  c.rotate(Math.sin(temps * 1.25 + 0.9) * 0.055);
  // un bonnet, un gilet de sauvetage, un bras levé vers le phare
  p.forme('M-9 6c-1-12 2-20 9.5-20S11-6 10 6z', '#36507f');
  p.forme('M-7.5 5c-.5-10 1-17 8-17s9 7 8.5 17z', '#ff8a4c');
  p.trait('M.5-12V5', '#d9632a', 1.3);
  p.trait('M-7-3h15.5', '#ffe3ae', 1.7);
  const salut = Math.sin(temps * 3.2) * 0.2;
  c.save();
  c.translate(-6.5, -8);
  c.rotate(-0.5 + salut);
  p.trait('M0 0q-4-6-4-14', '#36507f', 5.5);
  p.rond(-4, -16.5, 3, 3, '#8f5a40');
  c.restore();
  p.bloc(-10.5, -35, 23, 23.5, 9, '#8f5a40');
  p.trait('M10.5-19q4 5 2 11', '#2b1a24', 4); // la tresse
  p.forme('M-11.5-24c-1-10 5-15 12.5-15s13.5 5 12.5 15q-12.5-4-25 0z', '#5fb3a5');
  p.bloc(-12, -27, 26, 5, 2.5, '#8ed6c8');
  p.rond(1, -40, 3, 3, '#f5ead6');
  visage(p, -1, -19.5, -0.9, 0, paupieres(temps, 7), '#d9573f');
  p.lisere('M-10.8-22c-.6 4 .2 8 3 10', 1.1, 0.8);
  // la coque
  p.forme('M-25 1h52c-1 8-6 14-12 14h-27c-7 0-11-6-13-14z', '#e8604f');
  p.forme('M-25 1h52l-.8 4h-50z', '#fbf1e6');
  p.forme('M-21.5 10h45q-3 5-8.5 5h-27q-6 0-9.5-5z', '#b3402f');
  p.trait('M14 3l15 12', '#d9a468', 2);
  c.restore();

  vagues(p, temps, 142, 2, '#4a8fb8', 1.3);
  c.globalAlpha = 0.5;
  for (let i = 0; i < 7; i++) {
    const x = ((i * 37 + temps * 5) % (LARGE + 20)) - 10;
    p.bloc(x, 149 + ((i * 11) % 24), 9 + (i % 3) * 4, 1.1, 0.5, '#bfe3f5');
  }
  c.globalAlpha = 1;
  vagues(p, temps, 160, 2.4, '#3a7aa3', -1.2);
}

function lanterne(p: Pinceau, k: number): void {
  p.bloc(43.5, 55, 13, 11, 2, k > 0.02 ? '#fff0c4' : '#aeb9dd');
  p.trait('M47.5 55v11M52.5 55v11', '#333c62', 0.9);
  p.forme('M41 55.5q9-13 18 0z', '#e8604f');
  p.trait('M50 48v-4', '#333c62', 1.2);
}

// ---------------------------------------------------------------------------
// L'ASSEMBLAGE
// ---------------------------------------------------------------------------

interface Scene {
  decor(p: Pinceau): void;
  vie(p: Pinceau, temps: number): void;
  lampe(p: Pinceau, k: number, temps: number): void;
}

const SCENES: readonly Scene[] = [
  { decor: chambreDecor, vie: chambreVie, lampe: veilleuse },
  { decor: repasDecor, vie: repasVie, lampe: bougie },
  { decor: rueDecor, vie: rueVie, lampe: lampadaire },
  { decor: largeDecor, vie: largeVie, lampe: lanterne },
];

interface Cuite {
  echelle: number;
  nuit: HTMLCanvasElement;
  decor: HTMLCanvasElement;
}
const cuites: (Cuite | null)[] = [null, null, null, null];

function toile(e: number, peindre: (c: Ctx) => void): HTMLCanvasElement {
  const t = document.createElement('canvas');
  t.width = Math.ceil(LARGE * e);
  t.height = Math.ceil(HAUT * e);
  const c = t.getContext('2d');
  if (c) {
    c.scale(e, e);
    peindre(c);
  }
  return t;
}

function cuire(i: number, echelle: number): Cuite {
  const deja = cuites[i];
  if (deja && Math.abs(deja.echelle - echelle) < 0.02) return deja;
  const s = SCENES[i];
  const neuve = {
    echelle,
    nuit: toile(echelle, (c) => {
      const p = new Pinceau(c, false);
      s.decor(p);
      s.vie(p, 1);
      s.lampe(p, 0, 0);
    }),
    decor: toile(echelle, (c) => s.decor(new Pinceau(c, true))),
  };
  cuites[i] = neuve;
  return neuve;
}

/** Combien de pixels par unité de dessin on cuit : assez pour rester net. */
const ECHELLE_MAX = 6;

/** Prépare les quatre scènes d'avance, une par appel : les cuire toutes à
 *  l'instant où l'écran se coupe en quatre ferait un à-coup. */
export function preparerLesQuatre(echelle: number): void {
  const e = Math.min(ECHELLE_MAX, echelle);
  const i = cuites.findIndex((q) => !q || Math.abs(q.echelle - e) >= 0.02);
  if (i >= 0) cuire(i, e);
}

/** Pose la scène éteinte. Le contexte est déjà à l'échelle du dessin. */
export function poserNuit(c: Ctx, i: number, echelle: number): void {
  c.drawImage(cuire(i, Math.min(ECHELLE_MAX, echelle)).nuit, 0, 0, LARGE, HAUT);
}

/** Peint la scène allumée, vivante, là où le masque a déjà été posé. */
export function peindreJour(
  c: Ctx,
  i: number,
  echelle: number,
  k: number,
  temps: number,
): void {
  const s = SCENES[i];
  c.drawImage(cuire(i, Math.min(ECHELLE_MAX, echelle)).decor, 0, 0, LARGE, HAUT);
  const p = new Pinceau(c, true);
  s.vie(p, temps);
  s.lampe(p, k, temps);
  // L'OMBRE QUI RESTE : loin de la lampe, la pièce garde sa nuit. Sans elle, une
  // scène allumée est un aplat ; avec, la lumière vient de quelque part.
  const [fx, fy] = FOYER[i];
  const g = c.createRadialGradient(fx, fy, 22, fx, fy, 118);
  g.addColorStop(0, 'rgba(24,18,48,0)');
  g.addColorStop(1, `rgba(20,18,50,${i === 3 ? 0.4 : 0.72})`);
  c.fillStyle = g;
  c.fillRect(0, 0, LARGE, HAUT);
}

// ---------------------------------------------------------------------------
// LA FORME DE LA LUMIÈRE
// ---------------------------------------------------------------------------

function bulle(c: Ctx, x: number, y: number, ray: number, ex: number, ey: number): void {
  if (ray < 0.5) return;
  c.save();
  c.translate(x, y);
  c.scale(ex, ey);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, ray);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.96)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, ray, 0, TAU);
  c.fill();
  c.restore();
}

function faisceau(
  c: Ctx,
  x: number,
  y: number,
  angle: number,
  portee: number,
  ouverture: number,
): void {
  if (portee < 1) return;
  const g = c.createRadialGradient(x, y, 0, x, y, portee);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.92)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x, y);
  c.arc(x, y, portee, angle - ouverture, angle + ouverture);
  c.closePath();
  c.fill();
}

/**
 * CE QUE CHAQUE SOURCE ÉCLAIRE. Ce n'est pas un réglage, c'est une FORME : une
 * veilleuse fait une bulle autour d'elle, un lampadaire une colonne qui tombe
 * sur le trottoir, un phare un trait vers le large. La scène allumée n'apparaît
 * que là-dedans — la grammaire du jeu, la même qu'en bas.
 *
 * `k` va de 0 (rien n'est arrivé) à 1 (c'est allumé). Les formes s'UNISSENT, et
 * c'est seulement après qu'on y découpe l'image allumée.
 */
export function masque(i: number, c: Ctx, k: number, temps: number): void {
  const [x, y] = FOYER[i];
  if (i === 0) bulle(c, x, y, 138 * k, 1, 0.92);
  else if (i === 1) {
    // une flamme n'est jamais stable : elle respire, à peine
    const vacille = 1 + Math.sin(temps * 6.1) * 0.03 + Math.sin(temps * 2.3) * 0.02;
    bulle(c, x, y, 124 * k * vacille, 1, 0.94);
  } else if (i === 2) {
    bulle(c, x, y, 44 * k, 1, 1);
    // au pied, la lumière rejaillit : le visage sous le parapluie en vit
    bulle(c, x + 18, 122, 74 * k, 1, 1);
    faisceau(c, x, y + 2, Math.PI / 2, 124 * k, 0.72);
  } else {
    bulle(c, x, y + 30, 84 * k, 0.9, 1);
    // la barque garde un peu de jour : le trait y revient sans cesse
    c.save();
    c.globalAlpha = 0.62;
    bulle(c, 101, 122, 50 * k, 1, 1);
    c.restore();
    faisceau(c, x, y, 0.5 + balayage(temps), 180 * k, 0.24);
  }
}

/**
 * LA PLUIE, par-dessus la scène et hors du masque : il pleut aussi là où le
 * lampadaire n'éclaire pas, c'est même tout l'intérêt. Des traits penchés, trois
 * profondeurs, et de petites couronnes sur le trottoir. Deux chemins par
 * profondeur : la pluie éclairée, et l'autre.
 */
export function pluie(c: Ctx, temps: number, k: number): void {
  c.lineCap = 'round';
  for (let plan = 0; plan < 3; plan++) {
    const vite = 130 + plan * 55;
    const long = 5 + plan * 3.5;
    const clair = new Path2D();
    const sombre = new Path2D();
    for (let i = 0; i < 34; i++) {
      const y = ((i * 53 + plan * 17 + temps * vite) % 190) - 12;
      const x = ((i * 37 + plan * 23) % 176) - y * 0.1;
      if (y > 150 + plan * 10) continue;
      const dedans = k > 0.3 && Math.abs(x - FOYER[2][0]) < 10 + (y - 60) * 0.72 && y > 62;
      const t = dedans ? clair : sombre;
      t.moveTo(x, y);
      t.lineTo(x - long * 0.1, y + long);
    }
    c.lineWidth = 0.4 + plan * 0.18;
    c.strokeStyle = `rgba(168,186,224,${0.2 + plan * 0.05})`;
    c.stroke(sombre);
    c.strokeStyle = 'rgba(255,232,190,0.62)';
    c.stroke(clair);
  }
  c.lineWidth = 0.5;
  for (let i = 0; i < 12; i++) {
    const u = (temps * 1.7 + i * 0.29) % 1;
    c.strokeStyle = `rgba(214,226,255,${0.4 * (1 - u)})`;
    c.beginPath();
    c.ellipse((i * 43) % LARGE, 156 + ((i * 7) % 30), 1 + u * 4, 0.4 + u * 1.2, 0, 0, TAU);
    c.stroke();
  }
}
