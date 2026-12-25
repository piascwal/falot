/**
 * Les DONNÉES du jeu : les cinq formes de Falot, ce que la pierre sait faire à
 * chaque palier, les trois émotions, les six humeurs et les lueurs à ramasser.
 *
 * Rien ici ne calcule quoi que ce soit. C'est volontaire : ces nombres sont
 * l'équilibrage du jeu, et les commentaires disent d'où ils viennent. Les
 * déplacer sans lire ce qui est écrit à côté, c'est refaire une mesure déjà
 * faite.
 */

export interface Forme {
  readonly nom: string;
  /**
   * LA MÊME POUR TOUTES. Falot passait de bleu à jaune, à vert, à orange, à
   * blanc : on lisait un changement de personnage là où il n'y a qu'une montée
   * en puissance. Il reste ce petit bleu inquiet du début, du premier étage au
   * dernier — ce qui grandit, c'est ce qu'il émet, pas ce qu'il est.
   */
  readonly couleur: string;
  /**
   * Ce que sa lumière pèse, de 1 à 2,6. Multiplie le halo chaud et l'aura qui
   * l'entoure : c'est LE signe de la progression, à la place de la couleur.
   */
  readonly eclat: number;
  /** Éclat à atteindre pour passer à cette forme. */
  readonly seuil: number;
  /** Multiplicateur du rayon de halo. */
  readonly halo: number;
  /** Portée du faisceau, en cases. 0 = pas de faisceau. */
  readonly portee: number;
  /** Demi-angle du faisceau, en radians. */
  readonly cone: number;
  readonly verbe: string;
  readonly texte: string;
}

/** Ce que la poche de pierres vaut, à chaque palier de forme. */
export interface RangPierre {
  readonly reserve: number;
  readonly delai: number;
  readonly couve?: boolean;
  readonly frappe?: boolean;
  readonly eclate?: boolean;
}

// Une forme = une couleur, un halo, et EXACTEMENT UN verbe de plus. C'est la
// règle : on ne découvre jamais deux mécaniques à la fois, sinon on n'en
// comprend aucune.
// Les seuils tiennent dans UNE zone, puisqu'on repart du faisceau à chaque fois.
// Ils sont calés sur le PLAFOND réellement mesuré d'une zone — tout ramasser,
// tout calmer, tout livrer : 108 en zone 1, 122 en zone 3, 177 en zone 6.
// On montait quatre formes en une poignée de secondes ; chaque palier demande
// maintenant un vrai bout de zone (25 %, 50 %, 80 % du plafond de la zone 1).
// Solaire est au-delà du plafond des deux premières zones : c'est une
// récompense de fin d'aventure, pas un passage obligé. Premier calage tenté à
// 30/70/120/180 : Ardent passait au-dessus du plafond de la zone 1 et Solaire
// au-dessus de celui de la zone 6 — deux formes purement décoratives.
/** Le bleu de Falot. Un seul, pour tous les paliers. */
const BLEU = '#8fd0ff';

export const FORMES: readonly Forme[] = [
  {
    nom: 'Peureux',
    couleur: BLEU,
    eclat: 1,
    seuil: 0,
    halo: 1.0,
    portee: 0,
    cone: 0,
    verbe: 'La pierre',
    texte:
      "Tu n'as qu'un halo minuscule — mais tu peux lancer une pierre devant toi. Un peu de ta lumière reste dessus : là où elle tombe, une lueur s'allume, et un Guet ira l'éteindre plutôt que toi. C'est toute ton arme.",
  },
  {
    nom: 'Curieux',
    couleur: BLEU,
    eclat: 1.35,
    seuil: 26,
    halo: 1.28,
    portee: 5.2,
    cone: 0.34,
    verbe: 'Le faisceau',
    texte:
      "Un faisceau s'ouvre devant toi. Il réveille les autres — un bonhomme éclairé relaie ta lumière avec son regard. Mais il porte loin : le Guet qu'il effleure sait aussitôt qu'il y a de la lumière à prendre par ici.",
  },
  {
    nom: 'Veilleur',
    couleur: BLEU,
    eclat: 1.7,
    seuil: 55,
    halo: 1.45,
    portee: 6.0,
    cone: 0.32,
    verbe: 'La pierre couve',
    texte:
      "Ta pierre ne retombe plus éteinte : là où elle tombe, elle se met à brûler pour toujours. Aucun Guet n'approche d'un feu plus grand que lui — tu poses tes abris à distance.",
  },
  {
    nom: 'Ardent',
    couleur: BLEU,
    eclat: 2.1,
    seuil: 88,
    halo: 1.62,
    portee: 7.0,
    cone: 0.3,
    verbe: 'La pierre frappe',
    texte:
      "Vise un rouge, touche-le : il est étourdi et perd ta trace. Ce n'est plus seulement un leurre, c'est de quoi ouvrir un passage à ton convoi.",
  },
  {
    nom: 'Solaire',
    couleur: BLEU,
    eclat: 2.6,
    seuil: 128,
    halo: 1.9,
    portee: 8.2,
    cone: 0.3,
    verbe: 'La pierre éclate',
    texte:
      "À l'impact, la pierre se brise en un éclat qui aveugle tous les Guets autour du point de chute : trop de lumière d'un coup, ils n'en prennent plus rien. Un seul lancer, et toute une salle cesse de te chercher.",
  },
];

// Tout le jeu tient sur UN bouton. Chaque forme ne donne pas un nouveau verbe
// à apprendre : elle enrichit le seul geste qu'on connaît déjà. La réserve
// grossit et le délai fond à chaque palier — c'est la progression qu'on sent
// en jouant, avant même de lire ce que la pierre fait de plus.
export const PIERRE: readonly RangPierre[] = [
  { reserve: 1, delai: 2.6 },
  { reserve: 2, delai: 1.9 },
  { reserve: 2, delai: 1.5, couve: true },
  { reserve: 3, delai: 1.2, couve: true, frappe: true },
  { reserve: 3, delai: 0.9, couve: true, frappe: true, eclate: true },
];

export const EMOTIONS = { PEUR: 'peur', COLERE: 'colere', CURIEUX: 'curieux' } as const;
export type Emotion = (typeof EMOTIONS)[keyof typeof EMOTIONS];

// Un visage ne dit pas QUI on est, il dit CE QUI SE PASSE. Trois humeurs, la
// même règle pour le joueur et pour les lumières qu'il escorte : on court, on
// marche, ou quelque chose nous a repérés. Avant, le peureux portait des
// sourcils d'intrigué en permanence et on ne lisait plus rien sur lui.
// INQUIET est la peur au repos : mêmes sourcils relevés, mêmes grands yeux,
// mais la bouche reste sage. La bouche ouverte qui tremble est réservée au
// vrai danger — sans cette nuance, un peureux tranquille hurlait en
// permanence et on ne voyait plus arriver le moment qui compte.
export const HUMEURS = {
  PEUR: 'peur',
  INQUIET: 'inquiet',
  INTRIGUE: 'intrigue',
  ACHARNE: 'acharne',
  VISEE: 'visee',
  APAISE: 'apaise',
} as const;
export type Humeur = (typeof HUMEURS)[keyof typeof HUMEURS];

// Le vert d'une lumière rallumée. Nommé une fois : il sert au corps qui se
// remplit, au personnage une fois calmé, et à ses particules.
export const RALLUME = '#a8f0c8';

// Le temps qu'il faut pour rallumer une lumière. C'est aussi la durée pendant
// laquelle on VOIT son corps se remplir : la barre de chargement, c'est elle.
export const DUREE_CALME = 1.1;

// UN FAISCEAU QUI PASSE SUFFIT. Il fallait le TENIR sur elle pendant tout ce
// temps, or Falot regarde où il marche : mesuré, un faisceau qui la croisait en
// une seconde ou moins ne la sauvait jamais, et rien ne disait qu'il l'avait
// touchée. Une fois prise, la flamme continue donc toute seule ce temps-là.
export const ELAN_CALME = 1;

// moitié de la vitesse de pointe du joueur : au-delà, on court vraiment
const SEUIL_COURSE = 150;

// `calme` distingue le repos serein du repos inquiet : une lumière qu'on n'a pas
// encore apprivoisée reste sur ses gardes.
export const humeurSelon = (
  p: { vx: number; vy: number },
  menace: boolean,
  calme: boolean,
): Humeur =>
  menace
    ? HUMEURS.PEUR
    : Math.hypot(p.vx, p.vy) > SEUIL_COURSE
      ? HUMEURS.ACHARNE
      : calme
        ? HUMEURS.INTRIGUE
        : HUMEURS.INQUIET;

export const COULEURS: Record<Emotion, string> = {
  [EMOTIONS.PEUR]: '#8fd0ff',
  [EMOTIONS.COLERE]: '#ff7a6b',
  [EMOTIONS.CURIEUX]: '#ffd479',
};

export interface Bonus {
  readonly couleur: string;
  /** Palier de forme à partir duquel cette lueur peut apparaître. */
  readonly forme: number;
  readonly duree: number;
  readonly nom: string;
  readonly phrase: string;
}

// Les lueurs à effet. Chacune n'apparaît qu'à partir d'une forme donnée :
// on n'introduit jamais un bonus avant que le joueur ait digéré le précédent.
// Chaque bonus porte sa propre phrase : un nom seul ne dit rien. Et chacun se
// VOIT sur le personnage — couleur du corps, du halo, particules — parce que
// le mot dans la barre du haut n'est pas là où le joueur regarde.
export const BONUS = {
  eclat: { couleur: '#ffe9a8', forme: 0, duree: 0, nom: 'Lueur', phrase: '' },
  // Les trois bonus parlent tous d'ESCORTE, sinon on les ramasse sans rien
  // sentir. Voilé cache le convoi entier, Hâte presse le convoi entier, et
  // Poche rend la poche intarissable le temps de dégager une route.
  poche: {
    couleur: '#b2bacc',
    forme: 0,
    duree: 6,
    nom: 'Poche',
    phrase: 'Poche intarissable — lance sans compter',
  },
  souffle: {
    couleur: '#8fd0ff',
    forme: 1,
    duree: 7,
    nom: 'Voilé',
    phrase: 'Voilé — ton convoi entier devient invisible',
  },
  hate: {
    couleur: '#a8f0c8',
    forme: 2,
    duree: 8,
    nom: 'Hâte',
    phrase: 'Hâte — tout le convoi file plus vite',
  },
} as const satisfies Record<string, Bonus>;

/** Les types de lueur qui existent : `eclat` et les trois bonus d'escorte. */
export type TypeLueur = keyof typeof BONUS;
