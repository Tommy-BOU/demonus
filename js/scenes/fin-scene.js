/* ============================================================
   Fin de partie : cinématique vidéo (assets/video/cinematique.mp4)
   puis écran de victoire. Tant que la vidéo n'est pas déposée,
   l'écran de victoire s'affiche directement. N'importe quelle
   touche ou clic passe la vidéo. H.264/AAC recommandé.
   ============================================================ */

import { LARGEUR, HAUTEUR } from '../config.js';
import { jouerMusique } from '../audio.js';

export class FinScene extends Phaser.Scene {
  constructor() { super('fin'); }

  preload() {
    this.videoOk = false;
    this.load.on('filecomplete-video-cinematique', () => { this.videoOk = true; });
    this.load.video('cinematique', 'assets/video/cinematique.mp4');
  }

  create() {
    this.finAffichee = false;
    this.video = null;
    this.cameras.main.setBackgroundColor('#000000');

    if (this.videoOk) {
      this.video = this.add.video(LARGEUR / 2, HAUTEUR / 2, 'cinematique');
      // adapter la vidéo au cadre en conservant son ratio
      this.video.on('play', () => {
        this.video.setScale(Math.min(
          LARGEUR / this.video.videoWidth, HAUTEUR / this.video.videoHeight
        ));
      });
      this.video.on('complete', () => this.afficherVictoire());
      this.video.play();
    } else {
      this.afficherVictoire();
    }

    // passer la vidéo
    this.input.keyboard.on('keydown', () => this.passer());
    this.input.on('pointerdown', () => this.passer());
    this.toucheEspace = this.input.keyboard.addKey('SPACE');
  }

  passer() {
    if (this.finAffichee || !this.video) return;
    this.video.stop();
    this.afficherVictoire();
  }

  afficherVictoire() {
    if (this.finAffichee) return;
    this.finAffichee = true;
    if (this.video) this.video.stop();

    const run = this.registry.get('run') || { score: 0 };
    const score = run.score || 0;
    const record = Math.max(score, Number(localStorage.getItem('record') || 0));
    localStorage.setItem('record', record);

    this.add.rectangle(LARGEUR / 2, HAUTEUR / 2, LARGEUR, HAUTEUR, 0x000000, 0.74);
    this.add.text(LARGEUR / 2, HAUTEUR / 2 - 70, 'VICTOIRE !', {
      fontSize: '52px', fontStyle: 'bold', color: '#ffd54f',
      stroke: '#000000', strokeThickness: 8
    }).setOrigin(0.5).setDepth(1);
    this.add.text(LARGEUR / 2, HAUTEUR / 2 + 5,
      'Le démon est vaincu — le royaume est sauvé.', {
      fontSize: '20px', color: '#e8e3d5'
    }).setOrigin(0.5).setDepth(1);
    this.add.text(LARGEUR / 2, HAUTEUR / 2 + 50,
      `Score final : ${score}   ·   Record : ${record}`, {
      fontSize: '18px', color: '#cfe8ff'
    }).setOrigin(0.5).setDepth(1);
    this.texteMenu = this.add.text(LARGEUR / 2, HAUTEUR / 2 + 110, 'ESPACE — retour au menu', {
      fontSize: '18px', color: '#ffffff', stroke: '#000000', strokeThickness: 4
    }).setOrigin(0.5).setDepth(1);
    this.tweens.add({
      targets: this.texteMenu, alpha: 0.3, duration: 700, yoyo: true, repeat: -1
    });

    jouerMusique(this, 'musique-menu', 0.4);
  }

  update() {
    if (this.finAffichee && Phaser.Input.Keyboard.JustDown(this.toucheEspace)) {
      this.registry.set('run', { niveau: 1, ameliorations: [], score: 0 });
      this.scene.start('menu');
    }
  }
}
