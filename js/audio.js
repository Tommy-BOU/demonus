/* ============================================================
   Pilotage du son : musiques (menu, combat, boss avec intro) et
   effets, tous chargés depuis le dossier audio/ par BootScene.
   Les musiques passent par le gestionnaire global de Phaser :
   elles continuent d'une scène à l'autre et sont commutées ici.
   Couper tout le son : M → this.sound.mute.
   ============================================================ */

const MUSIQUES = ['musique-menu', 'musique-combat', 'musique-boss-intro', 'musique-boss-boucle'];
let cleCourante = null;

// Volumes de mixage (0 à 1)
export const VOLUME = {
  musique: 0.45,     // thèmes de fond (combat, menu)
  boss: 0.5,         // thème du boss
  piece: 0.4, dash: 0.7, saut: 0.5, attaque: 0.65,
  canal: 0.5,        // canalisation du soin (boucle pendant le focus)
  soin: 0.6,         // soin consommé
  impact: 0.8,       // atterrissage du boss / gros impacts
  coupEnnemi: 0.45,  // un ennemi encaisse un coup
  recul: 0.6         // le joueur encaisse un dégât
};

/** Coupe toutes les musiques en cours. */
export function arreterMusiques(scene) {
  MUSIQUES.forEach((cle) => {
    const s = scene.sound.get(cle);
    if (s) { s.stop(); s.destroy(); }
  });
  cleCourante = null;
}

/** Lance un thème en boucle (sans le relancer s'il tourne déjà). */
export function jouerMusique(scene, cle, volume = VOLUME.musique) {
  if (cleCourante === cle && scene.sound.get(cle)?.isPlaying) return;
  arreterMusiques(scene);
  cleCourante = cle;
  scene.sound.play(cle, { volume, loop: true });
}

/** Musique du boss : l'intro est jouée une fois, puis la boucle prend le relais. */
export function jouerMusiqueBoss(scene, volume = VOLUME.boss) {
  arreterMusiques(scene);
  cleCourante = 'musique-boss-intro';
  const intro = scene.sound.add('musique-boss-intro', { volume });
  intro.play();
  intro.once('complete', () => {
    if (cleCourante !== 'musique-boss-intro') return; // un autre thème a pris le relais
    intro.destroy();
    cleCourante = 'musique-boss-boucle';
    scene.sound.play('musique-boss-boucle', { volume, loop: true });
  });
}
