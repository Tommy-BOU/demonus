/* ============================================================
   Point d'entrée du jeu : configuration et démarrage de Phaser.
   Phaser est chargé comme script classique dans index.html
   (il définit le global `Phaser`) avant l'exécution de ce module.
   ============================================================ */

import { LARGEUR, HAUTEUR, GRAVITE } from './config.js';
import { BootScene } from './scenes/boot-scene.js';
import { MenuScene } from './scenes/menu-scene.js';
import { JeuScene } from './scenes/jeu-scene.js';
import { FinScene } from './scenes/fin-scene.js';

new Phaser.Game({
  type: Phaser.AUTO,
  width: LARGEUR,
  height: HAUTEUR,
  backgroundColor: '#2b3a52',
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: GRAVITE }, debug: false }
  },
  scale: {
    mode: Phaser.Scale.FIT,          // s'adapte à la taille de la fenêtre
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [BootScene, MenuScene, JeuScene, FinScene]
});
