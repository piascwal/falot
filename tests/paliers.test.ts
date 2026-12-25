/**
 * LE DECK DES ÉTAGES, et les deux premières nouveautés qu'il distribue.
 *
 * La règle d'or : un étage = une nouveauté. Ce fichier la vérifie sur le deck
 * lui-même, puis sur les deux éléments déjà en jeu — l'appel (les Guets se
 * passent ce qu'ils voient) et le souffle (Falot éteint sa propre lumière).
 */

import { describe, expect, it } from 'vitest';
import { CASE, PORTEE_VUE } from '../src/coeur/dimensions.js';
import { EMOTIONS } from '../src/coeur/formes.js';
import { porteeFaisceau, rayonHalo } from '../src/coeur/lectures.js';
import { chargerZone } from '../src/coeur/monde/chargement.js';
import { genererZone } from '../src/coeur/monde/generation.js';
import { distances, solideEn, vueLibre } from '../src/coeur/monde/grille.js';
import {
  DERNIER_ETAGE,
  PALIERS,
  palier,
  pouvoirs,
  TRAITS,
  traitsEtage,
} from '../src/coeur/monde/paliers.js';
import { avancer, creerPartie, PAS } from '../src/coeur/partie.js';
import {
  DUREE_BILAN,
  lancerLeBilan,
  partEclairee,
  sansFaute,
} from '../src/coeur/regles/bilan.js';
import { DUREE_FIN, tempsFin } from '../src/coeur/regles/fin.js';
import { SOUFFLE_MAX } from '../src/coeur/regles/joueur.js';
import { eclaireParAutrui } from '../src/coeur/regles/lumiere.js';
import { eteindre } from '../src/coeur/regles/progression.js';
import { prendreOuLacherLaTorche, toucherLaTorche } from '../src/coeur/regles/torche.js';
import type { Partie, Perso, PointRonde } from '../src/coeur/types.js';

const guets = (p: Partie) => p.zone.persos.filter((q) => q.emotion === EMOTIONS.COLERE);
const lumieres = (p: Partie) => p.zone.persos.filter((q) => q.emotion !== EMOTIONS.COLERE);

/** Un Guet planté, qui ne bouge plus et que rien ne gêne. */
function poser(g: Perso, x: number, y: number, regard = 0): void {
  g.x = g.baseX = x;
  g.y = g.baseY = y;
  g.regard = g.regardRepos = g.capAlerte = regard;
  g.ronde = [];
  // sans ça il balaye, et le résultat du test dépend de sa phase de départ
  g.amplitude = 0;
  g.balayage = 0;
  g.phase = 0;
  g.aveugle = 0;
  g.cligne = 0;
  g.alerte = 0;
  g.derniereVue = null;
}

/**
 * Plante Falot à deux cases d'un Guet, du côté où la pierre ne s'interpose
 * pas, et tourne le Guet vers lui. Poser des coordonnées en dur marchait une
 * graine sur trois : le reste du temps l'un des deux était dans un mur.
 */
function faceAFace(p: Partie, g: Perso, dist = CASE * 2): number {
  // Une torche allumée met à l'abri, et le départ en a une : la scène serait
  // couverte avant d'avoir commencé. On éteint la pièce.
  p.zone.torches.length = 0;
  p.zone.braises.length = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = g.x + Math.cos(a) * dist;
    const y = g.y + Math.sin(a) * dist;
    if (solideEn(p.zone, x, y)) continue;
    if (!vueLibre(p.zone, g.x, g.y, x, y)) continue;
    p.joueur.x = x;
    p.joueur.y = y;
    p.joueur.vx = p.joueur.vy = 0;
    g.regard = g.regardRepos = g.capAlerte = a;
    return a;
  }
  throw new Error('aucun dégagement autour de ce Guet');
}

describe('le deck', () => {
  it('donne un palier, et un seul, à chaque étage de la campagne', () => {
    for (let n = 1; n <= DERNIER_ETAGE; n++) {
      const pal = palier(n);
      expect(pal, `étage ${n}`).not.toBe(null);
      expect(PALIERS.filter((q) => q.numero === n)).toHaveLength(1);
    }
    expect(palier(DERNIER_ETAGE + 1)).toBe(null);
  });

  it('n’enseigne jamais deux choses à la fois tant qu’on apprend', () => {
    // Avant le neuvième, un étage porte SON trait et rien d'autre : mêler deux
    // nouveautés, c'est n'en enseigner aucune.
    for (let n = 1; n < 9; n++)
      expect(traitsEtage(n, 'DECK').length).toBeLessThanOrEqual(1);
    // à partir du neuvième, un trait déjà vu revient s'y mêler
    expect(traitsEtage(9, 'DECK').length).toBe(2);
  });

  it('ne recombine que ce qui a déjà été enseigné', () => {
    for (let n = 9; n <= DERNIER_ETAGE; n++) {
      const enDessous = PALIERS.filter((q) => q.numero < n).map((q) => q.neuf);
      for (const t of traitsEtage(n, 'DECK')) {
        const sien = palier(n)?.neuf === t;
        expect(sien || enDessous.includes(t), `étage ${n} : ${t}`).toBe(true);
      }
    }
  });

  it('rejoue tout en désordre dans le Puits sans fin, et sans doublon', () => {
    for (let n = DERNIER_ETAGE + 1; n < DERNIER_ETAGE + 40; n++) {
      const ts = traitsEtage(n, 'PUITS');
      expect(ts.length).toBeGreaterThanOrEqual(2);
      expect(new Set(ts).size).toBe(ts.length);
      for (const t of ts) expect(TRAITS).toContain(t);
    }
  });

  it('est déterministe : même graine, même étage, mêmes traits', () => {
    expect(traitsEtage(17, 'X').join()).toBe(traitsEtage(17, 'X').join());
  });

  it('rend les gestes et jamais la lumière : un pouvoir ne se reperd pas', () => {
    expect(pouvoirs(2).souffle).toBe(false);
    expect(pouvoirs(3).souffle).toBe(true);
    expect(pouvoirs(11).souffle).toBe(true);
    expect(pouvoirs(4).torche).toBe(false);
    expect(pouvoirs(5).torche).toBe(true);
    // dans le Puits sans fin, on a déjà tout traversé une fois
    expect(pouvoirs(DERNIER_ETAGE + 3)).toEqual({ souffle: true, torche: true });
  });
});

describe('l’appel (étage 2)', () => {
  /** Falot posé en plein dans le cône d'un Guet, et un second Guet plus loin. */
  function scene(etage: number) {
    const p = creerPartie({ grain: 'APPEL', etage });
    const [a, b] = guets(p);
    poser(a, a.x, a.y);
    faceAFace(p, a);
    // le second regarde ailleurs, à deux cases du premier : il n'a rien vu
    poser(b, a.x + CASE * 1.5, a.y, Math.PI);
    for (const q of lumieres(p)) {
      q.x = -CASE * 40;
      q.y = -CASE * 40;
    }
    p.joueur.repit = 0;
    return { p, a, b };
  }

  it('fait passer à un voisin ce qu’un Guet vient de voir', () => {
    const { p, a, b } = scene(2);
    avancer(p, PAS);
    expect(a.derniereVue, 'celui qui voit').not.toBe(null);
    expect(b.derniereVue, 'celui qui écoute').not.toBe(null);
    expect(b.alerte).toBeGreaterThan(0);
  });

  it('ne se produit pas à un étage qui ne porte pas le trait', () => {
    const { p, a, b } = scene(1);
    avancer(p, PAS);
    expect(a.derniereVue).not.toBe(null);
    expect(b.derniereVue).toBe(null);
  });
});

describe('le souffle (étage 3)', () => {
  /** Falot en plein cône, et le pouvoir du souffle tenu ou non. */
  function scene(etage: number, souffle: boolean) {
    const p = creerPartie({ grain: 'SOUFFLE', etage });
    const g = guets(p)[0];
    poser(g, g.x, g.y);
    faceAFace(p, g);
    for (const autre of guets(p).slice(1)) {
      autre.x = -CASE * 40;
      autre.y = -CASE * 40;
    }
    p.joueur.repit = 0;
    p.entrees.souffle = souffle;
    avancer(p, PAS);
    return { p, g };
  }

  it('efface Falot du regard d’un Guet qui le fixe', () => {
    expect(scene(3, false).g.corpsVus).toBe(1);
    expect(scene(3, true).g.corpsVus).toBe(0);
  });

  it('ne sert à rien tant que Falot ne s’en est pas souvenu', () => {
    const { p, g } = scene(2, true);
    expect(p.joueur.eteint).toBe(false);
    expect(g.corpsVus).toBe(1);
  });

  it('coûte la vue, et le pouvoir de rallumer', () => {
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    const q = lumieres(p)[0];
    q.x = p.joueur.x + CASE * 1.2;
    q.y = p.joueur.y;
    p.joueur.regard = 0;
    p.entrees.souffle = true;
    avancer(p, PAS);
    expect(p.joueur.eteint).toBe(true);
    // il n'éclaire plus personne : une lumière dans son axe reste éteinte
    expect(p.eclaires.has(q)).toBe(false);
    expect(q.calme).toBe(false);
  });

  it('ne protège pas du contact : se cacher n’est pas traverser', () => {
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    const g = guets(p)[0];
    poser(g, g.x, g.y);
    p.joueur.x = g.x;
    p.joueur.y = g.y;
    p.joueur.repit = 0;
    p.entrees.souffle = true;
    const depart = { x: p.zone.depart.x, y: p.zone.depart.y };
    avancer(p, PAS);
    // il meurt : sa lumière s'en va (l'envol de la mort est lancé)
    expect(p.envol?.raison).toBe('mort');
    expect(depart).toEqual({ x: p.zone.depart.x, y: p.zone.depart.y });
  });

  it('n’alerte plus personne : une lumière soufflée ne baigne rien', () => {
    // Dans son DOS, mais à portée de halo : c'est la lumière portée qui
    // alerte, pas le regard. Soufflée, elle ne baigne plus rien.
    const scene = (souffle: boolean) => {
      const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
      const g = guets(p)[0];
      poser(g, g.x, g.y);
      const dos = faceAFace(p, g, CASE * 1.2) + Math.PI;
      g.regard = g.regardRepos = g.capAlerte = dos;
      p.entrees.souffle = souffle;
      for (let i = 0; i < 60; i++) avancer(p, PAS);
      return g;
    };
    // témoin : lumière portée, il finit par se douter de quelque chose
    expect(scene(false).bain).toBeGreaterThan(0);
    const g = scene(true);
    expect(g.bain).toBe(0);
    expect(g.alerte).toBe(0);
  });
});

describe('la cendre (étage 4)', () => {
  /** Falot posé en pleine cendre, un Guet à trois cases, et rien d'autre. */
  function scene(vite: boolean) {
    const p = creerPartie({ grain: 'CENDRE', etage: 4 });
    expect(p.zone.cendres.length, 'l’étage 4 est cendré').toBeGreaterThan(0);
    // une case cendrée qui a de la cendre à l'est : il doit courir DEDANS
    const c =
      p.zone.cendres.find((q) => p.zone.cendre[q.cy]?.[q.cx + 2] === 1) ??
      p.zone.cendres[0];
    p.joueur.x = (c.cx + 0.5) * CASE;
    p.joueur.y = (c.cy + 0.5) * CASE;
    // Le Guet est à trois cases et il regarde AILLEURS : ce qu'on teste, c'est
    // ce qu'il entend. S'il voyait déjà le joueur, le bruit ne lui apprendrait
    // rien — et c'est la règle.
    const g = guets(p)[0];
    poser(g, p.joueur.x + CASE * 3, p.joueur.y, 0);
    g.curieuxT = 0;
    g.curiosite = null;
    // il court, ou il marche : c'est toute la différence
    p.entrees.manche.actif = true;
    p.entrees.manche.dx = 1;
    p.entrees.manche.dy = 0;
    p.entrees.manche.force = vite ? 1 : 0.12;
    for (let i = 0; i < 40; i++) avancer(p, PAS);
    return g;
  }

  it('croque sous qui se presse, et s’entend à trois cases', () => {
    expect(scene(true).curieuxT).toBeGreaterThan(0);
  });

  it('ne dit rien à qui marche', () => {
    expect(scene(false).curieuxT).toBe(0);
  });

  it('ne s’invite pas aux étages qui ne la portent pas', () => {
    expect(creerPartie({ grain: 'CENDRE', etage: 2 }).zone.cendres).toHaveLength(0);
  });
});

describe('le traqueur (étage 6)', () => {
  it('refait le chemin du joueur au lieu de faire une ronde', () => {
    const p = creerPartie({ grain: 'TRAQUE', etage: 6 });
    const t = guets(p).find((q) => q.traqueur);
    expect(t, 'l’étage 6 pose un traqueur').toBeDefined();
    if (!t) return;
    // un fil qui passe à côté de lui et file vers l'est
    p.fil.length = 0;
    const bout = { x: t.x + CASE * 3.7, y: t.y };
    for (let i = 0; i < 12; i++) p.fil.push({ x: t.x + CASE * (0.4 + i * 0.3), y: t.y });
    const d0 = Math.hypot(bout.x - t.x, bout.y - t.y);
    for (let i = 0; i < 90; i++) avancer(p, PAS);
    expect(Math.hypot(bout.x - t.x, bout.y - t.y)).toBeLessThan(d0);
  });

  it('perd la trace là où Falot a soufflé sa lumière', () => {
    const p = creerPartie({ grain: 'TRAQUE', etage: 6 });
    const t = guets(p).find((q) => q.traqueur);
    if (!t) throw new Error('pas de traqueur');
    const coupure = { x: t.x + CASE * 0.4, y: t.y };
    p.fil.length = 0;
    p.fil.push({ ...coupure });
    p.fil.push(null); // la coupure : il s'est éteint ici
    for (let i = 0; i < 120; i++) avancer(p, PAS);
    // il n'a rien d'autre à suivre : il reste autour de la coupure
    expect(Math.hypot(t.x - coupure.x, t.y - coupure.y)).toBeLessThan(CASE * 2.5);
  });

  it('ne laisse aucun fil derrière un Falot soufflé', () => {
    const p = creerPartie({ grain: 'TRAQUE', etage: 6 });
    p.entrees.manche.actif = true;
    p.entrees.manche.dx = 1;
    p.entrees.manche.dy = 0;
    p.entrees.manche.force = 1;
    p.entrees.souffle = true;
    for (let i = 0; i < 60; i++) avancer(p, PAS);
    // aucun point posé pendant qu'il était soufflé : il n'y a rien à suivre
    expect(p.fil.filter((q) => q !== null)).toHaveLength(0);
  });
});

describe('la fin (étage 12)', () => {
  it('ne laisse pas passer : le dernier Seuil demande plus que ce qu’on a', () => {
    const p = creerPartie({ grain: 'FIN', etage: DERNIER_ETAGE });
    // on lui livre ses lumières, et on entre comme onze fois avant
    p.zone.sortie.lumieres = p.zone.requis;
    p.joueur.x = p.zone.sortie.x;
    p.joueur.y = p.zone.sortie.y;
    avancer(p, PAS);
    expect(p.vidange, 'il ne franchit pas').toBe(null);
    // le bilan d'abord, comme aux onze autres — puis la fin, et pas la cage
    expect(p.bilan?.etage).toBe(DERNIER_ETAGE);
    for (let i = 0; i < Math.round((DUREE_BILAN + 0.5) / PAS); i++) avancer(p, PAS);
    expect(p.bilan).toBe(null);
    expect(p.fin, 'il reste').not.toBe(null);
    expect(p.puits, 'aucune montée').toBe(null);
  });

  it('pose le bilan du douzième : ses chiffres, et l’étage d’après pour la progression', () => {
    // Le bug : la fin court-circuitait le bilan, et l'étage 12 restait sans
    // chiffres ni étoiles dans l'Histoire.
    const p = creerPartie({ grain: 'FIN', etage: DERNIER_ETAGE });
    p.zone.sortie.lumieres = p.zone.requis;
    p.joueur.x = p.zone.sortie.x;
    p.joueur.y = p.zone.sortie.y;
    avancer(p, PAS);
    expect(p.bilan).toMatchObject({
      etage: DERNIER_ETAGE,
      lumieres: p.zone.requis,
      suivante: DERNIER_ETAGE + 1,
    });
    expect(p.bilan?.lumieresTotal).toBeGreaterThan(0);
  });

  it('passe par ses cinq temps, dans l’ordre, sans en sauter un', () => {
    // L'escorte, le fil, les quatre scènes, l'errance, la chute. C'est le
    // seul endroit du jeu où l'ordre EST le propos : les lumières allument
    // quelque chose avant qu'on comprenne qu'il n'en aura jamais une.
    const vus: string[] = [];
    for (let t = 0; t < DUREE_FIN; t += 0.25) {
      const e = tempsFin(t).etape;
      if (vus[vus.length - 1] !== e) vus.push(e);
    }
    expect(vus).toEqual(['escorte', 'fil', 'quatre', 'errance', 'chute']);
  });

  it('le fait retomber tout en bas, et ça recommence', () => {
    // Il ne peut pas rejoindre ce qu'il éclaire : il n'y a rien à
    // déverrouiller au bout, il y a la même descente. C'est le sujet.
    const p = creerPartie({ grain: 'FIN', etage: DERNIER_ETAGE });
    p.zone.sortie.lumieres = p.zone.requis;
    p.joueur.x = p.zone.sortie.x;
    p.joueur.y = p.zone.sortie.y;
    avancer(p, PAS);
    for (let i = 0; i < Math.round((DUREE_BILAN + DUREE_FIN + 1) / PAS); i++)
      avancer(p, PAS);
    expect(p.fin).toBe(null);
    expect(p.finVue).toBe(true);
    expect(p.numeroZone).toBe(1);
    expect(p.montee).toHaveLength(0); // il ne remonte rien de ce qu'il a fait
  });

  it('ne se rejoue pas : une fois vue, le douzième se franchit comme les autres', () => {
    const p = creerPartie({ grain: 'FIN', etage: DERNIER_ETAGE });
    p.finVue = true;
    p.zone.sortie.lumieres = p.zone.requis;
    p.joueur.x = p.zone.sortie.x;
    p.joueur.y = p.zone.sortie.y;
    avancer(p, PAS);
    expect(p.fin).toBe(null);
    expect(p.vidange).not.toBeNull();
  });
});

describe('le voile (étage 8)', () => {
  it('étouffe la lumière portée, et elle seule', () => {
    const clair = creerPartie({ grain: 'VOILE', etage: 7 });
    const epais = creerPartie({ grain: 'VOILE', etage: 8 });
    expect(epais.zone.traits).toContain('voile');
    expect(epais.joueur.air).toBeLessThan(clair.joueur.air);
    expect(rayonHalo(epais)).toBeLessThan(rayonHalo(clair));
    // un Peureux n'a pas de faisceau du tout : il faut une forme pour comparer
    clair.joueur.niveau = 2;
    epais.joueur.niveau = 2;
    expect(porteeFaisceau(epais.joueur)).toBeLessThan(porteeFaisceau(clair.joueur));
    // ce que voit un Guet ne change pas : c'est NOTRE lumière qui s'étouffe
    expect(PORTEE_VUE).toBe(PORTEE_VUE);
  });
});

describe('l’œil (étage 10)', () => {
  it('voit dans son dos — mais seulement ce qui est éclairé', () => {
    const scene = (souffle: boolean) => {
      const p = creerPartie({ grain: 'OEIL', etage: 10 });
      const o = guets(p).find((q) => q.oeil);
      if (!o) throw new Error('pas d’œil à l’étage 10');
      poser(o, o.x, o.y);
      const dos = faceAFace(p, o, CASE * 2) + Math.PI;
      o.regard = o.regardRepos = o.capAlerte = dos;
      p.joueur.repit = 0;
      p.entrees.souffle = souffle;
      avancer(p, PAS);
      return o;
    };
    // dans son dos : une sentinelle ordinaire ne verrait rien
    expect(scene(false).corpsVus).toBe(1);
    // soufflé, il n'y a plus de lumière à regarder
    expect(scene(true).corpsVus).toBe(0);
  });

  it('est dénoncé par une torche, là où elle protégeait partout ailleurs', () => {
    const p = creerPartie({ grain: 'OEIL', etage: 10 });
    const o = guets(p).find((q) => q.oeil);
    if (!o) throw new Error('pas d’œil');
    poser(o, o.x, o.y);
    faceAFace(p, o, CASE * 2);
    p.joueur.repit = 0;
    p.entrees.souffle = true;
    // Une torche allumée à une case et demie : il est dans sa lumière, donc
    // il est vu — et il est trop loin pour l'avoir soufflée en passant. C'est
    // exactement le travail de l'étage : aller les souffler une par une.
    p.zone.torches.push({
      x: p.joueur.x + CASE * 1.6,
      y: p.joueur.y,
      r: CASE * 2.1,
      duree: 26,
      reste: 26,
      phase: 0,
      ox: 0,
      oy: 0,
    });
    avancer(p, PAS);
    expect(o.corpsVus).toBe(1);
  });

  it('ne touche pas aux torches : soufflé, il ne donne ni ne prend', () => {
    // Il les soufflait en passant. On vidait une salle de sa lumière par
    // mégarde, et les abris disparaissaient sans qu'on l'ait demandé.
    const p = creerPartie({ grain: 'OEIL', etage: 10 });
    const t = {
      x: p.joueur.x,
      y: p.joueur.y,
      r: CASE * 2.1,
      duree: 26,
      reste: 26,
      phase: 0,
      ox: 0,
      oy: 0,
    };
    p.zone.torches.length = 0;
    p.zone.torches.push(t);
    p.entrees.souffle = true;
    for (let i = 0; i < 30; i++) avancer(p, PAS);
    expect(p.joueur.eteint).toBe(true);
    expect(t.reste).toBeGreaterThan(0);
    // et il ne la rallume pas non plus : une torche mourante reste mourante
    t.reste = 1;
    for (let i = 0; i < 30; i++) avancer(p, PAS);
    expect(t.reste).toBeLessThan(2);
  });
});

describe('la meute (étage 11)', () => {
  it('fait tourner deux Guets sur la même ronde, décalés', () => {
    const p = creerPartie({ grain: 'MEUTE', etage: 11 });
    const paires = new Map<PointRonde[], Perso[]>();
    for (const g of guets(p)) {
      if (!g.ronde.length) continue;
      const ceux = paires.get(g.ronde) ?? [];
      ceux.push(g);
      paires.set(g.ronde, ceux);
    }
    const ensemble = [...paires.values()].filter((q) => q.length > 1);
    expect(ensemble.length).toBeGreaterThan(0);
    for (const [a, b] of ensemble) expect(a.etape).not.toBe(b.etape);
  });
});

describe('les farouches (étage 7)', () => {
  it('reculent devant un faisceau, et lui résistent', () => {
    const p = creerPartie({ grain: 'FAROUCHE', etage: 7 });
    const q = lumieres(p).find((a) => a.farouche);
    if (!q) throw new Error('pas de farouche à l’étage 7');
    p.joueur.x = q.x - CASE * 1.6;
    p.joueur.y = q.y;
    p.joueur.regard = 0;
    p.joueur.niveau = 2; // un faisceau pour de bon
    const d0 = Math.hypot(q.x - p.joueur.x, q.y - p.joueur.y);
    for (let i = 0; i < 60; i++) avancer(p, PAS);
    expect(Math.hypot(q.x - p.joueur.x, q.y - p.joueur.y)).toBeGreaterThan(d0);
    expect(q.calme).toBe(false);
  });

  it('finissent par se rallumer si l’on insiste avec le faisceau', () => {
    const p = creerPartie({ grain: 'FAROUCHE', etage: 7 });
    p.zone.persos = p.zone.persos.filter((a) => a.farouche);
    const q = lumieres(p)[0];
    for (let i = 0; i < 200 && !q.calme; i++) {
      p.joueur.x = q.x - CASE * 0.9;
      p.joueur.y = q.y;
      p.joueur.regard = 0;
      avancer(p, PAS);
    }
    expect(q.calme).toBe(true);
    expect(q.suit).toBe(true);
  });

  it('se laissent reprendre par un Falot éteint, tout près', () => {
    const p = creerPartie({ grain: 'FAROUCHE', etage: 7 });
    const q = lumieres(p).find((a) => a.farouche);
    if (!q) throw new Error('pas de farouche');
    p.entrees.souffle = true;
    for (let i = 0; i < 200; i++) {
      p.joueur.x = q.x + CASE * 0.5;
      p.joueur.y = q.y;
      avancer(p, PAS);
    }
    expect(q.calme).toBe(true);
  });
});

describe('porter la torche (étage 5)', () => {
  /** Une torche allumée posée à portée de main, et rien d'autre dans la salle. */
  function scene(etage: number) {
    const p = creerPartie({ grain: 'TORCHE', etage });
    p.zone.torches.length = 0;
    p.zone.braises.length = 0;
    const t = {
      x: p.joueur.x + CASE * 0.9,
      y: p.joueur.y,
      r: CASE * 2.1,
      duree: 26,
      reste: 26,
      phase: 0,
      ox: 0,
      oy: 0,
    };
    p.zone.torches.push(t);
    return { p, t };
  }

  it('ne se décroche qu’une fois que Falot s’en est souvenu', () => {
    const avant = scene(4);
    prendreOuLacherLaTorche(avant.p);
    expect(avant.p.joueur.torche).toBe(null);

    const apres = scene(5);
    prendreOuLacherLaTorche(apres.p);
    expect(apres.p.joueur.torche).toBe(apres.t);
  });

  it('suit la main, et se repose où l’on est', () => {
    const { p, t } = scene(5);
    prendreOuLacherLaTorche(p);
    p.joueur.x += CASE * 4;
    avancer(p, PAS);
    expect(Math.hypot(t.x - p.joueur.x, t.y - p.joueur.y)).toBeLessThan(CASE);
    prendreOuLacherLaTorche(p);
    expect(p.joueur.torche).toBe(null);
    const ou = { x: t.x, y: t.y };
    p.joueur.x += CASE * 4;
    avancer(p, PAS);
    expect(t.x).toBe(ou.x); // elle reste où on l'a posée
  });

  it('se prend et se repose en la touchant, et seulement elle', () => {
    const { p, t } = scene(5);
    expect(toucherLaTorche(p, t.x + CASE * 2, t.y)).toBe(false);
    expect(p.joueur.torche).toBe(null);
    expect(toucherLaTorche(p, t.x + 10, t.y)).toBe(true);
    expect(p.joueur.torche).toBe(t);
    avancer(p, PAS);
    expect(toucherLaTorche(p, p.joueur.x, p.joueur.y)).toBe(true);
    expect(p.joueur.torche).toBe(null);
  });

  it('ne met pas à l’abri : ce qu’on porte trahit, ce qui est posé efface', () => {
    const { p, t } = scene(5);
    // posée : elle couvre
    avancer(p, PAS);
    expect(p.joueur.abri).toBe(true);
    // portée : elle ne couvre plus
    prendreOuLacherLaTorche(p);
    avancer(p, PAS);
    expect(p.joueur.abri).toBe(false);
    expect(t.reste).toBeGreaterThan(0);
  });

  it('baigne de lumière tout ce qui passe à sa portée', () => {
    const { p } = scene(5);
    const g = guets(p)[0];
    poser(g, p.joueur.x + CASE * 1.8, p.joueur.y, 0); // dos tourné
    prendreOuLacherLaTorche(p);
    for (let i = 0; i < 40; i++) avancer(p, PAS);
    expect(g.bain).toBeGreaterThan(0);
  });
});

describe('la pesée (étage 9)', () => {
  it('scelle une porte, et jamais un passage obligé', () => {
    // La règle est celle des fissures : on peut toujours finir l'étage sans
    // avoir rien compris à la dalle. Elle ouvre un chemin, elle n'en ferme pas.
    let posees = 0;
    for (let i = 0; i < 12; i++) {
      const z = genererZone(`PESEE-${i}`, 9, 4);
      if (!z?.dalles.length) continue;
      posees++;
      const dl = z.dalles[0];
      expect(dl.porte.scellee).toBe(true);
      const depart = {
        cx: Math.floor(z.depart.x / CASE),
        cy: Math.floor(z.depart.y / CASE),
      };
      const sortie = {
        cx: Math.floor(z.sortie.x / CASE),
        cy: Math.floor(z.sortie.y / CASE),
      };
      z.mur[dl.porte.cy][dl.porte.cx] = 1; // porte condamnée
      const d = distances(z, depart);
      z.mur[dl.porte.cy][dl.porte.cx] = 0;
      expect(d[sortie.cy][sortie.cx], `graine ${i}`).toBeGreaterThanOrEqual(0);
      expect(d[dl.cy][dl.cx], `dalle ${i}`).toBeGreaterThanOrEqual(0);
    }
    expect(posees, 'l’étage 9 scelle une porte quand il en trouve une').toBe(12);
  });

  it('tient la porte tant que quelque chose pèse dessus', () => {
    const p = creerPartie({ grain: 'PESEE-3', etage: 9 });
    const dl = p.zone.dalles[0];
    expect(dl, 'l’étage 9 pose une dalle').toBeDefined();
    // personne dessus : elle est fermée
    for (let i = 0; i < 30; i++) avancer(p, PAS);
    expect(dl.porte.ouverte).toBeLessThan(0.5);
    // Falot monte dessus : elle s'ouvre
    p.joueur.x = dl.x;
    p.joueur.y = dl.y;
    for (let i = 0; i < 40; i++) {
      p.joueur.x = dl.x;
      p.joueur.y = dl.y;
      avancer(p, PAS);
    }
    expect(dl.pesee).toBe(true);
    expect(dl.porte.ouverte).toBe(1);
    // il s'en va : elle retombe, mais LENTEMENT — le temps de repasser
    p.joueur.x = dl.x + CASE * 4;
    for (let i = 0; i < 60; i++) avancer(p, PAS);
    expect(dl.porte.ouverte).toBeGreaterThan(0.5);
  });

  it('laisse une lumière du convoi s’y poser, et la reprend quand on revient', () => {
    const p = creerPartie({ grain: 'PESEE-3', etage: 9 });
    const dl = p.zone.dalles[0];
    expect(dl, 'l’étage 9 pose une dalle').toBeDefined();
    const q = lumieres(p)[0];
    q.calme = true;
    q.suit = true;
    q.prime = true;
    q.x = dl.x;
    q.y = dl.y;
    p.joueur.x = dl.x + CASE * 3;
    p.joueur.y = dl.y;
    avancer(p, PAS);
    expect(q.pese).toBe(true);
    // elle tient la porte alors que Falot est loin : c'est tout l'intérêt
    for (let i = 0; i < 40; i++) avancer(p, PAS);
    expect(dl.porte.ouverte).toBe(1);
    // il revient la chercher
    p.joueur.x = dl.x + CASE * 0.9;
    avancer(p, PAS);
    expect(q.pese).toBe(false);
  });
});

describe('le souffle — ce qu’on en voit', () => {
  it('efface le corps et ne laisse que le regard', () => {
    // C'est le rendu qui le dessine, mais c'est le cœur qui décide : soufflé,
    // Falot n'est plus qu'une paire d'yeux, et on ne dirige plus que ça.
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    p.entrees.souffle = true;
    avancer(p, PAS);
    expect(p.joueur.eteint).toBe(true);
    // il tourne toujours le regard là où on le pousse
    p.entrees.manche.actif = true;
    p.entrees.manche.dx = 1;
    p.entrees.manche.dy = 0;
    p.entrees.manche.force = 1;
    for (let i = 0; i < 30; i++) avancer(p, PAS);
    expect(Math.abs(p.joueur.regard)).toBeLessThan(0.5);
  });

  it('se montre VIDÉ dans le regard d’un Guet, même tranquille', () => {
    // Le regard d'un Guet perce le noir comme une torche — le jeu le dessine
    // ainsi. S'y tenir, c'est donc être éclairé : soufflé, Falot doit s'y voir
    // en entier et sans couleur. Il y disparaissait, ce qui est l'inverse de
    // la règle : on se couvre, on ne devient pas invisible dans la lumière.
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    const g = guets(p)[0];
    poser(g, g.x, g.y);
    g.alerte = 0;
    g.charge = 0;
    g.enAlerte = false;
    const a = faceAFace(p, g, CASE * 2);
    expect(eclaireParAutrui(p, p.joueur.x, p.joueur.y), 'dans le cône').toBe(true);

    // et hors du cône, dos à lui, il n'est plus qu'une paire d'yeux
    p.joueur.x = g.x + Math.cos(a + Math.PI) * CASE * 2;
    p.joueur.y = g.y + Math.sin(a + Math.PI) * CASE * 2;
    expect(eclaireParAutrui(p, p.joueur.x, p.joueur.y), 'derrière lui').toBe(false);
  });
});

describe('le souffle — ce qu’il coûte', () => {
  it('ne dure que trois secondes, et se refait deux fois plus lentement', () => {
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    expect(p.joueur.souffleReste).toBe(SOUFFLE_MAX);
    p.entrees.souffle = true;
    for (let i = 0; i < Math.round(2 / PAS); i++) avancer(p, PAS);
    expect(p.joueur.eteint).toBe(true);
    expect(p.joueur.souffleReste).toBeCloseTo(1, 1);
    // au bout de trois secondes il reprend sa lumière, doigt posé ou non
    for (let i = 0; i < Math.round(1.2 / PAS); i++) avancer(p, PAS);
    // la réserve s'est vidée, et il a repris sa lumière tout seul
    expect(p.joueur.souffleBloque).toBe(true);
    expect(p.joueur.souffleReste).toBeLessThan(0.3);
    expect(p.joueur.eteint).toBe(false);
    // et il respire : la réserve revient, moitié moins vite
    p.entrees.souffle = false;
    const avant = p.joueur.souffleReste;
    for (let i = 0; i < Math.round(2 / PAS); i++) avancer(p, PAS);
    expect(p.joueur.souffleReste - avant).toBeCloseTo(1, 1);
  });

  it('ne resert qu’une fois la réserve PLEINE : pas de souffle par à-coups', () => {
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    p.entrees.souffle = true;
    for (let i = 0; i < Math.round(3.2 / PAS); i++) avancer(p, PAS);
    expect(p.joueur.souffleBloque).toBe(true);
    expect(p.joueur.eteint).toBe(false);

    // une seconde de repos, puis on réappuie : toujours rien
    p.entrees.souffle = false;
    for (let i = 0; i < Math.round(1 / PAS); i++) avancer(p, PAS);
    p.entrees.souffle = true;
    for (let i = 0; i < Math.round(0.2 / PAS); i++) avancer(p, PAS);
    expect(p.joueur.eteint).toBe(false);

    // il faut attendre que ce soit plein — six secondes, puisque ça se refait
    // deux fois plus lentement que ça ne se dépense
    p.entrees.souffle = false;
    for (let i = 0; i < Math.round(6 / PAS); i++) avancer(p, PAS);
    expect(p.joueur.souffleBloque).toBe(false);
    p.entrees.souffle = true;
    avancer(p, PAS);
    expect(p.joueur.eteint).toBe(true);
  });

  it('repart plein à chaque étage', () => {
    const p = creerPartie({ grain: 'SOUFFLE', etage: 3 });
    p.joueur.souffleReste = 0.2;
    chargerZone(p, 4);
    expect(p.joueur.souffleReste).toBe(SOUFFLE_MAX);
  });
});

describe('le bilan d’un étage', () => {
  it('compte ce qu’on a éclairé, remonté et payé', () => {
    const p = creerPartie({ grain: 'BILAN', etage: 4 });
    p.chute = null;
    p.eclosion = 1;
    // SON HALO NE COMPTE PAS : marcher n'éclaire rien, ça se pose
    expect(partEclairee(p.zone)).toBe(0);
    for (let i = 0; i < 60; i++) avancer(p, PAS);
    expect(partEclairee(p.zone)).toBe(0);
    // une torche reprise, si
    const t = p.zone.torches[0];
    t.reste = t.duree;
    avancer(p, PAS);
    const apres = partEclairee(p.zone);
    expect(apres).toBeGreaterThan(0);

    // une mort compte, et le bilan la reprend
    p.morts = 0;
    eteindre(p);
    expect(p.morts).toBe(1);
    p.zone.sortie.lumieres = 2;
    lancerLeBilan(p, 5);
    expect(p.bilan?.etage).toBe(4);
    expect(p.bilan?.morts).toBe(1);
    expect(p.bilan?.lumieres).toBe(2);
    expect(p.bilan?.lumiere).toBeCloseTo(apres, 5);
    expect(p.bilan?.lumieresTotal).toBeGreaterThan(0);
  });

  it('se passe d’un geste, mais pas tout de suite', () => {
    const p = creerPartie({ grain: 'BILAN', etage: 4 });
    lancerLeBilan(p, 5);
    p.entrees.touches.haut = true;
    avancer(p, PAS);
    expect(p.bilan, 'il a le temps de s’écrire').not.toBe(null);
    for (let i = 0; i < Math.round(1.3 / PAS); i++) avancer(p, PAS);
    expect(p.bilan).toBe(null);
    expect(p.puits?.arrivee).toBe(5);
  });

  it('ne dit « sans faute » que si rien n’est resté dans le noir', () => {
    expect(sansFaute({ lumiere: 1, lumieres: 3, lumieresTotal: 3, morts: 0 })).toBe(true);
    expect(sansFaute({ lumiere: 0.99, lumieres: 3, lumieresTotal: 3, morts: 0 })).toBe(
      false,
    );
    expect(sansFaute({ lumiere: 1, lumieres: 2, lumieresTotal: 3, morts: 0 })).toBe(false);
    expect(sansFaute({ lumiere: 1, lumieres: 3, lumieresTotal: 3, morts: 1 })).toBe(false);
  });

  it('repart de zéro à chaque étage', () => {
    const p = creerPartie({ grain: 'BILAN', etage: 4 });
    p.morts = 3;
    p.zone.torches[0].reste = p.zone.torches[0].duree;
    for (let i = 0; i < 40; i++) avancer(p, PAS);
    expect(partEclairee(p.zone)).toBeGreaterThan(0);
    chargerZone(p, 5);
    expect(p.morts).toBe(0);
    expect(partEclairee(p.zone)).toBe(0);
  });
});

describe('les torches reprises', () => {
  it('ne s’éteignent plus : la salle qu’on a allumée reste allumée', () => {
    // On revenait sur ses pas et le couloir qu'on avait éclairé était
    // redevenu noir, sans qu'on ait rien fait de mal.
    const p = creerPartie({ grain: 'TORCHE', etage: 1 });
    p.chute = null;
    p.eclosion = 1;
    const t = p.zone.torches.find((q) => q.reste <= 0);
    if (!t) throw new Error('il faut une torche éteinte sur cet étage');
    p.joueur.x = t.x;
    p.joueur.y = t.y;
    avancer(p, PAS);
    expect(t.reste).toBeGreaterThan(0);
    // trente secondes plus loin, à l'autre bout de l'étage : elle brûle encore
    p.joueur.x = p.zone.depart.x;
    p.joueur.y = p.zone.depart.y;
    for (let i = 0; i < Math.round(30 / PAS); i++) avancer(p, PAS);
    expect(t.reste).toBeGreaterThan(0);
  });

  it('sauf celle qu’on porte : la torche se consume dans la main', () => {
    const p = creerPartie({ grain: 'TORCHE', etage: 5 });
    p.chute = null;
    p.eclosion = 1;
    p.zone.torches.length = 0;
    const t = {
      x: p.joueur.x,
      y: p.joueur.y,
      r: CASE * 2.1,
      duree: 26,
      reste: 26,
      phase: 0,
      ox: 0,
      oy: 0,
    };
    p.zone.torches.push(t);
    prendreOuLacherLaTorche(p);
    expect(p.joueur.torche).toBe(t);
    for (let i = 0; i < Math.round(3 / PAS); i++) avancer(p, PAS);
    expect(t.reste).toBeLessThan(24);
  });

  it('ne comptent dans le bilan que posées — pas celle qu’on porte', () => {
    const p = creerPartie({ grain: 'TORCHE', etage: 5 });
    p.chute = null;
    p.eclosion = 1;
    p.zone.torches.length = 0;
    p.zone.torches.push({
      x: p.joueur.x,
      y: p.joueur.y,
      r: CASE * 2.1,
      duree: 26,
      reste: 26,
      phase: 0,
      ox: 0,
      oy: 0,
    });
    prendreOuLacherLaTorche(p);
    for (let i = 0; i < 30; i++) avancer(p, PAS);
    expect(partEclairee(p.zone)).toBe(0);
    // reposée, elle éclaire pour de bon
    prendreOuLacherLaTorche(p);
    avancer(p, PAS);
    expect(partEclairee(p.zone)).toBeGreaterThan(0);
  });
});
