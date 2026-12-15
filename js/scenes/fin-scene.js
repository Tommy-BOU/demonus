/* ============================================================
   Fin de partie : cinématique vidéo (assets/video/cinematique.mp4)
   puis écran de victoire. Tant que la vidéo n'est pas déposée,
   l'écran de victoire s'affiche directement. Seule ÉCHAP passe la
   vidéo. H.264/AAC recommandé.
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
    this.videoDemarre = false;
    this.videoCadre = false;
    this.video = null;
    this.cameras.main.setBackgroundColor('#000000');
    // transition douce : on arrive en fondu depuis le noir
    this.cameras.main.fadeIn(500, 0, 0, 0);

    if (this.videoOk) {
      this.video = this.add.video(LARGEUR / 2, HAUTEUR / 2, 'cinematique');
      this.video.on('complete', () => this.afficherVictoire());
      this.video.on('error', () => this.afficherVictoire());
      this.video.play();
      this.add.text(LARGEUR - 14, HAUTEUR - 20, 'ÉCHAP : passer', {
        fontSize: '13px', color: '#9aa5b1'
      }).setOrigin(1, 0.5).setDepth(1).setAlpha(0.85);
      // Filet : si la lecture ne démarre pas (codec, lecture bloquée…),
      // afficher l'écran de victoire plutôt qu'un écran noir figé.
      this.time.delayedCall(4000, () => {
        if (!this.videoDemarre && !this.finAffichee) {
          if (this.video) this.video.destroy();
          this.video = null;
          this.afficherVictoire();
        }
      });
    } else {
      this.afficherVictoire();
    }

    // passer la vidéo : uniquement ÉCHAP
    this.input.keyboard.on('keydown-ESC', () => this.passer());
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
    if (this.video) { this.video.stop(); this.video.destroy(); this.video = null; }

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
    // Cadrage de la vidéo dès que ses dimensions réelles sont connues :
    // elles ne sont pas disponibles de façon fiable dans les événements
    // 'play'/'playing' (et parfois inaccessibles via le game object selon
    // la version de Phaser), on passe donc par l'élément vidéo sous-jacent.
    if (this.video && !this.videoCadre) {
      const v = this.video.video;
      if (v && v.videoWidth > 0 && v.videoHeight > 0) {
        this.video.setScale(Math.min(LARGEUR / v.videoWidth, HAUTEUR / v.videoHeight));
        this.videoCadre = true;
      }
    }
    // La lecture est réellement démarrée dès que la tête de lecture avance.
    // L'événement 'playing' n'arrive pas de façon fiable : s'il manque, le
    // filet de 4 s détruirait la vidéo à tort d'où cette détection directe.
    if (this.video && !this.videoDemarre &&
        this.video.video && this.video.video.currentTime > 0.1) {
      this.videoDemarre = true;
    }

    if (this.finAffichee && Phaser.Input.Keyboard.JustDown(this.toucheEspace)) {
      this.registry.set('run', { niveau: 1, ameliorations: [], score: 0 });
      this.scene.start('menu');
    }
  }
}
