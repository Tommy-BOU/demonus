/* ============================================================
   Scène d'amorçage : charge les sprite sheets (joueur et ennemis,
   normalisées par outils/*.js) et les éléments du tilemap, crée
   les animations, puis génère en code les dernières textures
   (Phaser Graphics + generateTexture).
   ============================================================ */

import { TUILE } from '../config.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    // Chevalier : 4 colonnes × 7 rangées de 56×56 —
    // une rangée par animation : idle, attaque, soin, blessé, dash, saut, course
    this.load.spritesheet('chevalier', 'assets/chevalier.png', {
      frameWidth: 56, frameHeight: 56
    });
    // Ennemis (feuilles normalisées par outils/normaliser-ennemis.js)
    this.load.spritesheet('zombie', 'assets/zombie.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('squelette', 'assets/squelette.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('demon', 'assets/demon.png', { frameWidth: 112, frameHeight: 112 });
    // Terrain et décors (extraits du tilemap par outils/extraire-tuiles.js)
    ['tuile-sol', 'tuile-terre', 'tuile-plateau', 'decor-arbre', 'decor-champignon',
     'decor-buisson', 'decor-pierre', 'decor-croix', 'decor-feu', 'decor-brume'
    ].forEach((cle) => this.load.image(cle, `assets/${cle}.png`));
    // Effets sonores et musiques (dossier audio/, fourni — pilotés par js/audio.js)
    this.load.audio('son-piece', 'audio/coin.mp3');
    this.load.audio('son-dash', 'audio/dash.wav');
    this.load.audio('son-saut', 'audio/jump.wav');
    this.load.audio('son-attaque', 'audio/player attack.mp3');
    this.load.audio('son-canal', 'audio/healing channeling.mp3');
    this.load.audio('son-soin', 'audio/healing effect.mp3');
    this.load.audio('son-impact', 'audio/impact_thud.mp3');
    this.load.audio('musique-menu', 'audio/music/music - main menu.ogg');
    this.load.audio('musique-combat', 'audio/music/music - combat.ogg');
    this.load.audio('musique-boss-intro', 'audio/music/boss music/Roar_Of_The_Demon_intro.mp3');
    this.load.audio('musique-boss-boucle', 'audio/music/boss music/Roar_Of_The_Demon_loop.mp3');
  }

  create() {
    this.creerTextures();
    this.creerAnimations();
    this.scene.start('menu');
  }

  /** Une animation par rangée de chaque feuille normalisée. */
  creerAnimations() {
    const definir = (cle, debut, fin, fps, boucle) => {
      this.anims.create({
        key: cle,
        frames: this.anims.generateFrameNumbers('chevalier', { start: debut, end: fin }),
        frameRate: fps,
        repeat: boucle ? -1 : 0
      });
    };
    // Joueur
    definir('chevalier-idle', 0, 3, 6, true);
    definir('chevalier-attaque', 4, 7, 14, false);
    definir('chevalier-soin', 8, 11, 6, true);
    definir('chevalier-blesse', 12, 15, 12, false);
    definir('chevalier-dash', 16, 19, 12, true);
    definir('chevalier-saut-monte', 20, 21, 8, false); // garde la pose en fin de montée
    definir('chevalier-saut-tombe', 22, 23, 8, true);
    definir('chevalier-course', 24, 27, 9, true);

    // Zombie (rôdeur) : rangée 0 = idle, rangée 1 = marche
    const zombie = (cle, debut, fin, fps, boucle) => this.anims.create({
      key: cle,
      frames: this.anims.generateFrameNumbers('zombie', { start: debut, end: fin }),
      frameRate: fps, repeat: boucle ? -1 : 0
    });
    zombie('zombie-idle', 0, 3, 6, true);
    zombie('zombie-marche', 4, 7, 8, true);

    // Squelette (tireur) : rangée 0 = idle, rangée 1 = attaque
    const squelette = (cle, debut, fin, fps, boucle) => this.anims.create({
      key: cle,
      frames: this.anims.generateFrameNumbers('squelette', { start: debut, end: fin }),
      frameRate: fps, repeat: boucle ? -1 : 0
    });
    squelette('squelette-idle', 0, 3, 6, true);
    squelette('squelette-attaque', 4, 7, 10, false);

    // Démon (boss) : rangée 0 = idle (8 frames), rangée 1 = cycle de saut
    const demon = (cle, debut, fin, fps, boucle) => this.anims.create({
      key: cle,
      frames: this.anims.generateFrameNumbers('demon', { start: debut, end: fin }),
      frameRate: fps, repeat: boucle ? -1 : 0
    });
    demon('demon-idle', 0, 7, 8, true);
    demon('demon-prepa', 8, 9, 5, false);     // accroupi puis impulsion (télégraphe)
    demon('demon-vol', 10, 12, 6, false);     // monte, apex, tombe (garde la pose)
    demon('demon-atterri', 13, 14, 8, false); // impact au sol + récupération
  }

  /** Textures restantes générées en code : le décor vient du tilemap,
     les personnages des feuilles normalisées. */
  creerTextures() {
    const g = this.make.graphics({ add: false });

    // Pièce
    g.fillStyle(0xffd54f, 1); g.fillCircle(10, 10, 9);
    g.fillStyle(0xffb300, 1); g.fillCircle(10, 10, 5);
    g.generateTexture('piece', 20, 20);

    // Boule de feu (projectile)
    g.clear();
    g.fillStyle(0xff8a65, 1); g.fillCircle(7, 7, 6);
    g.fillStyle(0xffe0b2, 1); g.fillCircle(7, 7, 3);
    g.generateTexture('boule', 14, 14);

    // Arc de l'attaque de mêlée
    g.clear();
    g.lineStyle(5, 0xffffff, 1);
    g.beginPath();
    g.arc(2, 28, 26, -1.1, 1.1);
    g.strokePath();
    g.generateTexture('slash', 34, 56);

    // Halo de concentration (soin)
    g.clear();
    g.lineStyle(3, 0xffffff, 1); g.strokeCircle(24, 24, 20);
    g.fillStyle(0xffffff, 0.25); g.fillCircle(24, 24, 14);
    g.generateTexture('focus', 48, 48);

    g.destroy();
  }
}
