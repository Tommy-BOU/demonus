/* ============================================================
   Menu principal : titre, record, lancement de partie.
   L'audio ne peut démarrer qu'après un premier geste utilisateur
   (contrainte navigateur) : la musique du menu part au premier
   appui de touche ou clic.
   ============================================================ */

import { LARGEUR, HAUTEUR, TUILE } from '../config.js';
import { jouerMusique } from '../audio.js';

export class MenuScene extends Phaser.Scene {
  constructor() { super('menu'); }

  create() {
    this.lance = false;
    this.cameras.main.setBackgroundColor('#0e1116');

    // Brume en fond
    for (let i = 0; i < 6; i++) {
      this.add.image(
        Phaser.Math.Between(0, LARGEUR), Phaser.Math.Between(60, 440), 'decor-brume'
      ).setScale(Phaser.Math.FloatBetween(1.5, 3))
       .setAlpha(Phaser.Math.FloatBetween(0.12, 0.3));
    }
    // Sol
    for (let x = 0; x < LARGEUR; x += TUILE) {
      this.add.image(x + TUILE / 2, HAUTEUR - 16, 'tuile-sol');
    }
    // Personnages posés sur le sol
    this.add.sprite(LARGEUR / 2 - 130, HAUTEUR - 60, 'chevalier').play('chevalier-idle');
    this.add.sprite(LARGEUR / 2 + 140, HAUTEUR - 52, 'zombie')
      .play('zombie-idle').setFlipX(true).setAlpha(0.9);
    this.add.sprite(LARGEUR / 2 + 235, HAUTEUR - 52, 'squelette')
      .play('squelette-idle').setFlipX(true).setAlpha(0.85);

    this.add.text(LARGEUR / 2, 105, 'DEMONUS', {
      fontSize: '52px', fontStyle: 'bold', color: '#e8e3d5',
      stroke: '#000000', strokeThickness: 8
    }).setOrigin(0.5);
    this.add.text(LARGEUR / 2, 158,
      'roguelite — élimine les ennemis, choisis ton amélioration, recommence', {
      fontSize: '16px', color: '#9aa5b1'
    }).setOrigin(0.5);

    const record = Number(localStorage.getItem('record') || 0);
    if (record > 0) {
      this.add.text(LARGEUR / 2, 205, `Record : ${record}`, {
        fontSize: '20px', color: '#ffd54f', stroke: '#000000', strokeThickness: 4
      }).setOrigin(0.5);
    }

    this.texteDemarrer = this.add.text(LARGEUR / 2, 295, 'ESPACE — nouvelle partie', {
      fontSize: '26px', color: '#ffffff', stroke: '#000000', strokeThickness: 5
    }).setOrigin(0.5);
    this.tweens.add({
      targets: this.texteDemarrer, alpha: 0.25, duration: 700, yoyo: true, repeat: -1
    });

    this.add.text(LARGEUR / 2, 355,
      '←/→ ou Q/D : bouger · ↑/Espace : sauter · X : attaque · C : dash · S maintenu : soin', {
      fontSize: '14px', color: '#bbbbbb'
    }).setOrigin(0.5);
    this.add.text(LARGEUR / 2, HAUTEUR - 24, 'M : couper le son', {
      fontSize: '13px', color: '#777777'
    }).setOrigin(0.5);

    // Déverrouillage de l'audio au premier geste, puis musique du menu
    this.input.keyboard.on('keydown', () => jouerMusique(this, 'musique-menu', 0.4));
    this.input.keyboard.on('keydown-M', () => { this.sound.mute = !this.sound.mute; });
    this.toucheEspace = this.input.keyboard.addKey('SPACE');
  }

  /** Démarre une nouvelle partie (Espace ou clic). */
  demarrer() {
    if (this.lance) return;
    this.lance = true;
    this.registry.set('run', { niveau: 1, ameliorations: [], score: 0 });
    this.scene.start('jeu');
  }

  update() {
    if (Phaser.Input.Keyboard.JustDown(this.toucheEspace)) this.demarrer();
    if (this.input.activePointer.justDown) this.demarrer();
  }
}
