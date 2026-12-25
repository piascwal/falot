/**
 * LA RÈGLE, et toutes celles qui en découlent.
 *
 * Entrer dans le faisceau d'un Guet ne te fait pas repérer : ça le met en
 * alerte, et une zone rouge se met à grandir depuis lui le long de son cône.
 * Tant que ce front ne t'a pas rattrapé, tu peux encore sortir. S'il
 * t'atteint — ou si tu le touches — c'est fini. La distance fait donc le délai
 * toute seule, sans aucune formule.
 *
 * Et ce qu'il cherche, ce n'est pas toi : c'est de la LUMIÈRE. Un Guet veut
 * éteindre le monde et vider la tienne — donc ce que tu portes t'expose, et une
 * flamme trop grande pour lui te protège.
 *
 * Le convoi, lui, souffle sa lumière dès qu'un Guet se doute de quelque chose
 * (voir `souffler`) : on se fait prendre pour ce qu'on porte, pas pour ceux
 * qu'on emmène. Les lumières restaient sinon des corps à voir, et escorter revenait
 * à traîner des projecteurs.
 */

import { CASE, D, PORTEE_OEIL, PORTEE_VUE } from '../dimensions.js';
import { BONUS, DUREE_CALME, ELAN_CALME, EMOTIONS, RALLUME } from '../formes.js';
import {
  aBonus,
  aTrait,
  coneFaisceau,
  porteeFaisceau,
  rangPierre,
  rayonHalo,
} from '../lectures.js';
import { dansLeCone, vueLibre } from '../monde/grille.js';
import { DERNIER_ETAGE } from '../monde/paliers.js';
import { emettre, onde } from '../particules.js';
import { ETEINTS, REPLIQUES } from '../textes.js';
import type { Partie, Perso, Point, Zone } from '../types.js';
import { montrerToast, murmurer } from '../voix.js';
import { lancerLeBilan } from './bilan.js';
import { aLAbri, estEclaire, prochedUneBraise } from './lumiere.js';
import { eteindre, gagnerEclat, paniquer, ramasser } from './progression.js';
import { ouvrirLeSeuil } from './seuil.js';
import { majTorche } from './torche.js';

/** Le temps qu'une lumière doit rester sur un Guet pour qu'il se doute. */
const BAIN_ALERTE = 0.35;

/**
 * Et le temps qu'il faut pour qu'il quitte son poste et vienne. Entre les deux,
 * il est en alerte mais il reste là où il était : il balaye à gauche et à
 * droite, sans se retourner vers nous. Un Guet qui fonce dès qu'un faisceau
 * l'effleure ne laisse aucune porte de sortie — c'était trop punitif.
 */
const BAIN_TRAQUE = 1.6;

/** Jusqu'où un Guet passe le mot à un autre (étage 2, « l'appel »). */
const PORTEE_APPEL = CASE * 5;

/**
 * LA CENDRE (étage 4). Au-dessus de cette vitesse, le sol brûlé croque sous le
 * pied. Le seuil est à peu près la moitié de la vitesse de pointe : marcher est
 * silencieux, courir s'entend. Et ça s'entend à travers la pierre — un bruit ne
 * demande pas de ligne de vue.
 */
const VITESSE_CRAQUE = 165;
const DELAI_CRAQUE = 0.4;
const PORTEE_CRAQUE = CASE * 6;

/** Le sol a-t-il brûlé ici ? */
function surCendre(zone: Zone, x: number, y: number): boolean {
  const cx = Math.floor(x / CASE);
  const cy = Math.floor(y / CASE);
  return !!zone.cendre[cy]?.[cx];
}

/**
 * Le craquement. Il ATTIRE, il n'efface rien : c'est le contraire d'une pierre,
 * qui fait lâcher à un Guet ce qu'il tenait. Là, on donne un indice de plus à
 * quelqu'un qui cherchait déjà.
 */
function craquer(partie: Partie): void {
  const { joueur, zone } = partie;
  emettre(partie, joueur.x, joueur.y + D.taille * 0.4, '#b2bacc', 5, 34);
  onde(partie, joueur.x, joueur.y, CASE * 1.2, '#b2bacc');
  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.livre || p.aveugle > 0) continue;
    if (Math.hypot(p.x - joueur.x, p.y - joueur.y) > PORTEE_CRAQUE) continue;
    if (p.charge > 0.05) continue; // il te tient déjà : le bruit n'apprend rien
    p.curiosite = { x: joueur.x, y: joueur.y };
    p.curieuxT = Math.max(p.curieuxT, 2.4);
    p.alerte = Math.max(p.alerte, 1.6);
  }
}

/**
 * La lumière que le joueur PORTE touche-t-elle ce Guet ? Le halo, ou le
 * faisceau — pas les torches ni les braises : celles-là sont posées, elles font
 * partie de la pièce, et c'est justement ce qui en fait des abris.
 */
function toucheParLaLumiere(partie: Partie, p: Perso): boolean {
  const { joueur, zone } = partie;
  const d = Math.hypot(p.x - joueur.x, p.y - joueur.y);
  // La torche portée est de la lumière qui SE DÉPLACE, et la plus grande de
  // toutes : elle
  // baigne tout ce qui passe à sa portée. C'est le prix du passage en force.
  if (joueur.torche && joueur.torche.reste > 0 && d < joueur.torche.r) return true;
  if (d < rayonHalo(partie) && vueLibre(zone, joueur.x, joueur.y, p.x, p.y)) return true;
  const portee = porteeFaisceau(joueur);
  return (
    portee > 0 &&
    dansLeCone(joueur.x, joueur.y, joueur.regard, p.x, p.y, portee, coneFaisceau(joueur)) &&
    vueLibre(zone, joueur.x, joueur.y, p.x, p.y)
  );
}

export function majRegles(partie: Partie, dt: number): void {
  const { joueur, zone } = partie;
  for (const l of zone.lueurs) {
    if (l.prise) continue;
    if (Math.hypot(l.x - joueur.x, l.y - joueur.y) < D.taille * 0.9) {
      ramasser(partie, l);
      continue;
    }
    // mémoire des points d'intérêt : on se souvient des objets, pas du terrain
    if (!l.vue && estEclaire(partie, l.x, l.y)) l.vue = true;
  }
  if (!zone.sortie.vue && estEclaire(partie, zone.sortie.x, zone.sortie.y))
    zone.sortie.vue = true;

  // Arriver sur un portail fermé sans savoir ce qu'il attend, c'est rester
  // planté devant. On le dit une fois, la première fois qu'on s'en approche.
  if (
    !partie.premieres.seuil &&
    zone.sortie.lumieres < zone.requis &&
    Math.hypot(zone.sortie.x - joueur.x, zone.sortie.y - joueur.y) < CASE * 2.4
  ) {
    partie.premieres.seuil = true;
    montrerToast(
      partie,
      `Le Seuil est vide — il s'ouvre quand ${zone.requis} lumières s'y tiennent`,
    );
  }

  for (const t of zone.torches) {
    // UNE TORCHE REPRISE NE S'ÉTEINT PLUS. Elle brûlait vingt-six secondes
    // puis mourait : on revenait sur ses pas et la salle qu'on avait allumée
    // était redevenue noire, sans qu'on ait rien fait de mal. C'est le joueur
    // qui l'a rallumée ; elle lui reste.
    t.reste = Math.max(t.reste, 0);
    // On se souvient d'une torche croisée, allumée ou non : c'est un repère, et
    // savoir où aller rallumer fait partie du jeu. (Le POC posait ce drapeau
    // dans le rendu ; c'est de la mémoire de jeu, sa place est ici.)
    if (Math.hypot(t.x - joueur.x, t.y - joueur.y) < CASE * 3) t.vue = true;
    // et elle crache quelques braises, tant qu'elle brûle
    if (t.reste > 0 && partie.hasard() < 0.1) {
      emettre(partie, t.x, t.y, '#ffb45c', 1, 26);
    }
    // Une case et demie, pas trois quarts de case : la torche est décalée vers
    // sa paroi, et à 0,75 il fallait lui rentrer dedans au pixel près. On
    // passait à côté d'un abri sans le reprendre, sans jamais savoir pourquoi.
    // celle qu'on tient ne se reprend pas et ne se souffle pas : elle brûle
    // dans la main jusqu'au bout, et c'est tout le marché
    if (t === joueur.torche) continue;
    // SOUFFLÉ, IL NE TOUCHE À RIEN. Il a essayé d'éteindre les torches en
    // passant : une salle qu'on pouvait vider de sa lumière par mégarde, et
    // des abris qui disparaissaient sans qu'on l'ait demandé. Couvert, il ne
    // donne plus de lumière — il n'en prend pas non plus.
    if (joueur.eteint) continue;
    const dt2 = Math.hypot(t.x - joueur.x, t.y - joueur.y);
    if (dt2 < CASE * 1.15 && t.reste <= 0) {
      emettre(partie, t.x, t.y, '#ffb45c', 8, 55);
      t.reste = t.duree;
    }
  }

  // Les points de reprise. À la mort on repart à l'entrée de la salle en
  // cours, pas au seuil de l'étage : la mort doit coûter des secondes, pas de
  // la patience. Un niveau écrit à la main en pose un par salle ; les zones
  // tirées au sort n'en ont aucun et repartent du seuil, comme avant.
  for (const rp of zone.reprises) {
    if (rp.pris || Math.hypot(rp.x - joueur.x, rp.y - joueur.y) > CASE * 0.85) continue;
    rp.pris = true;
    zone.depart = { x: rp.x, y: rp.y };
    emettre(partie, rp.x, rp.y, '#ffe9a8', 10, 45);
    onde(partie, rp.x, rp.y, CASE * 1.5, '#ffe9a8');
  }

  // Les murmures : de la matière narrative posée exactement là où elle est
  // pertinente, et jamais en travers du chemin.
  for (const m of zone.murmures) {
    if (m.dit || Math.hypot(m.x - joueur.x, m.y - joueur.y) > CASE * 1.4) continue;
    m.dit = true;
    murmurer(partie, m.x, m.y - CASE * 0.95, m.texte);
  }

  // Une lumière qu'on ne peut pas encore rallumer laisse le joueur tourner autour
  // d'elle sans comprendre ce qu'elle attend. Elle le dit — une fois, et
  // seulement tant qu'on n'a pas de faisceau, c'est-à-dire tant que c'est vrai.
  if (!porteeFaisceau(joueur) && !joueur.eteint) {
    for (const p of zone.persos) {
      if (p.emotion === EMOTIONS.COLERE || p.calme || p.livre || p.aDit) continue;
      if (Math.hypot(p.x - joueur.x, p.y - joueur.y) > CASE * 2.4) continue;
      p.aDit = true;
      murmurer(
        partie,
        p.x,
        p.y - D.taille * 1.9,
        ETEINTS[partie.numEteint++ % ETEINTS.length],
        '#8fd0ff',
        p,
      );
    }
  }

  // Regarder un bonhomme assez longtemps le calme — n'importe lequel, pas
  // seulement les peureux. Il passe au vert et SON FAISCEAU DEVIENT
  // PERMANENT : c'est ce qui donne enfin un rôle aux personnages non joués.
  // Une lampe qu'on gagne en la regardant, et qu'on choisit où allumer.
  for (const p of zone.persos) {
    if (p.emotion === EMOTIONS.COLERE || p.calme || p.livre) continue;
    // Une FAROUCHE a trop vu de lumière : le faisceau la fait reculer (voir
    // `majPersos`), et il lui faut le double du temps. Mais IL MARCHE : un
    // étage entier où éclairer quelqu'un ne le sauve plus ne se lisait pas
    // comme une nuance, il se lisait comme un jeu cassé. Le bon geste reste
    // celui de l'étage 3 : venir tout près, éteint, et c'est fait d'un coup.
    const enDouceur =
      p.farouche &&
      joueur.eteint &&
      Math.hypot(p.x - joueur.x, p.y - joueur.y) < CASE * 1.15;
    if (p.eclaire) {
      // LE CONTACT SE VOIT TOUT DE SUITE : elle sursaute et jette des
      // étincelles, avant même d'avoir commencé à se remplir.
      if (p.elan <= 0) {
        p.vsy += 5;
        p.vsx -= 5;
        emettre(partie, p.x, p.y - D.taille * 0.3, RALLUME, 9, 95);
        onde(partie, p.x, p.y, CASE * 0.75, RALLUME);
      }
      p.elan = ELAN_CALME;
    } else p.elan = Math.max(0, p.elan - dt);
    if (!enDouceur && p.elan <= 0) continue;
    p.compteCalme += p.farouche && !enDouceur ? dt / 2 : dt;
    if (p.compteCalme > DUREE_CALME) {
      p.calme = true;
      p.suit = true;
      p.rang = zone.persos.filter((q) => q.suit).length; // sa place dans la file
      // Une lumière ne paie QU'UNE FOIS. Paniquer et mourir remettent `calme` à
      // faux, donc recalmer la même lumière repayait 6 d'éclat à chaque tour :
      // mesuré, une seule lumière rapportait 30 d'éclat en cinq recalmages, sans
      // aucune limite. C'est ce qui faisait monter les formes bien plus vite
      // que le plafond d'une zone ne l'autorise. La récupérer reste gagnant —
      // on récupère sa cargaison et ses dix points de livraison.
      if (!p.prime) {
        p.prime = true;
        gagnerEclat(partie, 6);
      }
      emettre(partie, p.x, p.y - D.taille * 0.7, '#a8f0c8', 12, 80);
      // La règle, une fois. Ensuite ce sont eux qui parlent : une phrase
      // au-dessus de la tête, sans bouton, pendant qu'on continue de jouer.
      if (!partie.regleDite[p.emotion]) {
        partie.regleDite[p.emotion] = true;
        montrerToast(
          partie,
          p.emotion === EMOTIONS.PEUR
            ? 'Il te suit — mais seulement dans ta lumière'
            : 'Il te suit et éclaire devant lui',
        );
      }
      const pool = REPLIQUES[p.emotion];
      if (pool)
        murmurer(
          partie,
          p.x,
          p.y - D.taille * 1.9,
          pool[partie.numReplique++ % pool.length],
          '#a8f0c8',
          p,
        );
    }
  }

  // LA RÈGLE. Entrer dans le faisceau ne te fait pas repérer : ça met la
  // sentinelle en alerte, et une zone rouge se met à grandir depuis elle le
  // long de son cône. Tant que ce front ne t'a pas rattrapé, tu peux encore
  // sortir. S'il t'atteint — ou si tu la touches — c'est fini. La distance
  // fait donc le délai toute seule, sans aucune formule.
  if (joueur.repit > 0) joueur.repit -= dt;
  // Celle qu'il porte ne le couvre pas : ce qui est posé efface, ce qu'on
  // porte trahit. La torche éloigne les Guets, elle ne le cache d'aucun.
  const abri = aLAbri(zone, joueur.x, joueur.y, joueur.torche);
  joueur.abri = abri; // lu par le visage : voir `humeurDuJoueur`
  // Calculé UNE fois par image et non par sentinelle : la question ne dépend
  // que de la position de la lumière, pas de qui la regarde.
  for (const q of zone.persos) {
    q.abri = q.emotion !== EMOTIONS.COLERE && q.suit && !q.livre && aLAbri(zone, q.x, q.y);
  }
  // quelques motes tièdes qui montent : le calme a son bruit de fond
  if (abri && partie.hasard() < dt * 7) {
    emettre(
      partie,
      joueur.x + (partie.hasard() - 0.5) * D.taille * 1.4,
      joueur.y + D.taille * 0.3,
      '#ffd9a0',
      1,
      30,
    );
  }
  // Le sol brûlé croque sous qui se presse. Marcher ne coûte rien ; courir
  // dans la cendre revient à lancer une pierre sur soi-même.
  if (aTrait(zone, 'cendre') && surCendre(zone, joueur.x, joueur.y)) {
    if (Math.hypot(joueur.vx, joueur.vy) > VITESSE_CRAQUE) {
      partie.craque -= dt;
      if (partie.craque <= 0) {
        partie.craque = DELAI_CRAQUE;
        craquer(partie);
      }
    }
  } else partie.craque = 0;

  let pire = 0,
    traque = false;
  // L'APPEL (étage 2). Ils n'ont qu'un seul regard, et ils se le passent :
  // celui qui voit quelque chose le dit à ses voisins. On récolte les points
  // pendant la boucle et on les distribue après — prévenir un Guet déjà
  // parcouru dans la même image ferait dépendre le résultat de l'ordre de la
  // liste, et la même partie ne se rejouerait pas deux fois pareil.
  const appels: Point[] = [];
  const appel = aTrait(zone, 'appel');

  for (const p of zone.persos) {
    if (p.emotion !== EMOTIONS.COLERE || p.livre) continue;

    // Hystérésis sur l'abri : une sentinelle arrêtée pile au bord d'une braise
    // basculait alerte / pas alerte plusieurs fois par seconde. Elle entre
    // dans l'état « gênée » plus loin qu'elle n'en sort.
    // Pendant qu'elle va voir un bruit, elle ne cherche plus personne. C'est
    // tout l'intérêt de la pierre : il ne détourne pas seulement son regard, il
    // lui fait lâcher ce qu'elle tenait.
    p.gene =
      p.aveugle > 0 ||
      p.curieuxT > 0 ||
      prochedUneBraise(zone, p.x, p.y, p.gene ? 1.12 : 0.95);

    const d = Math.hypot(joueur.x - p.x, joueur.y - p.y);
    if (d < D.taille && joueur.repit <= 0 && p.aveugle <= 0) {
      eteindre(partie);
      return;
    }

    // Ce que la sentinelle peut voir : toi ET ton convoi. C'est le cœur de
    // l'arbitrage — chaque lumière que tu escortes est une silhouette de plus
    // dans le faisceau, et la jauge monte d'autant plus vite.
    const exposable = (q: { x: number; y: number }) => {
      if (p.gene || p.cligne > 0) return false;
      const dq = Math.hypot(q.x - p.x, q.y - p.y);
      // L'ŒIL ne balaye pas : il regarde tout autour de lui, à la ronde. Ce
      // n'est plus une question d'angle, c'est une question de lumière.
      if (p.oeil) return dq <= PORTEE_OEIL && vueLibre(zone, p.x, p.y, q.x, q.y);
      return (
        dq <= PORTEE_VUE &&
        dansLeCone(p.x, p.y, p.regard, q.x, q.y, PORTEE_VUE, 0.42) &&
        vueLibre(zone, p.x, p.y, q.x, q.y)
      );
    };

    /**
     * EST-CE QUE CE CORPS LUI APPARAÎT ?
     *
     * Pour une sentinelle ordinaire : une lumière POSÉE efface (c'est l'abri),
     * une lumière soufflée aussi. Pour un œil, c'est l'inverse exact — il
     * cherche ce qui est éclairé, donc la torche qui te protégeait partout
     * ailleurs te dénonce ici. Il faut la souffler, et te souffler avec.
     */
    const apparait = (eteintCorps: boolean, abriCorps: boolean) =>
      p.oeil ? !eteintCorps || abriCorps : !eteintCorps && !abriCorps;

    // Voilé couvre le convoi autant que le joueur : c'est ce qui en fait un
    // bonus d'escorte, et c'est le seul moment du jeu où l'on peut traverser
    // un faisceau à cinq sans rien perdre.
    const voile = aBonus(joueur, 'souffle');
    // Un Guet ne voit pas les corps, il voit des lampes : une lampe soufflée
    // n'est plus rien pour lui. Le contact, lui, tue toujours — se cacher
    // n'est pas traverser.
    const joueurVu =
      !voile && apparait(joueur.eteint, abri) && joueur.repit <= 0 && exposable(joueur);
    /**
     * LE SOUFFLE DU CONVOI NE LE SAUVE PLUS D'UN FAISCEAU.
     *
     * Il l'empêche d'être repéré de LOIN — une sentinelle qui n'a rien
     * remarqué ne voit pas des lampes éteintes. Il n'efface pas une âme qui
     * entre dans le cône d'un Guet qui se doute DÉJÀ de quelque chose : celui-
     * là sait qu'il y a de la lumière par ici, et il regarde les corps.
     *
     * Sans cette exception, le convoi était intouchable et on pouvait le
     * mesurer : dès la première image où un Guet l'apercevait, tout le convoi
     * s'éteignait, la jauge du Guet retombait, il se rallumait, et ça bouclait
     * indéfiniment. `paniquer` ci-dessous n'était jamais atteint — le code
     * promettait « on perd la cargaison, pas la partie » et ça n'arrivait pas.
     *
     * `p.alerte` vaut encore ce qu'il valait à l'image précédente : c'est bien
     * « un Guet déjà en alerte », pas celui que cette âme-ci vient d'alerter.
     * Falot, lui, garde son souffle entier — c'est sa règle à lui, et elle ne
     * bouge pas.
     */
    const dejaEnAlerte = p.alerte > 0;
    const convoi = voile
      ? []
      : zone.persos.filter(
          (q) =>
            q.suit &&
            !q.livre &&
            apparait(dejaEnAlerte ? false : q.eteint, q.abri) &&
            exposable(q),
        );
    const corps = (joueurVu ? 1 : 0) + convoi.length;
    p.corpsVus = corps; // exposé pour les mesures

    if (corps > 0) {
      traque = true;
      p.alerte = 2.8;
      // IL SAIT OÙ. Un Guet qui détecte quelque chose cesse de balayer et se
      // dirige vers l'endroit : c'est au joueur de s'en aller. Avant, il
      // fouillait au hasard dans la direction de son regard, et on pouvait
      // rester planté à trois cases de lui sans qu'il ne vienne jamais.
      const cible = joueurVu ? joueur : convoi[0];
      if (cible) {
        p.derniereVue = { x: cible.x, y: cible.y };
        if (appel) appels.push({ x: cible.x, y: cible.y });
      }
      p.charge = Math.min(1, p.charge + 0.34 * corps * dt);

      // Le front rouge rattrape quelqu'un : le joueur est éliminé, mais une
      // âme du convoi est VIDÉE ET REPRISE — elle perd sa lumière, elle sort
      // du convoi et elle s'enfuit. On perd la cargaison, pas la partie : il
      // faut retourner la calmer, ce qui coûte du temps plutôt que de punir
      // sèchement.
      const front = p.charge * PORTEE_VUE;
      if (joueurVu && front >= d) {
        eteindre(partie);
        return;
      }
      for (const q of convoi) {
        if (front < Math.hypot(q.x - p.x, q.y - p.y)) continue;
        paniquer(partie, q);
      }
    } else {
      const cache = !vueLibre(zone, p.x, p.y, joueur.x, joueur.y);
      p.charge = Math.max(0, p.charge - (cache ? 0.7 : 0.45) * dt);
    }

    // TA LUMIÈRE TE DÉSIGNE. Un Guet veut éteindre le monde : ce qui brille
    // l'appelle. Ton halo ou ton faisceau qui le baigne ne te fait pas repérer
    // — sa jauge ne monte pas — mais il sait qu'il y a de la lumière par ici,
    // et il vient voir.
    //
    // Deux garde-fous, mesurés : il faut que la lumière S'ATTARDE (un faisceau
    // qui balaye en passant ne compte pas), et qu'elle vienne d'assez près.
    // Sans eux, escorter devenait impossible — le faisceau pointe forcément là
    // où l'on va, donc droit sur ce qu'on veut éviter : 4 essais sur 20
    // aboutissaient.
    const baigne =
      !p.gene && p.aveugle <= 0 && d < PORTEE_VUE * 1.6 && toucheParLaLumiere(partie, p);
    p.bain = baigne ? p.bain + dt : Math.max(0, p.bain - dt * 2);
    // La lumière ALERTE, elle ne dénonce pas. Trois crans, dans cet ordre :
    //   — elle effleure : rien ;
    //   — elle s'attarde (0,35 s) : il se doute. Il cesse sa ronde, devient
    //     rouge, prend son point d'interrogation, et balaye là où il est ;
    //   — elle insiste (1,6 s) : il quitte son poste et vient voir.
    // C'est le cône, lui, qui déclenche la traque tout de suite (plus haut) :
    // là il a vu, et il sait où.
    if (p.bain > BAIN_ALERTE) p.alerte = Math.max(p.alerte, 2.2);
    if (p.bain > BAIN_TRAQUE) p.derniereVue = { x: joueur.x, y: joueur.y };
    pire = Math.max(pire, p.charge);
  }

  // On fait passer le mot. Il ne porte pas loin — cinq cases, et à travers la
  // pierre : ce n'est pas un cri, c'est un regard qui se transmet. Le voisin
  // n'a rien vu, lui : il se doute et il vient voir, comme si la lumière
  // l'avait baigné.
  for (const ou of appels) {
    for (const q of zone.persos) {
      if (q.emotion !== EMOTIONS.COLERE || q.livre || q.aveugle > 0) continue;
      if (Math.hypot(q.x - ou.x, q.y - ou.y) > PORTEE_APPEL) continue;
      q.alerte = Math.max(q.alerte, 2.6);
      q.derniereVue = { x: ou.x, y: ou.y };
    }
  }

  // Le halo suit la jauge la plus pleine : la lumière rétrécit à mesure qu'une
  // sentinelle te verrouille, et revient quand tu lui échappes. Une seule
  // idée, deux lectures.
  // La pierre ne sert que si on se souvient qu'il existe au moment où il
  // servirait. Quand un regard commence à nous tenir, le bouton se signale —
  // trois fois par partie au plus, et jamais deux fois sans être ressorti du
  // danger entre-temps.
  if (pire > 0.28 && !partie.nudgeArme && partie.nudgePierre < 3) {
    partie.nudgeArme = true;
    partie.nudgePierre++;
    partie.signaux.pierre++;
  } else if (pire < 0.05) partie.nudgeArme = false;

  joueur.souffle = 1 - pire;
  joueur.vu += ((traque ? 1 : 0) - joueur.vu) * Math.min(1, 6 * dt);
  // Ce que TOUT LE MONDE ressent : être dans un faisceau, ou simplement
  // savoir qu'un rouge cherche. C'est ce drapeau qui met la peur sur les
  // visages, celui du joueur comme ceux du convoi.
  partie.menace =
    traque ||
    zone.persos.some(
      (p) => p.emotion === EMOTIONS.COLERE && !p.livre && p.aveugle <= 0 && p.alerte > 0,
    );
  if (traque && partie.hasard() < dt * 6) {
    emettre(partie, joueur.x, joueur.y - D.taille * 0.75, '#ff7a6b', 1, 40, 'trait');
  }

  if (joueur.bonus && joueur.bonusT > 0) {
    const leBonus = BONUS[joueur.bonus];
    joueur.bonusT -= dt;
    // traînée continue à la couleur du bonus : on voit qu'il est actif même
    // sans regarder la barre du haut
    if (partie.hasard() < dt * 14) {
      emettre(
        partie,
        joueur.x + (partie.hasard() - 0.5) * D.taille,
        joueur.y + (partie.hasard() - 0.5) * D.taille,
        leBonus.couleur,
        1,
        18,
      );
    }
    if (joueur.bonusT <= 0) joueur.bonus = null; // sa jauge se vide, c'est assez
  }

  majTorche(partie, dt);

  // Les pierres reviennent un par un, au rythme du palier atteint.
  const rang = rangPierre(joueur);
  if (joueur.pierres < rang.reserve) {
    joueur.pierreDispo += dt / rang.delai;
    if (joueur.pierreDispo >= 1) {
      joueur.pierres++;
      joueur.pierreDispo = 0;
    }
  } else joueur.pierreDispo = 0;

  // Livraison : tout membre du convoi qui touche le portail y entre.
  for (const q of zone.persos) {
    if (!q.suit || q.livre) continue;
    if (Math.hypot(zone.sortie.x - q.x, zone.sortie.y - q.y) > zone.sortie.r) continue;
    q.livre = true;
    q.suit = false;
    zone.sortie.lumieres++;
    gagnerEclat(partie, 10);
    emettre(partie, zone.sortie.x, zone.sortie.y, '#ffe9a8', 16, 110);
    onde(partie, zone.sortie.x, zone.sortie.y, CASE * 2.6, '#ffe9a8');
    montrerToast(
      partie,
      zone.sortie.lumieres >= zone.requis
        ? 'Le portail est chargé — entre'
        : `Lumière livrée — ${zone.sortie.lumieres}/${zone.requis}`,
    );
  }

  // On attend que le convoi soit RENTRÉ avant de changer de zone : le joueur
  // arrive au portail en même temps que ses suiveurs, et sans cette attente
  // les lumières amenées en plus du quota restaient dehors et étaient perdues.
  const enAspiration = zone.persos.some(
    (q) =>
      q.suit &&
      !q.livre &&
      Math.hypot(zone.sortie.x - q.x, zone.sortie.y - q.y) < CASE * 2.6,
  );
  if (
    zone.sortie.lumieres >= zone.requis &&
    !enAspiration &&
    Math.hypot(zone.sortie.x - joueur.x, zone.sortie.y - joueur.y) < zone.sortie.r
  ) {
    // LE DERNIER SEUIL. Il a livré tout ce qu'il devait, il entre comme onze
    // fois avant — et cette fois le portail en demande plus. Il ne reste que
    // lui. (Une fois la fin vue, le Puits sans fin recommence à s'ouvrir
    // normalement : on redescend pour jouer, plus pour finir.)
    //
    // LE BILAN D'ABORD, la fin ensuite. Le douzième sautait droit à la fin, et
    // son bilan n'était jamais posé : ni chiffres à l'écran, ni trace gardée,
    // donc pas d'étoiles pour le seul étage qui en méritait le plus. Le bilan
    // le montre vu de haut comme les onze autres, et c'est lui qui passe la
    // main à la fin (`bilan.ts`).
    if (partie.numeroZone === DERNIER_ETAGE && !partie.finVue)
      lancerLeBilan(partie, DERNIER_ETAGE + 1);
    else ouvrirLeSeuil(partie);
  }
}
