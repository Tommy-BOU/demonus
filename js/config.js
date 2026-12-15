/* ============================================================
   Config du jeu : constantes de réglage et boucle roguelite.
   Chaque scène importe ce dont elle a besoin d'ici.
   ============================================================ */

/* ----- Version ----- */
export const VERSION = 'v2'; // badge du menu : permet de vérifier que le
                             // navigateur ne sert pas un vieux cache

/* ----- Dimensions & grille ----- */
export const LARGEUR = 800;
export const HAUTEUR = 600;
export const TUILE = 32;

/* ----- Réglages du contrôle (game feel) ----- */
export const VITESSE = 260;         // vitesse horizontale de base
export const SAUT_PLEIN = -650;     // impulsion du saut au sol
export const SAUT_AIR = -600;       // impulsion des sauts aériens
export const COYOTE_MS = 120;       // coyote time : saut possible après avoir quitté un bord
export const BUFFER_MS = 140;       // input buffer : un appui anticipé part à l'atterrissage
export const COUPE_SAUT = 0.4;      // vitesse verticale restante quand on relâche en pleine montée
export const GRAVITE = 1300;        // gravité de montée
export const GRAVITE_CHUTE = 2000;  // gravité de descente (chute plus nerveuse)
export const MAX_CHUTE = 900;       // vitesse de chute maximale

/* ----- Réglages du combat ----- */
export const VIE_MAX = 5;               // points de vie de départ
export const INVINCIBLE_MS = 1000;      // i-frames après un dégât
export const DASH_VITESSE = 720;        // vitesse du dash
export const DASH_DUREE_MS = 160;       // durée du dash
export const DASH_RECHARGE_MS = 700;    // recharge du dash
export const ATTAQUE_PORTEE = 80;       // portée horizontale du coup de mêlée
export const ATTAQUE_HAUTEUR = 52;      // tolérance verticale du coup
export const ATTAQUE_DUREE_MS = 130;    // durée d'activité de la hitbox
export const ATTAQUE_RECHARGE_MS = 300; // recharge de l'attaque
export const BOULE_VITESSE = 280;       // vitesse des projectiles ennemis
export const TIREUR_PORTEE = 480;       // distance de détection des tireurs
export const TIREUR_CADENCE_MS = 1700;  // temps entre deux tirs

/* ----- Fiole de soin (comme Hollow Knight) ----- */
export const CHARGE_MAX = 9;        // capacité de la fiole (9 unités = 3 soins)
export const CHARGE_PAR_COUP = 3;   // unités gagnées par coup porté à un ennemi
export const COUT_SOIN = 3;         // unités consommées par un soin
export const FOCUS_DUREE_MS = 900;  // durée de concentration pour se soigner

/* ----- Boss (une salle toutes les 5 salles) ----- */
export const BOSS_PV = 20;                // points de vie du boss
export const BOSS_CONTACT = 2;            // dégâts au contact et à l'écrasement
export const BOSS_IMPULSION = -900;       // force verticale du bond
export const BOSS_VITESSE_SAUT = 420;     // vitesse horizontale max du bond
export const BOSS_TELEGRAPHE_MS = 450;    // préparation (s'écrase) avant le bond
export const BOSS_PAUSE_MS = 900;         // repos entre deux bonds
export const BOSS_RAYON_ECRASEMENT = 95;  // zone de choc à l'atterrissage

/* ----- Boucle roguelite : améliorations ----- */

// Valeurs de départ, que chaque amélioration vient modifier.
export const VALEURS_DE_BASE = () => ({
  vieMax: VIE_MAX,
  degats: 1,
  chargeMax: CHARGE_MAX,
  nbSauts: 2,
  invincibleMs: INVINCIBLE_MS,
  dashRechargeMs: DASH_RECHARGE_MS,
  porteeAttaque: ATTAQUE_PORTEE,
  focusDureeMs: FOCUS_DUREE_MS,
  vitesse: VITESSE,
  chargeParCoup: CHARGE_PAR_COUP
});

// Réserve d'améliorations proposées en fin de niveau (3 tirées au hasard).
export const AMELIORATIONS = [
  { id: 'vie',       titre: 'Cœur solide',     desc: 'Vie max +1',                            appliquer: (v) => { v.vieMax += 1; } },
  { id: 'degats',    titre: 'Lame affûtée',    desc: 'Dégâts +1 (mêlée et écrasement)',       appliquer: (v) => { v.degats += 1; } },
  { id: 'fiole',     titre: 'Grande fiole',    desc: 'Capacité de la fiole +3',               appliquer: (v) => { v.chargeMax += 3; } },
  { id: 'saut',      titre: 'Bottes légères',  desc: 'Un saut supplémentaire en l’air',       appliquer: (v) => { v.nbSauts += 1; } },
  { id: 'iframes',   titre: 'Réflexes',        desc: 'Invincibilité après dégât +250 ms',     appliquer: (v) => { v.invincibleMs += 250; } },
  { id: 'dash',      titre: 'Dash véloce',     desc: 'Recharge du dash −150 ms',              appliquer: (v) => { v.dashRechargeMs = Math.max(250, v.dashRechargeMs - 150); } },
  { id: 'portee',    titre: 'Grand balayage',  desc: 'Portée d’attaque +15 px',               appliquer: (v) => { v.porteeAttaque += 15; } },
  { id: 'focus',     titre: 'Méditatif',       desc: 'Soin plus rapide (−200 ms)',            appliquer: (v) => { v.focusDureeMs = Math.max(400, v.focusDureeMs - 200); } },
  { id: 'vitesse',   titre: 'Semelles d’or',   desc: 'Vitesse de déplacement +12 %',          appliquer: (v) => { v.vitesse = Math.round(v.vitesse * 1.12); } },
  { id: 'fiolecoup', titre: 'Fiole vorace',    desc: 'La fiole gagne +1 de plus par coup',    appliquer: (v) => { v.chargeParCoup += 1; } }
];

// Applique la liste des améliorations choisies aux valeurs de base.
export function valeursDepuisAmeliorations(ids) {
  const v = VALEURS_DE_BASE();
  (ids || []).forEach((id) => {
    const am = AMELIORATIONS.find((a) => a.id === id);
    if (am) am.appliquer(v);
  });
  return v;
}
