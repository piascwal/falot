/**
 * UNE IMAGE, dans l'ordre.
 *
 * L'ordre des passes est le rendu lui-même, et il ne se déduit d'aucune règle :
 * le sol, les sources chaudes, le portail, les corps, puis le VOILE
 * d'obscurité percé de tous les trous de lumière, puis ce qui doit rester
 * visible par-dessus le noir (le fil, les lueurs déjà vues, les yeux), puis les
 * halos additifs, et enfin les gestes de la main.
 *
 * Cette fonction ne décide RIEN : elle ne fait que lire la partie. Les seules
 * écritures sont les caches de rayons posés sur les entités (`p.rayonsVue` et
 * compagnie), et c'est assumé — ce sont des caches de rendu, pas de l'état de
 * jeu.
 */

import { assombrir, eclaircir, rgba } from '../coeur/couleurs.js';
import { CASE, D, PORTEE_OEIL, PORTEE_VUE } from '../coeur/dimensions.js';
import { BONUS, COULEURS, DUREE_CALME, EMOTIONS, RALLUME } from '../coeur/formes.js';
import { clamp, TAU } from '../coeur/geometrie.js';
import {
  aBonus,
  coneFaisceau,
  forme,
  humeurDuJoueur,
  porteeFaisceau,
  rayonHalo,
} from '../coeur/lectures.js';
import { vueLibre } from '../coeur/monde/grille.js';
import { eclaireParAutrui, estEclaire } from '../coeur/regles/lumiere.js';
import { torcheSousLaMain } from '../coeur/regles/torche.js';
import { decouper } from '../coeur/texte.js';
import type { Partie, Perso } from '../coeur/types.js';
import { dessinerBilan } from './bilan.js';
import { CALQUES, type Ecran, QLUM } from './ecran.js';
import {
  dessinerFoulees,
  dessinerIris,
  dessinerPoussiere,
  dessinerSeuil,
  eveil,
  secouer,
} from './effets.js';
import { dessinerFin } from './fin.js';
import { dessinerFantomeManche, dessinerManche, dessinerVisee } from './gestes.js';
import { poserEtincelle, poserHalo } from './lueurs.js';
import {
  percerCone,
  percerDisque,
  percerRond,
  portéesCone,
  portéesRond,
  RAYONS,
  RAYONS_FOND,
  raccourcir,
  rayonsSource,
  tracerCone,
  tracerRond,
} from './lumiere.js';
import { rebondir } from './mouvement.js';
import {
  effacer,
  fermerLesCalques,
  ouvrirLesCalques,
  poserLObscurite,
  toileLueur,
} from './obscurite.js';
import { dessinerPuits } from './puits.js';
import { dessinerSol } from './sol.js';
import { flecheVers, RECIT, TITRAGE, texteCerne } from './texte.js';
import { dessinerTorche } from './torches.js';
import { PIERRE, tuiles } from './tuiles.js';
import { dessinerVidange } from './vidange.js';
import { dessinerOmbre, dessinerTete, dessinerYeuxSeuls } from './visages.js';

function preparerRayons(
  ecran: Ecran,
  partie: Partie,
  eclaires: Set<Perso>,
  portee: number,
  cone: number,
): void {
  const { joueur, zone } = partie;
  const { cam, W, H } = ecran;
  if (portee)
    joueur.rayons = portéesCone(
      zone,
      joueur.x,
      joueur.y,
      joueur.regard,
      portee,
      cone,
      RAYONS,
      true,
    );
  for (const p of eclaires) {
    p.rayonsRelais = portéesCone(
      zone,
      p.x,
      p.y,
      p.regard,
      D.portee * 5,
      D.cone + 0.05,
      RAYONS_FOND,
    );
  }
  for (const p of zone.persos) {
    p.rayonsVue = null;
    if (p.emotion !== EMOTIONS.COLERE || p.aveugle > 0 || p.cligne > 0) continue;
    const traque = p.alerte > 0 || p.charge > 0.04;
    if (Math.hypot(p.x - joueur.x, p.y - joueur.y) > CASE * (traque ? 8 : 4.2)) continue;
    // hors écran : inutile de lancer les rayons ni de peindre quoi que ce soit
    const ex = p.x - cam.x,
      ey = p.y - cam.y,
      marge = PORTEE_VUE;
    if (ex < -marge || ey < -marge || ex > W + marge || ey > H + marge) continue;
    // Un œil ne balaye pas : son regard fait le tour. Un rond, donc, et pas
    // un cône — c'est la seule chose qui prévienne qu'il n'a pas de dos.
    p.rayonsVue = p.oeil
      ? portéesRond(zone, p.x, p.y, PORTEE_OEIL)
      : portéesCone(zone, p.x, p.y, p.regard, PORTEE_VUE, 0.42, RAYONS_FOND);
  }
}

/**
 * UNE LUEUR SPÉCIALE : un cristal taillé qui tourne sur lui-même. La rotation
 * est une largeur qui suit un cosinus ; ses deux faces échangent leur clarté au
 * passage, et on y croit.
 */
function dessinerGemme(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  couleur: string,
  t: number,
): void {
  poserHalo(ctx, x, y, 25 + Math.sin(t * 3) * 3, couleur, 0.75);
  const c = Math.cos(t * 1.9);
  const l = 7 * (0.45 + 0.55 * Math.abs(c));
  const h = 9.5;
  const pan = (cote: number, clair: number) => {
    ctx.fillStyle = clair > 0 ? eclaircir(couleur, clair) : assombrir(couleur, -clair);
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + cote * l, y - h * 0.18);
    ctx.lineTo(x, y + h);
    ctx.fill();
  };
  pan(-1, c > 0 ? 0.55 : -0.22);
  pan(1, c > 0 ? -0.22 : 0.55);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + l, y - h * 0.18);
  ctx.lineTo(x, y + h * 0.06);
  ctx.lineTo(x - l, y - h * 0.18);
  ctx.fill();
}

export function dessiner(ecran: Ecran, partie: Partie, temps: number): void {
  // Ce qui passe par-dessus la nuit se dessine sur ses propres calques (voir
  // `ecran.ts`) : `ecran.ctx` y est redirigé en cours de route, et rendu au
  // jeu ici quoi qu'il arrive.
  const principal = ecran.ctx;
  ouvrirLesCalques();
  const remettre = secouer(ecran, partie, temps);
  try {
    dessinerTout(ecran, partie, temps);
    dessinerIris(ecran, partie, temps);
  } finally {
    ecran.ctx = principal;
    fermerLesCalques(ecran);
    remettre();
  }
}

function dessinerTout(ecran: Ecran, partie: Partie, temps: number): void {
  // Le bilan : l'étage qu'on vient de finir, vu de haut.
  if (partie.bilan) {
    dessinerBilan(ecran, partie, temps);
    return;
  }
  // La fin : il n'y a plus de monde à dessiner, il n'y a plus que ce qu'il
  // devient.
  if (partie.fin) {
    dessinerFin(ecran, partie, temps);
    return;
  }
  // Entre deux étages, il n'y a plus de zone à dessiner : il n'y a que la cage
  // d'escalier, et lui qui monte dedans.
  if (partie.puits) {
    dessinerPuits(ecran, partie, temps);
    return;
  }
  let ctx = ecran.ctx;
  const { cam, W, H } = ecran;
  const { joueur, zone } = partie;
  const eclaires = partie.eclaires;
  const f = forme(joueur);
  const r = rayonHalo(partie);
  const portee = porteeFaisceau(joueur);
  const cone = coneFaisceau(joueur);
  preparerRayons(ecran, partie, eclaires, portee, cone);

  ctx.fillStyle = '#08080e';
  ctx.fillRect(0, 0, W, H);

  const c0x = Math.max(0, Math.floor(cam.x / CASE));
  const c1x = Math.min(zone.cols - 1, Math.floor((cam.x + W) / CASE));
  const c0y = Math.max(0, Math.floor(cam.y / CASE));
  const c1y = Math.min(zone.lignes - 1, Math.floor((cam.y + H) / CASE));
  dessinerSol(ecran, partie, c0x, c1x, c0y, c1y);

  // --- torches murales ---
  for (const t of zone.torches) {
    if (t.reste <= 0) continue;
    const k = clamp(t.reste / (t.duree * 0.35), 0, 1);
    // la lueur chaude au sol, puis la torche elle-même par-dessus
    const h = (14 + Math.sin(temps * 9 + t.phase) * 3) * (0.5 + k * 0.5);
    const g = ctx.createRadialGradient(
      t.x - cam.x,
      t.y - cam.y,
      0,
      t.x - cam.x,
      t.y - cam.y,
      h * 1.9,
    );
    g.addColorStop(0, 'rgba(255,235,190,0.95)');
    g.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.x - cam.x, t.y - cam.y, h * 1.9, 0, TAU);
    ctx.fill();
    dessinerTorche(ecran, t, 0.35 + k * 0.65, temps);
  }

  // --- braises ---
  for (const b of zone.braises) {
    const s = 1 + Math.sin(temps * 5 + b.phase) * 0.12;
    const g = ctx.createRadialGradient(
      b.x - cam.x,
      b.y - cam.y,
      0,
      b.x - cam.x,
      b.y - cam.y,
      26 * s,
    );
    g.addColorStop(0, 'rgba(255,226,170,0.95)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x - cam.x, b.y - cam.y, 26 * s, 0, TAU);
    ctx.fill();
  }

  // --- le Seuil ---
  const ouverte = zone.sortie.lumieres >= zone.requis;
  dessinerSeuil(ecran, partie, temps);
  // Le compte, écrit AU-DESSUS. Les niches disent déjà « il en manque », mais
  // pas de quoi : on peut rester devant sans comprendre qu'on le charge avec
  // des lumières. Deux chiffres suffisent à nommer la règle.
  if (!ouverte) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `800 15px ${TITRAGE}`;
    texteCerne(
      ecran,
      `${zone.sortie.lumieres} / ${zone.requis}`,
      zone.sortie.x - cam.x,
      zone.sortie.y - cam.y - zone.sortie.r * 1.3 - 12,
      'rgba(255,233,168,0.9)',
    );
    ctx.restore();
  }

  // --- lueurs ---
  // Elles flottent au-dessus de leur ombre, et un éclat les traverse de temps
  // en temps : c'est ce qui dit « ramasse-moi » sans rien écrire.
  for (const l of zone.lueurs) {
    if (l.prise) continue;
    const lx = l.x - cam.x;
    if (lx < -40 || lx > W + 40 || l.y < cam.y - 40 || l.y > cam.y + H + 40) continue;
    const b = BONUS[l.type];
    const vol = Math.sin(temps * 2.4 + l.phase);
    const ly = l.y - cam.y - 3 - vol * 3.5;
    ctx.fillStyle = `rgba(0,0,0,${0.34 - vol * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(lx, l.y - cam.y + 11, 6 - vol, 2.2, 0, 0, TAU);
    ctx.fill();
    if (l.type === 'eclat') {
      poserHalo(ctx, lx, ly, 17, b.couleur, 0.7);
      poserEtincelle(ctx, lx, ly, 5.6 + vol * 0.4, b.couleur);
      // une miette qui lui tourne autour
      const o = temps * 2.6 + l.phase;
      poserHalo(ctx, lx + Math.cos(o) * 9, ly + Math.sin(o) * 3.6, 3.4, b.couleur, 0.9);
    } else dessinerGemme(ctx, lx, ly, b.couleur, temps + l.phase);
  }

  dessinerFoulees(ecran, partie, temps);

  // --- bonhommes, coléreux au-dessus ---
  const ordre = [...zone.persos]
    .filter((q) => !q.livre)
    .sort(
      (a, b) =>
        (a.emotion === EMOTIONS.COLERE ? 1 : 0) - (b.emotion === EMOTIONS.COLERE ? 1 : 0),
    );
  for (const p of ordre) {
    // Une lumière qui s'est soufflée GARDE SA COULEUR : elle est toujours
    // rallumée, elle cache seulement sa lueur. Ce qui disparaît, c'est le halo
    // et le trou qu'il faisait dans la nuit — pas elle.
    const couleur = p.calme ? RALLUME : COULEURS[p.emotion];
    const repere = p.emotion === EMOTIONS.COLERE && (p.alerte > 0 || p.charge > 0.04);
    // une lumière en train d'être rallumée : on voit le niveau monter en elle
    const recharge =
      p.emotion === EMOTIONS.COLERE
        ? 0
        : p.calme
          ? 1
          : clamp((p.compteCalme || 0) / DUREE_CALME, 0, 1);
    /**
     * UNE LUMIÈRE PAS ENCORE RALLUMÉE EST VIDE, MÊME ÉCLAIRÉE.
     *
     * Le corps était peint plein dès que le faisceau la touchait — `eclaire`
     * entrait dans le même « ou » que `calme` — et le niveau montait
     * PAR-DESSUS un corps déjà rempli. On voyait donc une âme vide, puis
     * pleine d'un coup à l'instant où on la visait, puis qui se remplissait
     * quand même. Trois états pour deux.
     *
     * Ce qui remplit un corps, c'est d'avoir été rallumé, rien d'autre.
     * Éclairée sans l'être encore, elle reste sombre avec le contour de sa
     * couleur : on la voit, et on voit qu'il n'y a rien dedans. Un Guet, lui,
     * se remplit de sa colère quand il a repéré quelque chose — ça n'a rien à
     * voir avec un rallumage, et ça ne bouge pas.
     */
    const plein = p.calme || repere;
    // elle flotte : son ombre le dit, et elle seule
    dessinerOmbre(ecran, p, D.taille, p.eclaire || p.calme ? 1 : 0.6);
    // LA FLAMME QUI PREND : une lueur derrière elle, et l'anneau qui se ferme.
    // Le corps qui se remplit ne se lisait pas à trente pixels de haut.
    if (recharge > 0 && recharge < 1) {
      const rx = p.x - cam.x;
      const ry = p.y - cam.y;
      poserHalo(ctx, rx, ry, D.taille * (1 + recharge * 1.4), RALLUME, 0.75);
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(8,8,14,0.6)';
      ctx.beginPath();
      ctx.arc(rx, ry, D.taille * 0.92, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = RALLUME;
      ctx.beginPath();
      ctx.arc(rx, ry, D.taille * 0.92, -Math.PI / 2, -Math.PI / 2 + TAU * recharge);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    dessinerTete(
      ecran,
      p,
      couleur,
      D.taille,
      plein,
      1,
      p.humeur,
      temps,
      recharge,
      // Qui c'est, pour la planche de sprites : un Guet, un bleu, un doré.
      p.emotion === EMOTIONS.COLERE
        ? 'guet'
        : p.emotion === EMOTIONS.PEUR
          ? 'frileux'
          : 'errant',
    );
  }

  // --- ce qu'un Guet a entendu, ou cru voir ---
  // Un signe qui SAUTE au-dessus de la tête : « ? » quand il cherche, « ! »
  // quand il tient quelque chose. Sans ça on lance une pierre et on ne sait
  // jamais si elle a servi — et surtout, on ne sait pas qu'on vient d'être
  // remarqué.
  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.livre) continue;
    const sur = p.charge > 0.04;
    const t = eveil(p, p.curieuxT > 0 || p.alerte > 0 || sur, temps);
    if (t <= 0) continue;
    const e = rebondir(t / 0.3);
    ctx.save();
    ctx.translate(p.x - cam.x, p.y - cam.y - D.taille * 1.35);
    ctx.scale(e, e);
    ctx.rotate(sur ? Math.sin(temps * 38) * 0.07 : Math.sin(temps * 3) * 0.1);
    ctx.fillStyle = sur ? '#ff6a58' : '#ffd684';
    ctx.beginPath();
    ctx.roundRect(-9, -12, 18, 20, 7);
    ctx.moveTo(-4, 7);
    ctx.lineTo(0, 13);
    ctx.lineTo(4, 7);
    ctx.fill();
    ctx.fillStyle = '#1a0f14';
    ctx.textAlign = 'center';
    ctx.font = `900 15px ${TITRAGE}`;
    ctx.fillText(sur ? '!' : '?', 0, 3.5);
    ctx.restore();
  }

  // --- le joueur : exactement la règle des lumières, pas une autre ---
  // Il court : acharné. Il marche : intrigué. Un rouge cherche, ou on le
  // tient dans un faisceau : peur. Son niveau de forme n'y change rien —
  // une émotion vient de ce qui arrive, pas d'un palier de progression.
  const humeurJoueur = humeurDuJoueur(partie);
  // un bonus actif teinte le corps et, pour « voilé », le rend translucide :
  // c'est ce qui fait comprendre l'effet sans lire un mot
  const teinte = joueur.bonus ? BONUS[joueur.bonus].couleur : f.couleur;
  const opac = aBonus(joueur, 'souffle') ? 0.5 : 1;
  // Pendant la scène d'ouverture il n'est pas encore là : on ne le dessine pas,
  // puis il gonfle depuis rien quand la lumière touche le sol.
  // SOUFFLÉ, IL N'A PLUS DE CORPS — sauf si quelque chose d'autre l'éclaire.
  // Dans une torche ou dans un faisceau, on le voit en entier, mais VIDÉ de
  // sa couleur, exactement comme une lumière qu'on n'a pas encore rallumée : ce
  // n'est plus sa lumière qui le montre, c'est celle des autres.
  const vuParAutrui = joueur.eteint && eclaireParAutrui(partie, joueur.x, joueur.y);
  // L'AURA. Une couronne qui respire autour de lui, plus large et plus dense à
  // chaque palier. C'est le SEUL signe visible de sa progression : il ne change
  // ni de couleur, ni de taille, ni de nom — il émet davantage, voilà tout.
  if (partie.eclosion > 0.02 && !joueur.eteint && joueur.niveau > 0) {
    const ra =
      D.taille *
      (1.2 + joueur.niveau * 0.34) *
      (1 + Math.sin(temps * 1.6) * 0.06) *
      partie.eclosion;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ga = ctx.createRadialGradient(
      joueur.x - cam.x,
      joueur.y - cam.y,
      ra * 0.4,
      joueur.x - cam.x,
      joueur.y - cam.y,
      ra,
    );
    ga.addColorStop(0, rgba(f.couleur, 0));
    ga.addColorStop(0.5, rgba(f.couleur, 0.055 * joueur.niveau * partie.eclosion));
    ga.addColorStop(1, rgba(f.couleur, 0));
    ctx.fillStyle = ga;
    ctx.beginPath();
    ctx.arc(joueur.x - cam.x, joueur.y - cam.y, ra, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (partie.eclosion > 0.02 && vuParAutrui) {
    dessinerOmbre(ecran, joueur, D.taille * 1.06 * partie.eclosion, partie.eclosion * 0.7);
    dessinerTete(
      ecran,
      joueur,
      f.couleur,
      D.taille * 1.06 * partie.eclosion,
      false, // éteint : le corps sombre et le contour de sa couleur
      partie.eclosion,
      humeurDuJoueur(partie),
      temps,
      0,
    );
  }
  if (partie.eclosion > 0.02 && !joueur.eteint) {
    dessinerOmbre(ecran, joueur, D.taille * 1.06 * partie.eclosion, partie.eclosion);
    dessinerTete(
      ecran,
      joueur,
      teinte,
      D.taille * 1.06 * partie.eclosion,
      true,
      opac * partie.eclosion,
      humeurJoueur,
      temps,
      0,
    );
  }

  // --- la lumière qui arrive : elle tombe au prologue, elle monte ensuite ---
  if (partie.chute && !partie.chute.pose) {
    const cx = partie.chute.x - cam.x,
      cy = partie.chute.y - cam.y;
    // la traîne est DERRIÈRE elle : au-dessus si elle descend, en dessous si
    // elle monte. C'est ce qui dit le sens du voyage en une image.
    const derriere = partie.chute.sens === 'haut' ? -CASE * 1.1 : CASE * 1.1;
    const tr = ctx.createLinearGradient(cx, cy + derriere, cx, cy);
    tr.addColorStop(0, 'rgba(143,208,255,0)');
    tr.addColorStop(1, 'rgba(143,208,255,0.28)');
    ctx.fillStyle = tr;
    ctx.fillRect(cx - 2.5, Math.min(cy, cy + derriere), 5, CASE * 1.1);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, CASE * 0.75);
    g.addColorStop(0, 'rgba(198,230,255,0.9)');
    g.addColorStop(0.35, 'rgba(143,208,255,0.42)');
    g.addColorStop(1, 'rgba(143,208,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, CASE * 0.75, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#eaf5ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, TAU);
    ctx.fill();
  }

  // --- ce que la pierre a laissé là où elle est tombée ---
  // La pierre ne brille pas. Ce qui brille, c'est ce que Falot y a laissé en
  // la tenant — et ça fait, quelques secondes, une petite lumière seule dans
  // le noir : le leurre est exactement ça.
  for (const t of partie.traces) {
    const k = 1 - t.t / t.duree;
    const R = CASE * (0.3 + k * 0.55);
    const g = ctx.createRadialGradient(
      t.x - cam.x,
      t.y - cam.y,
      0,
      t.x - cam.x,
      t.y - cam.y,
      R,
    );
    g.addColorStop(0, rgba(f.couleur, 0.55 * k));
    g.addColorStop(0.5, rgba(f.couleur, 0.2 * k));
    g.addColorStop(1, rgba(f.couleur, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.x - cam.x, t.y - cam.y, R, 0, TAU);
    ctx.fill();
  }

  // --- pierres en vol : une ombre au sol, la pierre en l'air, et sa lueur ---
  for (const c of partie.pierres) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(c.x - cam.x, c.y - cam.y, 4, 2, 0, 0, TAU);
    ctx.fill();
    const hx = c.x - cam.x,
      hy = c.y - cam.y - c.hauteur;
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, CASE * 0.42);
    g.addColorStop(0, rgba(f.couleur, 0.4));
    g.addColorStop(1, rgba(f.couleur, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hx, hy, CASE * 0.42, 0, TAU);
    ctx.fill();
    // LA PIERRE, et pas un rond blanc : un rond blanc se lit comme une petite
    // lumière, ce qui est exactement le contraire de ce qu'elle est. Elle
    // tourne en vol, parce qu'une pierre lancée tourne.
    const t2 = tuiles();
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(c.hauteur * 0.06 + c.x * 0.01);
    ctx.drawImage(t2.pierre, -PIERRE / 2, -PIERRE / 2, PIERRE, PIERRE);
    ctx.restore();
  }

  // --- ondes de choc : l'anneau s'affine en s'ouvrant, et traîne un écho ---
  for (const o of partie.ondes) {
    const k = clamp(o.r / o.max, 0, 1);
    ctx.strokeStyle = rgba(o.couleur, (1 - k) * 0.75);
    ctx.lineWidth = 0.6 + 5 * (1 - k);
    ctx.beginPath();
    ctx.arc(o.x - cam.x, o.y - cam.y, o.r, 0, TAU);
    ctx.stroke();
    if (k < 0.2) continue;
    ctx.strokeStyle = rgba(o.couleur, (1 - k) * 0.3);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(o.x - cam.x, o.y - cam.y, o.r * 0.72, 0, TAU);
    ctx.stroke();
  }

  // --- particules : des étincelles, qui rapetissent en refroidissant ---
  for (const q of partie.particules) {
    const a = clamp(q.vie / q.max, 0, 1);
    const qx = q.x - cam.x;
    const qy = q.y - cam.y;
    if (q.forme === 'trait') {
      // un trait suit sa course, au lieu de tomber toujours droit
      const v = Math.hypot(q.vx, q.vy) || 1;
      ctx.strokeStyle = rgba(q.couleur, a * 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(qx - (q.vx / v) * 9 * a, qy - (q.vy / v) * 9 * a);
      ctx.stroke();
    } else {
      poserHalo(ctx, qx, qy, 3 + 8 * a, q.couleur, a * 0.75);
      ctx.fillStyle = rgba(q.couleur, a);
      ctx.beginPath();
      ctx.arc(qx, qy, 0.5 + 1.9 * a, 0, TAU);
      ctx.fill();
    }
  }
  dessinerPoussiere(ecran, temps);

  /* ---- calque d'obscurité ---- */
  // LES TROUS S'ACCUMULENT À PART, et on les ôtera tous ensemble, adoucis.
  // Voir `PENOMBRE` et `obscurite.ts` : adoucir source par source coûtait de
  // treize à trente-quatre images perdues sur trois cents ; une seule passe
  // par image les rend toutes, et elle ne passe même plus par un filtre.
  const tctx = ecran.tctx;
  tctx.setTransform(1, 0, 0, 1, 0, 0);
  tctx.clearRect(0, 0, ecran.trou.width, ecran.trou.height);
  tctx.setTransform(ecran.DPR * QLUM, 0, 0, ecran.DPR * QLUM, 0, 0);
  tctx.globalCompositeOperation = 'source-over';

  const jx = joueur.x - cam.x,
    jy = joueur.y - cam.y;
  // Le halo du joueur traversait la pierre comme les torches : on voyait le
  // couloir d'à côté à travers un mur. Il se recalcule à chaque image, lui,
  // puisqu'il se déplace.
  if (r > 1) {
    joueur.rayonsHalo = portéesRond(zone, joueur.x, joueur.y, r, true);
    percerRond(
      tctx,
      jx,
      jy,
      r,
      1,
      joueur.rayonsHalo,
      ecran,
      zone,
      joueur.x,
      joueur.y,
      true,
    );
  }
  if (portee)
    percerCone(
      ecran,
      tctx,
      zone,
      joueur.x,
      joueur.y,
      joueur.regard,
      portee,
      cone,
      0.95,
      joueur.rayons,
    );
  for (const p of eclaires)
    percerCone(
      ecran,
      tctx,
      zone,
      p.x,
      p.y,
      p.regard,
      D.portee * 5,
      D.cone + 0.05,
      0.85,
      p.rayonsRelais,
    );
  for (const b of zone.braises)
    percerRond(
      tctx,
      b.x - cam.x,
      b.y - cam.y,
      b.r,
      0.92,
      rayonsSource(zone, b, b.r),
      ecran,
      zone,
      b.x,
      b.y,
    );
  // Le Seuil luit de ce qu'on y a mis : vide, il reste dans le noir.
  if (zone.sortie.lumieres > 0) {
    const part = clamp(zone.sortie.lumieres / zone.requis, 0, 1);
    percerDisque(
      tctx,
      zone.sortie.x - cam.x,
      zone.sortie.y - cam.y,
      zone.sortie.r * (1.7 + part * 1.4),
      0.35 + part * 0.6,
    );
  }
  // La pierre en vol et sa trace. Sans ça on lance dans le noir et on ne
  // sait jamais où c'est retombé — or c'est précisément l'information dont on
  // a besoin pour décider par où passer.
  if (partie.chute && !partie.chute.pose)
    percerDisque(tctx, partie.chute.x - cam.x, partie.chute.y - cam.y, CASE * 1.5, 0.92);
  for (const c of partie.pierres)
    percerDisque(tctx, c.x - cam.x, c.y - cam.y - c.hauteur, CASE * 0.5, 0.7);
  for (const t of partie.traces) {
    const k = 1 - t.t / t.duree;
    percerDisque(tctx, t.x - cam.x, t.y - cam.y, CASE * (0.45 + k * 0.65), 0.45 + k * 0.45);
  }
  // Un calmé n'est pas qu'un faisceau : son corps et un petit halo restent
  // éclairés, sinon on ne voit qu'un cône sortir du néant. Sauf s'il a soufflé
  // sa lumière : là il ne perce plus la nuit, et on ne le voit plus que dans
  // la lumière du joueur — coloré, mais découvert par nous.
  for (const p of zone.persos) {
    if (p.calme && !p.eteint)
      percerDisque(tctx, p.x - cam.x, p.y - cam.y, D.taille * 2.1, 0.95);
    // celle qui prend feu se voit aussi quand le faisceau l'a quittée
    else if (p.elan > 0) percerDisque(tctx, p.x - cam.x, p.y - cam.y, D.taille * 1.9, 0.9);
    // Une sentinelle qui t'a repéré se montre en entier : c'est le signal le
    // plus important du jeu, il ne doit pas rester caché dans le noir.
    // Un Guet qui a entendu quelque chose se montre aussi : c'est la réponse
    // à une pierre, et elle ne doit pas rester dans le noir.
    else if (
      p.emotion === EMOTIONS.COLERE &&
      (p.alerte > 0 || p.charge > 0.04 || p.curieuxT > 0)
    ) {
      percerDisque(tctx, p.x - cam.x, p.y - cam.y, D.taille * 1.7, 0.95);
    }
  }
  // Une fissure ne s'éclaire PAS toute seule. Elle en avait le droit un temps,
  // parce qu'on ne la voyait pas ; mais une pierre qui brille dans le noir
  // dans un jeu où l'on ne voit que ce qu'on éclaire, ça se remarque tout de
  // suite. C'est le réseau de fractures qui la rend lisible, sous le halo.
  for (const t of zone.torches) {
    if (t.reste <= 0) continue;
    const k = clamp(t.reste / (t.duree * 0.35), 0, 1); // elle faiblit en mourant
    percerRond(
      tctx,
      t.x - cam.x,
      t.y - cam.y,
      t.r * (0.55 + k * 0.45),
      0.9,
      rayonsSource(zone, t, t.r),
      ecran,
      zone,
      t.x,
      t.y,
    );
  }
  // Le cône d'une sentinelle n'apparaît que DE PRÈS. De loin on ne voit que
  // ses yeux, et on ignore encore si c'est un ami ou une sentinelle : c'est
  // tout le suspense. D'assez près pour réagir, il se montre.
  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.aveugle > 0 || p.cligne > 0) continue;
    const dj = Math.hypot(p.x - joueur.x, p.y - joueur.y);
    const traque = p.alerte > 0 || p.charge > 0.04;
    // Traquée, elle ne se cache plus : son faisceau devient franchement
    // visible et de plus loin. Discrète, elle ne fait que se deviner de près,
    // pour garder le suspense des yeux dans le noir.
    if (!p.rayonsVue) continue;
    const proximite = clamp(1 - (dj - CASE * 2.6) / (CASE * 1.6), 0, 1);
    const force = traque ? 0.72 : 0.14 + proximite * 0.2;
    if (p.oeil) percerRond(tctx, p.x - cam.x, p.y - cam.y, PORTEE_OEIL, force, p.rayonsVue);
    else
      percerCone(
        ecran,
        tctx,
        zone,
        p.x,
        p.y,
        p.regard,
        PORTEE_VUE,
        0.42,
        force,
        p.rayonsVue,
      );
  }
  // LE PERÇAGE, EN UN SEUL COUP ET ADOUCI : voir `obscurite.ts`, qui choisit
  // entre la carte graphique et une réduction sans filtre.
  poserLObscurite(ecran);
  // Tout ce qui suit passe PAR-DESSUS la nuit : sur le calque `dessus`, quand
  // les calques sont en service (voir `CALQUES`), et sinon dans l'image.
  if (CALQUES) {
    effacer(ecran.dctx, ecran.DPR);
    ctx = ecran.dctx;
    ecran.ctx = ctx;
  }

  /* ---- ce qui reste visible par-dessus l'obscurité ---- */
  // On se souvient des OBJETS, jamais du terrain : le fil qu'on a tracé, les
  // lueurs déjà aperçues, la sortie une fois trouvée. Assez pour ne pas être
  // perdu, trop peu pour connaître le plan.
  if (partie.fil.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < partie.fil.length; i++) {
      // un `null` marque une téléportation (mort puis réapparition au seuil) :
      // relier les deux traçait un trait droit à travers les murs
      const de = partie.fil[i - 1];
      const vers = partie.fil[i];
      if (!de || !vers) continue;
      // jusqu'à neuf cents segments : on ne trace que ceux de l'écran
      if (
        (de.x < cam.x && vers.x < cam.x) ||
        (de.y < cam.y && vers.y < cam.y) ||
        (de.x > cam.x + W && vers.x > cam.x + W) ||
        (de.y > cam.y + H && vers.y > cam.y + H)
      )
        continue;
      const t = i / partie.fil.length;
      ctx.strokeStyle = rgba(f.couleur, 0.04 + t * 0.16);
      ctx.lineWidth = 1 + t * 1.6;
      ctx.beginPath();
      ctx.moveTo(de.x - cam.x, de.y - cam.y);
      ctx.lineTo(vers.x - cam.x, vers.y - cam.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const l of zone.lueurs) {
    if (l.prise || !l.vue) continue;
    ctx.fillStyle = rgba(BONUS[l.type].couleur, 0.42);
    ctx.beginPath();
    ctx.arc(l.x - cam.x, l.y - cam.y, 3.2, 0, TAU);
    ctx.fill();
  }
  for (const b of zone.braises) {
    ctx.strokeStyle = 'rgba(255,196,120,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x - cam.x, b.y - cam.y, 9, 0, TAU);
    ctx.stroke();
  }

  // Les torches éteintes restent devinables une fois croisées : ce sont des
  // repères, et savoir où rallumer fait partie du jeu.
  for (const t of zone.torches) {
    if (t.reste > 0 || !t.vue) continue;
    // Le même dessin qu'allumée, mais froid : on reconnaît l'objet, et on voit
    // qu'il ne brûle pas. Un trait vertical ne disait ni l'un ni l'autre.
    ctx.save();
    ctx.globalAlpha = 0.5;
    dessinerTorche(ecran, t, 0, temps);
    ctx.restore();
  }

  // CELLE QU'ON PEUT PRENDRE : un anneau qui bat, là où il faut poser le doigt.
  const aPrendre = joueur.torche ? null : torcheSousLaMain(partie);
  if (aPrendre) {
    const u = (temps * 0.9) % 1;
    const tx = aPrendre.x - cam.x;
    const ty = aPrendre.y - cam.y;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,214,140,0.9)';
    ctx.beginPath();
    ctx.arc(tx, ty, D.taille * 0.85, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,214,140,${0.7 * (1 - u)})`;
    ctx.beginPath();
    ctx.arc(tx, ty, D.taille * (0.85 + u * 0.7), 0, TAU);
    ctx.stroke();
  }

  // LES YEUX DANS LE NOIR. La seule chose qu'on distingue d'un inconnu. On
  // garde EXACTEMENT la géométrie des yeux éclairés — blanc de l'œil et
  // pupille décalée par le regard — pour que ce soit le même personnage, juste
  // sans son corps.
  // Mesuré : 57 % des PNJ à l'écran étaient masqués par un mur, ce qui vidait
  // l'effet. À travers une paroi ils restent perceptibles, mais bien plus
  // faibles et de moins loin : on sent une présence, on ne cartographie pas.
  for (const p of zone.persos) {
    const dj = Math.hypot(p.x - joueur.x, p.y - joueur.y);
    if (p.eclaire || estEclaire(partie, p.x, p.y)) continue;
    if (p.cligne > 0 || p.aveugle > 0) continue;
    // Tous les personnages existent dès la génération de la zone : aucun
    // n'apparaît en cours de route. On montre donc TOUS les yeux présents à
    // l'écran, sans limite de distance — c'est la carte des présences, et
    // c'est ce qui rend le noir habité plutôt que vide.
    const ex = p.x - cam.x,
      ey = p.y - cam.y;
    if (ex < -CASE || ey < -CASE || ex > W + CASE || ey > H + CASE) continue;
    const cache = !vueLibre(zone, p.x, p.y, joueur.x, joueur.y);
    const portee = Math.hypot(W, H);

    const a = (clamp(1 - dj / portee, 0, 1) * 0.5 + 0.35) * (cache ? 0.34 : 1);
    dessinerYeuxSeuls(ecran, p, D.taille, a);
  }

  // Et Falot soufflé : deux yeux qui flottent dans le noir, comme n'importe
  // quel inconnu d'ici. C'est tout ce que les autres verraient de lui, et
  // c'est tout ce que le joueur en garde.
  if (joueur.eteint && !vuParAutrui && partie.eclosion > 0.02)
    dessinerYeuxSeuls(ecran, joueur, D.taille * 1.06, 0.85 * partie.eclosion);

  // --- les gains qui montent vers la jauge, et les phrases du décor ---
  for (const f of partie.flottants) {
    ctx.save();
    ctx.textAlign = 'center';
    if (f.murmure) {
      // Un murmure apparaît en fondu et repart en fondu : il ne doit jamais
      // « claquer » à l'écran comme une notification.
      const a = clamp(Math.min(f.vie / 1.4, (f.max - f.vie) / 0.5), 0, 1) * 0.92;
      ctx.font = `italic 500 15px ${RECIT}`;
      const lignes = decouper(f.texte, 30);
      // Le bloc se construit VERS LE HAUT depuis son point d'ancrage, et il
      // est ramené dans l'écran : une phrase dite au bord de la carte partait
      // hors cadre, et une phrase dite sous les pieds recouvrait le visage.
      const sx = clamp(f.x - cam.x, 118, W - 118);
      const sy = f.y - cam.y;
      for (let i = 0; i < lignes.length; i++) {
        texteCerne(
          ecran,
          lignes[i],
          sx,
          sy + (i - lignes.length + 1) * 19,
          rgba(f.couleur, a),
          3,
        );
      }
    } else {
      // un gain : il saute, il reste le temps d'être lu, il s'efface
      const a = clamp((f.vie / f.max) * 2.2, 0, 1);
      const e = rebondir((f.max - f.vie) / 0.28);
      ctx.translate(f.x - cam.x, f.y - cam.y);
      ctx.scale(e, e);
      ctx.font = `900 17px ${TITRAGE}`;
      texteCerne(ecran, f.texte, 0, 0, rgba(f.couleur, a), 4);
    }
    ctx.restore();
  }

  // La jauge de chaque sentinelle, dessinée DANS son cône : il se remplit
  // depuis la pointe tant qu'on est dedans, et se vide dès qu'on en sort.
  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.charge <= 0.01) continue;
    const portee = PORTEE_VUE * p.charge;
    const g = ctx.createRadialGradient(
      p.x - cam.x,
      p.y - cam.y,
      0,
      p.x - cam.x,
      p.y - cam.y,
      portee,
    );
    g.addColorStop(0, `rgba(255,60,50,${0.06 + p.charge * 0.14})`);
    g.addColorStop(0.72, `rgba(255,66,52,${0.12 + p.charge * 0.3})`);
    g.addColorStop(1, `rgba(255,86,66,${0.2 + p.charge * 0.45})`);
    const pj = p.rayonsVue
      ? raccourcir(p.rayonsVue, portee)
      : portéesCone(zone, p.x, p.y, p.regard, portee, 0.42);
    // Le front n'est plus un trait : le dégradé s'assombrit vers l'extérieur,
    // donc la limite se lit comme une zone dense qui avance vers toi. Tout
    // reste du faisceau, rien n'est un contour.
    ctx.fillStyle = g;
    tracerCone(ctx, p.x - cam.x, p.y - cam.y, p.regard, 0.42, pj);
    ctx.fill();
  }
  if (zone.sortie.vue) {
    ctx.strokeStyle = ouverte ? 'rgba(255,233,168,0.65)' : 'rgba(255,233,168,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(zone.sortie.x - cam.x, zone.sortie.y - cam.y, zone.sortie.r * 1.23, 0, TAU);
    ctx.stroke();
    // une fois le quota atteint, une flèche au bord de l'écran pour ne pas
    // finir la zone à errer
    if (ouverte) flecheVers(ecran, zone.sortie.x, zone.sortie.y, '#ffe9a8', temps);
  }

  /* ---- halo chaud ---- */
  // Sur le calque `lueur`, fondu en `plus-lighter` dans la page : le même
  // `lighter` qu'avant, mais par-dessus la nuit posée à part.
  const pardessus = ctx;
  if (CALQUES) effacer(ecran.luctx, ecran.DPR);
  ctx = toileLueur(ecran);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const couleurLumiere = joueur.bonus ? BONUS[joueur.bonus].couleur : f.couleur;
  const chaud = ctx.createRadialGradient(jx, jy, 0, jx, jy, r);
  // C'EST ICI QUE LA PROGRESSION SE VOIT. Le halo ne change pas de couleur en
  // montant — il chauffe. Un Solaire éclaire deux fois et demie plus fort
  // qu'un Peureux, avec exactement le même bleu.
  chaud.addColorStop(0, rgba(couleurLumiere, Math.min(0.42, 0.14 * f.eclat)));
  chaud.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = chaud;
  tracerRond(ctx, jx, jy, joueur.rayonsHalo ?? [], r);
  ctx.fill();

  if (portee) {
    const gf = ctx.createRadialGradient(jx, jy, 0, jx, jy, portee);
    gf.addColorStop(0, rgba(couleurLumiere, Math.min(0.34, 0.12 * f.eclat)));
    gf.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gf;
    tracerCone(ctx, jx, jy, joueur.regard, cone, joueur.rayons ?? []);
    ctx.fill();
  }
  for (const b of zone.braises) {
    const gb = ctx.createRadialGradient(
      b.x - cam.x,
      b.y - cam.y,
      0,
      b.x - cam.x,
      b.y - cam.y,
      b.r,
    );
    gb.addColorStop(0, 'rgba(255,190,110,0.17)');
    gb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gb;
    // même polygone que le trou d'obscurité : les deux passes doivent
    // s'arrêter au même mur, sinon la chaleur bave toute seule au travers
    tracerRond(ctx, b.x - cam.x, b.y - cam.y, rayonsSource(zone, b, b.r), b.r);
    ctx.fill();
  }
  // le balayage rouge, en lumière additive : sans ça ce n'était qu'un trou
  // dans l'obscurité, on ne le lisait pas comme un faisceau
  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.aveugle > 0 || p.cligne > 0) continue;
    if (!p.rayonsVue) continue;
    const traque = p.alerte > 0 || p.charge > 0.04;
    const pr = p.oeil ? PORTEE_OEIL : PORTEE_VUE;
    const gr = ctx.createRadialGradient(
      p.x - cam.x,
      p.y - cam.y,
      0,
      p.x - cam.x,
      p.y - cam.y,
      pr,
    );
    gr.addColorStop(0, `rgba(255,90,74,${traque ? 0.2 : 0.07})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    const portees = p.rayonsVue;
    // traquée, la jauge dessine déjà un cône coloré par-dessus : inutile d'en
    // peindre un second, c'est un polygone dégradé plein écran de gagné
    if (!traque) {
      ctx.fillStyle = gr;
      if (p.oeil) tracerRond(ctx, p.x - cam.x, p.y - cam.y, portees, pr);
      else tracerCone(ctx, p.x - cam.x, p.y - cam.y, p.regard, 0.42, portees);
      ctx.fill();
    }
    // Pas de contour : tout doit rester du faisceau. Traquée, le cône est
    // simplement plus dense — la jauge par-dessus fait le reste.
    if (traque) {
      const g2 = ctx.createRadialGradient(
        p.x - cam.x,
        p.y - cam.y,
        0,
        p.x - cam.x,
        p.y - cam.y,
        pr,
      );
      g2.addColorStop(0, 'rgba(255,96,78,0.17)');
      g2.addColorStop(1, 'rgba(255,96,78,0)');
      ctx.fillStyle = g2;
      if (p.oeil) tracerRond(ctx, p.x - cam.x, p.y - cam.y, portees, pr);
      else tracerCone(ctx, p.x - cam.x, p.y - cam.y, p.regard, 0.42, portees);
      ctx.fill();
    }
  }
  for (const p of zone.persos) {
    if (!p.calme || p.eteint) continue;
    const rc = D.taille * 2.1;
    const gc = ctx.createRadialGradient(
      p.x - cam.x,
      p.y - cam.y,
      0,
      p.x - cam.x,
      p.y - cam.y,
      rc,
    );
    gc.addColorStop(0, 'rgba(168,240,200,0.2)');
    gc.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gc;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, rc, 0, TAU);
    ctx.fill();
  }
  for (const t of zone.torches) {
    if (t.reste <= 0) continue;
    const k = clamp(t.reste / (t.duree * 0.35), 0, 1);
    const rt = t.r * (0.55 + k * 0.45);
    const gt = ctx.createRadialGradient(
      t.x - cam.x,
      t.y - cam.y,
      0,
      t.x - cam.x,
      t.y - cam.y,
      rt,
    );
    gt.addColorStop(0, 'rgba(255,180,92,0.19)');
    gt.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gt;
    tracerRond(ctx, t.x - cam.x, t.y - cam.y, rayonsSource(zone, t, t.r), rt);
    ctx.fill();
  }
  for (const p of eclaires) {
    const pp = D.portee * 5;
    const gp = ctx.createRadialGradient(
      p.x - cam.x,
      p.y - cam.y,
      0,
      p.x - cam.x,
      p.y - cam.y,
      pp,
    );
    // un calmé éclaire en vert : c'est une lampe que le joueur a allumée,
    // elle doit se distinguer d'un simple relais de passage
    gp.addColorStop(
      0,
      rgba(p.calme ? '#a8f0c8' : COULEURS[p.emotion], p.calme ? 0.2 : 0.16),
    );
    gp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gp;
    tracerCone(ctx, p.x - cam.x, p.y - cam.y, p.regard, D.cone, p.rayonsRelais ?? []);
    ctx.fill();
  }
  ctx.restore();
  ctx = pardessus;

  // on se fait fixer : le bord de l'écran rougit
  const alerte = joueur.vu * (1 - joueur.souffle * 0.55);
  if (alerte > 0.02) {
    // concentré sur le bord : au centre on doit continuer à voir le jeu
    const v = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.42,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.62,
    );
    v.addColorStop(0, 'rgba(255,60,50,0)');
    v.addColorStop(1, `rgba(255,60,50,${clamp(alerte * 0.3, 0, 0.3)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  dessinerVidange(ecran, partie);
  dessinerFantomeManche(ecran, partie, temps);
  dessinerManche(ecran, partie);
  dessinerVisee(ecran, partie);
}

// `shadowBlur` sur du texte est ce qui coûte le plus cher de toute l'image :
// mesuré, les deux lignes du portail à elles seules prenaient 11 ms sur 60
// (processeur étranglé six fois), et elles sont dessinées à CHAQUE image. Un
// liseré sombre donne la même lisibilité pour presque rien.
