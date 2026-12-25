/**
 * Le sol, les murs fêlés et les battants.
 *
 * On dessine le sol de TOUTES les cases à l'écran : le voile d'obscurité se
 * charge de ne montrer que ce qui est éclairé. Pas de brouillard de guerre —
 * seule la lumière révèle.
 */

import { CASE } from '../coeur/dimensions.js';
import { TAU } from '../coeur/geometrie.js';
import type { Partie } from '../coeur/types.js';
import { decors } from './decors.js';
import type { Ecran } from './ecran.js';
import { humidite, semerMousse } from './mousse.js';
import { dessinerParois } from './parois.js';
import { type Pinceau, poserLePlancher } from './plancher.js';
import { hasard, varianteDe } from './semis.js';
import { ornements, tuiles, VARIANTES_GARNITURE, variante } from './tuiles.js';
import { carreArrondi } from './visages.js';

/**
 * L'OMBRE DE CONTACT. Le sol s'assombrit contre chaque pierre.
 *
 * Ce n'est PAS de l'éclairage : elle ne vient d'aucune direction, elle est la
 * même sur les quatre côtés. C'est de l'occlusion — le peu de lumière qui
 * arrive dans un angle en ressort moins. Sans elle, un sol et un mur se lisent
 * sur le même plan et la salle est plate.
 */
function ombreDeContact(
  ecran: Pinceau,
  partie: Partie,
  c0x: number,
  c1x: number,
  c0y: number,
  c1y: number,
): void {
  const { ctx, cam } = ecran;
  const zone = partie.zone;
  const plein = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= zone.cols || cy >= zone.lignes || zone.mur[cy][cx] === 1;
  for (let cy = c0y; cy <= c1y; cy++)
    for (let cx = c0x; cx <= c1x; cx++) {
      if (zone.mur[cy][cx]) continue;
      const x = cx * CASE - cam.x;
      const y = cy * CASE - cam.y;
      const h = plein(cx, cy - 1);
      const bas = plein(cx, cy + 1);
      const g = plein(cx - 1, cy);
      const dr = plein(cx + 1, cy);
      // La plupart des cases ne touchent aucune pierre : ouvrir un chemin et
      // le tracer pour rien coûtait deux cents appels par image.
      if (!h && !bas && !g && !dr) continue;
      const t = tuiles();
      if (h) ctx.drawImage(t.contacts[0], x, y, CASE + 1, CASE + 1);
      if (bas) ctx.drawImage(t.contacts[1], x, y, CASE + 1, CASE + 1);
      if (g) ctx.drawImage(t.contacts[2], x, y, CASE + 1, CASE + 1);
      if (dr) ctx.drawImage(t.contacts[3], x, y, CASE + 1, CASE + 1);
      // L'ARÊTE. Un liseré clair sur le bord de la PIERRE, là où elle domine
      // le sol. C'est ce qui dit « ça monte » : l'ombre de contact seule dit
      // qu'il y a quelque chose, l'arête dit que ce quelque chose est en
      // relief. Elle ne vient d'aucune direction non plus — c'est la même sur
      // les quatre côtés, comme un angle vif vu de n'importe où.
      ctx.strokeStyle = 'rgba(150,158,190,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (h) {
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x + CASE, y - 1);
      }
      if (bas) {
        ctx.moveTo(x, y + CASE + 1);
        ctx.lineTo(x + CASE, y + CASE + 1);
      }
      if (g) {
        ctx.moveTo(x - 1, y);
        ctx.lineTo(x - 1, y + CASE);
      }
      if (dr) {
        ctx.moveTo(x + CASE + 1, y);
        ctx.lineTo(x + CASE + 1, y + CASE);
      }
      ctx.stroke();
    }
}

/**
 * LES GARNITURES — ce qui a poussé sur la pierre.
 *
 * Une case sur huit environ en porte une, et LA CASE EST SA PROPRE GRAINE :
 * le lierre ne doit pas bouger quand on repasse devant. Des nombres premiers
 * différents de ceux de `variante`, sinon la même case tirerait ensemble sa
 * pierre et sa garniture, et le motif se verrait.
 *
 * Elles sont posées SELON CE QUE LA CASE EST, pas au hasard complet — une
 * plante pousse là où elle peut :
 *   — le LIERRE et le SUINTEMENT descendent d'un mur qu'on voit de face,
 *     c'est-à-dire un mur qui a du sol en dessous de lui ;
 *   — les RACINES traversent n'importe quelle pierre exposée ;
 *   — la MOUSSE, elle, n'est plus une garniture : c'est un champ qui descend
 *     des murs sur plusieurs cases (voir `mousse.ts`).
 */
const HASARD = hasard;

const variantePosee = (cx: number, cy: number, sel: number): number =>
  varianteDe(cx, cy, sel + 17, VARIANTES_GARNITURE);

/**
 * CE QUI POUSSE SUR UNE CASE DE MUR. Appelée deux fois : une fois pour le
 * dessus, cuite dans le bloc, et une fois par-dessus la face dressée par
 * `parois.ts` — sinon la brique passerait devant le lierre.
 */
function garnirMur(ecran: Pinceau, partie: Partie, cx: number, cy: number): void {
  const { ctx, cam } = ecran;
  const zone = partie.zone;
  const g = ornements();
  const d = decors();
  const t = tuiles();
  const pierre = (x: number, y: number) =>
    x < 0 || y < 0 || x >= zone.cols || y >= zone.lignes || zone.mur[y][x] === 1;
  const poser = (
    planche: HTMLCanvasElement,
    v: number,
    x: number,
    y: number,
    bas = 0,
  ): void => {
    ctx.drawImage(
      planche,
      v * t.taille,
      0,
      t.taille,
      t.taille,
      x * CASE - cam.x,
      (y + bas) * CASE - cam.y,
      CASE + 1,
      CASE + 1,
    );
  };
  // UNE PAROI QU'ON VOIT DE FACE : celle qui a du sol sous elle. Sur une
  // pierre enfouie, une liane serait dessinée dans le noir pour rien.
  const deFace = !pierre(cx, cy + 1);
  const h = HASARD(cx, cy, 1);
  // LE LIERRE SUIT L'EAU, comme la mousse. Il était tiré au hasard sur
  // une paroi sur huit, partout pareil ; depuis que la mousse ne pousse
  // plus que là où c'est humide, les murs avaient presque perdu leur
  // vert. Il couvre maintenant jusqu'à deux parois sur cinq dans les
  // coins humides, et en garde une sur neuf là où c'est sec : les murs
  // verts et les sols verts se retrouvent aux mêmes endroits.
  const pL = deFace ? 0.11 + 0.29 * humidite(cx + 0.5, cy + 1) : 0;
  // Il part de l'arête et PEND SUR LA FACE : c'est là qu'on le voit.
  if (h < pL) poser(g.lierre, variantePosee(cx, cy, 1), cx, cy, 0.2);
  else if (deFace && h < pL + 0.11) poser(g.suintement, variantePosee(cx, cy, 2), cx, cy);
  else if (h < pL + 0.17 && (deFace || !pierre(cx, cy - 1)))
    poser(g.racines, variantePosee(cx, cy, 3), cx, cy);
  // UNE APPLIQUE DÉCROCHÉE, et rien d'autre au mur. Posée APRÈS ce qui
  // pousse, pour ne pas changer la fréquence du lierre : la pierre se
  // couvre d'abord, l'objet vient combler.
  else if (deFace && d && h < pL + 0.195)
    poser(d.applique, variantePosee(cx, cy, 7), cx, cy);
}

function poserGarnitures(
  ecran: Pinceau,
  partie: Partie,
  c0x: number,
  c1x: number,
  c0y: number,
  c1y: number,
): void {
  const { ctx, cam } = ecran;
  const zone = partie.zone;
  // Les lampes sont une image à charger, pas un calcul : `null` tant qu'elle
  // n'est pas là, et la pierre se garnit alors comme avant.
  const d = decors();
  const t = tuiles();
  const pierre = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= zone.cols || cy >= zone.lignes || zone.mur[cy][cx] === 1;
  const poser = (planche: HTMLCanvasElement, v: number, cx: number, cy: number): void => {
    const x = cx * CASE - cam.x;
    const y = cy * CASE - cam.y;
    ctx.drawImage(planche, v * t.taille, 0, t.taille, t.taille, x, y, CASE + 1, CASE + 1);
  };

  for (let cy = c0y; cy <= c1y; cy++)
    for (let cx = c0x; cx <= c1x; cx++) {
      if (zone.mur[cy][cx] === 1) {
        garnirMur(ecran, partie, cx, cy);
        continue;
      }
      // LES LAMPES MORTES vont PARTOUT. Le premier jet ne les posait
      // que contre le mur du bas, en se disant qu'une lampe au milieu d'une
      // salle n'aurait pas de raison d'y être — c'était deux fois faux. On n'en
      // croisait presque jamais, et surtout : quelqu'un qui traverse une pièce
      // dans le noir pose sa lampe LÀ OÙ IL S'ARRÊTE, pas contre un mur. Une
      // lampe abandonnée au milieu d'un couloir raconte même davantage.
      //
      // Elles restent PLUS DENSES LE LONG DES PIERRES — on longe les murs
      // quand on a peur — sans jamais y être confinées. Et contrairement à la
      // mousse, elles ne tournent pas : un objet posé n'a pas d'orientation à
      // accorder au mur d'à côté.
      if (d) {
        const contre =
          pierre(cx, cy + 1) ||
          pierre(cx - 1, cy) ||
          pierre(cx, cy - 1) ||
          pierre(cx + 1, cy);
        if (HASARD(cx, cy, 8) < (contre ? 0.13 : 0.035)) {
          // La famille se tire d'un AUTRE hasard que la présence : avec un
          // seul, les rares cases du milieu n'auraient jamais eu droit qu'aux
          // premières familles du barème.
          const f = HASARD(cx, cy, 12);
          const famille =
            f < 0.25
              ? d.lanterne
              : f < 0.46
                ? d.lampeHuile
                : f < 0.65
                  ? d.bougeoir
                  : f < 0.83
                    ? d.chandelier
                    : d.ampoule;
          poser(famille, variantePosee(cx, cy, 9), cx, cy);
        }
      }
    }
}

/**
 * LA MATIÈRE DU SOL — tout ce qui ne bouge pas : la pierre, la mousse, les
 * garnitures, les lampes mortes, les ombres de contact, la cendre, les traits
 * d'architecture. Elle ne se dessine plus à chaque image : `plancher.ts` la
 * peint une fois par bloc de cases et la recopie ensuite.
 */
function dessinerMatiere(
  ecran: Pinceau,
  partie: Partie,
  c0x: number,
  c1x: number,
  c0y: number,
  c1y: number,
  presse = false,
): void {
  const { ctx, cam } = ecran;
  const zone = partie.zone;
  const t = tuiles();

  // LA PIERRE. Le sol était un aplat et les murs n'étaient pas dessinés du
  // tout : on voyait le fond noir au travers. Chaque case prend maintenant sa
  // tuile, choisie par sa position — la case est sa propre graine, sinon la
  // pierre bougerait sous les pieds du joueur.
  //
  // Les murs sont dessinés EUX AUSSI. Le voile d'obscurité se charge de ne
  // montrer que ce qui est éclairé : on ne triche pas en cachant ce qui est
  // loin, on le laisse dans le noir.
  const libre = (cx: number, cy: number) =>
    cx >= 0 && cy >= 0 && cx < zone.cols && cy < zone.lignes && zone.mur[cy][cx] !== 1;
  // Une pierre est bordée si DU SOL la touche, côté ou coin.
  const borde = (cx: number, cy: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if ((dx || dy) && libre(cx + dx, cy + dy)) return true;
    return false;
  };
  for (let cy = c0y; cy <= c1y; cy++)
    for (let cx = c0x; cx <= c1x; cx++) {
      const mur = zone.mur[cy][cx] === 1;
      // Une pierre enfouie au milieu d'un massif n'est jamais visible : aucune
      // lumière ne l'atteint, et rien ne la borde. On ne la dessine pas.
      //
      // LES HUIT VOISINS, pas les quatre. La pierre d'un angle rentrant n'a que
      // de la pierre en face d'elle sur ses quatre côtés — elle passait donc
      // pour enfouie et n'était pas dessinée. Mais elle EST visible : c'est
      // elle qu'on a dans l'œil quand on braque le faisceau dans un coin, et
      // `coinsDeSalle` l'éclaire. On éclairait donc le fond noir : un aplat
      // pâle en travers de la case, sans texture, à la place du mur.
      if (mur && !borde(cx, cy)) continue;
      const v = variante(cx, cy);
      ctx.drawImage(
        mur ? t.dessus : t.sol,
        v * t.taille,
        0,
        t.taille,
        t.taille,
        cx * CASE - cam.x,
        cy * CASE - cam.y,
        CASE + 1,
        CASE + 1,
      );
    }

  // CE QUI A POUSSÉ DESSUS. Avant l'ombre de contact : la mousse est dans
  // l'angle, donc l'angle doit s'assombrir PAR-DESSUS elle, sinon elle flotte
  // devant la pierre au lieu d'être coincée dedans. Et avant les lampes : une
  // lampe tombée dans la mousse est posée dessus, pas dessous.
  if (!presse) semerMousse(ctx, cam, zone, c0x, c1x, c0y, c1y);
  poserGarnitures(ecran, partie, c0x, c1x, c0y, c1y);

  // LE CONTACT. Là où un sol touche une pierre, le sol s'assombrit. Ça ne
  // vient d'aucune direction — c'est de l'occlusion, pas de l'éclairage — et
  // sans elle les cases flottent les unes sur les autres au lieu de se poser.
  ombreDeContact(ecran, partie, c0x, c1x, c0y, c1y);

  // LA CENDRE. Le sol brûlé est un peu plus clair, et grumeleux : quatre
  // grains par case, toujours aux mêmes endroits — la case est sa propre
  // graine, sinon la cendre grouillerait d'une image à l'autre. On la voit
  // d'un coup d'œil, et on comprend pourquoi ça craque avant d'avoir couru.
  if (zone.cendres.length) {
    for (let cy = c0y; cy <= c1y; cy++)
      for (let cx = c0x; cx <= c1x; cx++) {
        if (!zone.cendre[cy][cx]) continue;
        const v = variante(cx, cy);
        ctx.drawImage(
          t.cendre,
          v * t.taille,
          0,
          t.taille,
          t.taille,
          cx * CASE - cam.x,
          cy * CASE - cam.y,
          CASE + 1,
          CASE + 1,
        );
      }
  }

  // Ces traits soulignent l'ARCHITECTURE, donc ils lisent la pierre seule et
  // pas `solide` : une porte fermée y devenait un mur, et sa case se
  // retrouvait cernée d'un rectangle qui clignotait à chaque ouverture.
  const pierre = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= zone.cols || cy >= zone.lignes || zone.mur[cy][cx] === 1;
  // Le trait d'architecture reste, mais plus discret : il soulignait une
  // pierre qui n'existait pas. Maintenant elle existe, il n'a plus qu'à dire
  // où elle s'arrête.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      if (zone.mur[cy][cx]) continue;
      const x = cx * CASE - cam.x,
        y = cy * CASE - cam.y;
      if (pierre(cx, cy - 1)) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + CASE, y);
      }
      if (pierre(cx, cy + 1)) {
        ctx.moveTo(x, y + CASE);
        ctx.lineTo(x + CASE, y + CASE);
      }
      if (pierre(cx - 1, cy)) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + CASE);
      }
      if (pierre(cx + 1, cy)) {
        ctx.moveTo(x + CASE, y);
        ctx.lineTo(x + CASE, y + CASE);
      }
    }
  }
  ctx.stroke();
}

// Le sol de TOUTES les cases à l'écran : le voile se charge de ne montrer que
// ce qui est éclairé. Pas de brouillard de guerre — seule la lumière révèle.
export function dessinerSol(
  ecran: Ecran,
  partie: Partie,
  c0x: number,
  c1x: number,
  c0y: number,
  c1y: number,
): void {
  // L'immobile, recopié depuis ses blocs. La feuille des lampes compte dans
  // son état : quand elle arrive, les blocs déjà peints sans elle se repeignent.
  poserLePlancher(ecran, partie, c0x, c1x, c0y, c1y, dessinerMatiere, decors() ? 1 : 0);

  // Et ce qui bouge, en direct, par-dessus. Les faces des murs d'abord : elles
  // glissent avec Falot, donc rien d'elles ne peut être cuit dans un bloc.
  dessinerParois(ecran, partie, c0x, c1x, c0y, c1y, (cx, cy) =>
    garnirMur(ecran, partie, cx, cy),
  );
  const { ctx, cam } = ecran;
  const zone = partie.zone;

  // --- les dalles de pesée ---
  // Un carré creusé dans le sol, et son cadre qui s'allume quand quelque chose
  // pèse dessus. Rien d'autre : on comprend en marchant dessus et en voyant la
  // porte bouger, pas en lisant une consigne.
  for (const dl of zone.dalles) {
    if (dl.cx < c0x - 1 || dl.cx > c1x + 1 || dl.cy < c0y - 1 || dl.cy > c1y + 1) continue;
    const x = dl.cx * CASE - cam.x,
      y = dl.cy * CASE - cam.y;
    const m = CASE * 0.18;
    ctx.fillStyle = dl.pesee ? 'rgba(200,176,136,0.20)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + m, y + m, CASE - m * 2, CASE - m * 2);
    ctx.strokeStyle = dl.pesee ? 'rgba(200,176,136,0.75)' : 'rgba(200,176,136,0.34)';
    ctx.lineWidth = dl.pesee ? 2.4 : 1.6;
    ctx.strokeRect(x + m, y + m, CASE - m * 2, CASE - m * 2);
  }

  // --- les murs fêlés : de la pierre, mais fendue ---
  // Deux fentes claires et un peu de poussière : assez pour qu'on le remarque
  // en passant le halo dessus, pas assez pour que ça ressemble à un objet à
  // ramasser. Une fois cassée, la pierre s'efface en fondu sur la case.
  for (const f of zone.fissures) {
    if (f.cx < c0x - 1 || f.cx > c1x + 1 || f.cy < c0y - 1 || f.cy > c1y + 1) continue;
    const x = f.cx * CASE - cam.x,
      y = f.cy * CASE - cam.y;
    if (f.casse >= 1) continue;
    if (f.casse > 0) {
      // l'éboulement
      ctx.fillStyle = `rgba(10,10,16,${1 - f.casse})`;
      ctx.fillRect(x, y, CASE + 1, CASE + 1);
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, y + 2, CASE - 4, CASE - 4);
    ctx.clip();
    // Une vraie toile de fractures, pas deux traits : trois fentes qui
    // traversent la case de haut en bas, leurs branches, et les éclats
    // détachés autour. Deux traits ressemblaient à une décoration ; ça, ça
    // ressemble à de la pierre qui a déjà renoncé.
    const o = Math.sin(f.phase),
      o2 = Math.cos(f.phase * 1.7);
    const X = (u: number) => x + CASE * u;
    const Y = (v: number) => y + CASE * v;
    ctx.beginPath();
    ctx.moveTo(X(0.13), Y(-0.04));
    ctx.lineTo(X(0.31 + o * 0.05), Y(0.25));
    ctx.lineTo(X(0.18), Y(0.52));
    ctx.lineTo(X(0.35 + o2 * 0.05), Y(0.77));
    ctx.lineTo(X(0.24), Y(1.04));
    ctx.moveTo(X(0.53 + o * 0.04), Y(-0.04));
    ctx.lineTo(X(0.43), Y(0.21));
    ctx.lineTo(X(0.61 + o2 * 0.04), Y(0.46));
    ctx.lineTo(X(0.46), Y(0.73));
    ctx.lineTo(X(0.59), Y(1.04));
    ctx.moveTo(X(0.87), Y(-0.04));
    ctx.lineTo(X(0.73 + o * 0.05), Y(0.29));
    ctx.lineTo(X(0.89), Y(0.57));
    ctx.lineTo(X(0.77 + o2 * 0.04), Y(1.04));
    // les branches : c'est elles qui font le réseau
    ctx.moveTo(X(0.31), Y(0.25));
    ctx.lineTo(X(0.47), Y(0.14));
    ctx.moveTo(X(0.18), Y(0.52));
    ctx.lineTo(X(-0.04), Y(0.61));
    ctx.moveTo(X(0.61), Y(0.46));
    ctx.lineTo(X(0.74), Y(0.4));
    ctx.moveTo(X(0.46), Y(0.73));
    ctx.lineTo(X(0.29), Y(0.87));
    ctx.moveTo(X(0.89), Y(0.57));
    ctx.lineTo(X(1.04), Y(0.65));
    ctx.moveTo(X(0.35), Y(0.77));
    ctx.lineTo(X(0.52), Y(0.9));
    // l'ombre de la fente d'abord, le bord éclairé par-dessus : c'est ce qui
    // donne du relief à deux traits
    ctx.strokeStyle = 'rgba(6,6,11,0.85)';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,220,234,0.5)';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    // les éclats détachés : de petits morceaux qui ne tiennent plus à rien
    const eclats = [
      [0.24, 0.38, 0.07],
      [0.68, 0.19, 0.055],
      [0.4, 0.6, 0.05],
      [0.8, 0.8, 0.065],
      [0.12, 0.82, 0.045],
      [0.63, 0.66, 0.04],
    ];
    for (let i = 0; i < eclats.length; i++) {
      const [u, v, t] = eclats[i];
      const a0 = f.phase + i * 1.1;
      ctx.beginPath();
      ctx.moveTo(X(u + Math.cos(a0) * t), Y(v + Math.sin(a0) * t));
      ctx.lineTo(X(u + Math.cos(a0 + 2.2) * t), Y(v + Math.sin(a0 + 2.2) * t));
      ctx.lineTo(X(u + Math.cos(a0 + 4.3) * t), Y(v + Math.sin(a0 + 4.3) * t));
      ctx.closePath();
      ctx.fillStyle = 'rgba(8,8,14,0.7)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,220,234,0.32)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- les battants ---
  for (const pt of zone.portes) {
    if (pt.cx < c0x - 1 || pt.cx > c1x + 1 || pt.cy < c0y - 1 || pt.cy > c1y + 1) continue;
    const x = pt.x - cam.x,
      y = pt.y - cam.y;
    const demi = CASE * 0.5;
    ctx.save();
    ctx.translate(x, y);
    if (pt.verticale) ctx.rotate(Math.PI / 2);
    // Le gond est scellé dans la pierre, d'un côté ou de l'autre du passage :
    // on retourne le repère pour que le battant parte de CE côté-là. Deux
    // battants voisins ont des gonds opposés, donc ils s'ouvrent en sens
    // inverse — ce sont des portes battantes, pas deux planches parallèles.
    ctx.scale(pt.gond, 1);
    // le battant pivote sur son gond : fermé il barre le couloir, ouvert il
    // se range le long de la paroi
    const angle = pt.ouverte * (Math.PI / 2) * 0.92 * (pt.sens || 1);
    ctx.translate(-demi, 0);
    ctx.rotate(angle);
    // Le battant reste dans les gris du décor : une porte en bois clair
    // attirait l'œil comme un objet à ramasser alors que c'est de
    // l'architecture. Seule la poignée a le droit d'être jaune.
    const g = ctx.createLinearGradient(0, -demi * 0.2, 0, demi * 0.2);
    g.addColorStop(0, '#31313d');
    g.addColorStop(1, '#191922');
    ctx.fillStyle = g;
    carreArrondi(ctx, 0, -CASE * 0.11, CASE * 0.96, CASE * 0.22, CASE * 0.06);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // poignée : elle dit de quel côté ça s'ouvre
    ctx.fillStyle = '#d6ba8c';
    ctx.beginPath();
    ctx.arc(CASE * 0.78, 0, CASE * 0.055, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
