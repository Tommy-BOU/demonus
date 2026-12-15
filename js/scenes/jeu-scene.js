/* ============================================================
   Scène principale : gameplay complet — contrôle (buffer, coyote,
   hauteur variable), dash avec i-frames, attaque de mêlée, fiole
   de soin, ennemis (rôdeurs et tireurs), boucle roguelite
   (écran de choix d'amélioration, niveaux de plus en plus durs).
   ============================================================ */

import {
  LARGEUR, HAUTEUR, TUILE,
  SAUT_PLEIN, SAUT_AIR, COYOTE_MS, BUFFER_MS, COUPE_SAUT,
  GRAVITE, GRAVITE_CHUTE, MAX_CHUTE,
  DASH_VITESSE, DASH_DUREE_MS,
  ATTAQUE_HAUTEUR, ATTAQUE_DUREE_MS, ATTAQUE_RECHARGE_MS,
  BOULE_VITESSE, TIREUR_PORTEE, TIREUR_CADENCE_MS,
  COUT_SOIN, AMELIORATIONS, valeursDepuisAmeliorations,
  BOSS_PV, BOSS_CONTACT, BOSS_IMPULSION, BOSS_VITESSE_SAUT,
  BOSS_TELEGRAPHE_MS, BOSS_PAUSE_MS, BOSS_RAYON_ECRASEMENT
} from '../config.js';
import { jouerMusique, jouerMusiqueBoss, arreterMusiques, VOLUME } from '../audio.js';

export class JeuScene extends Phaser.Scene {
  constructor() { super('jeu'); }

  create() {
    // ----- État de la partie (persiste entre les niveaux via le registry) -----
    // { niveau, ameliorations: [ids…], score, vie, charge } — la mort remet tout à zéro.
    this.run = this.registry.get('run') || { niveau: 1, ameliorations: [], score: 0 };
    const v = valeursDepuisAmeliorations(this.run.ameliorations);
    this.vieMax = v.vieMax;
    this.degats = v.degats;
    this.chargeMax = v.chargeMax;
    this.nbSautsMax = v.nbSauts;
    this.invincibleMs = v.invincibleMs;
    this.dashRechargeMs = v.dashRechargeMs;
    this.porteeAttaque = v.porteeAttaque;
    this.focusDureeMs = v.focusDureeMs;
    this.vitesseJoueur = v.vitesse;
    this.chargeParCoup = v.chargeParCoup;

    this.score = this.run.score || 0;
    this.piecesPrises = 0;
    this.etat = 'jeu'; // 'jeu' | 'choix' (amélioration) | 'perdu'

    // Contrôle (game feel)
    this.sauts = 0;             // nombre de sauts déjà utilisés (0 = au sol)
    this.tempsSol = 0;          // dernier instant au sol (coyote time)
    this.tempsSaut = -Infinity; // dernier appui sur "saut" (input buffer)
    this.sautCoupable = false;  // montée en cours, peut être coupée si on relâche
    this.facingDroite = true;

    // Combat — la vie est conservée d'une salle à l'autre (pas de régénération)
    this.vie = Math.min(this.run.vie ?? this.vieMax, this.vieMax);
    this.invinsibleJusquA = 0;      // i-frames (dégâts subis ou dash)
    this.blesseJusquA = 0;          // fin de l'animation « blessé »
    this.dashJusquA = 0;            // fin du dash en cours
    this.prochainDash = 0;          // instant où le dash redevient disponible
    this.directionDash = 1;
    this.prochaineAttaque = 0;
    this.attaqueActiveJusquA = 0;
    this.ennemisTouches = new Set(); // ennemis déjà touchés par le coup en cours
    this.rebonds = new Map();        // ennemi → fin de grâce post-écrasement (ms)

    // Fiole de soin — la charge est conservée d'une salle à l'autre
    this.charge = Math.min(this.run.charge ?? 0, this.chargeMax); // unités accumulées
    this.focusDebut = -Infinity; // début de la concentration en cours

    // Salle de boss toutes les 5 salles (niveaux 6, 11, 16…)
    this.salleBoss = this.run.niveau > 1 && this.run.niveau % 5 === 1;
    this.boss = null;    // réinitialisés ici : l'instance de scène survit à restart()
    this.gfxBoss = null;

    // Monde : arène d'un seul écran pour le boss, niveau défilant sinon
    const largeurMonde = this.salleBoss ? 800 : 1920;
    this.physics.world.setBounds(0, 0, largeurMonde, HAUTEUR);
    this.cameras.main.setBounds(0, 0, largeurMonde, HAUTEUR);

    this.creerDecor();
    this.creerNiveau();
    this.creerElements();
    this.creerJoueur();
    this.creerEnnemis();
    this.creerCollisions();
    this.creerUI();

    // Touches
    this.cursors = this.input.keyboard.createCursorKeys();
    this.touchesLettres = this.input.keyboard.addKeys('A,Q,D,X,C,S');
    this.toucheR = this.input.keyboard.addKey('R');
    this.toucheEchap = this.input.keyboard.addKey('ESC');
    this.toucheM = this.input.keyboard.addKey('M');
    this.input.keyboard.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,X,C,S');

    // Musique : thème du boss dans l'arène, thème de combat sinon
    if (this.salleBoss) jouerMusiqueBoss(this);
    else jouerMusique(this, 'musique-combat');

    // Canalisation du soin : une seule instance explicite (relancer
    // sound.play() à chaque cycle superposerait des boucles infinis).
    // L'instance survit à scene.restart() : détruire l'ancienne.
    if (this.sonCanal) { this.sonCanal.stop(); this.sonCanal.destroy(); }
    this.sonCanal = this.sound.add('son-canal', { loop: true, volume: VOLUME.canal });
    this.events.once('shutdown', () => this.arreterCanalisation());
  }

  /** Coupe la canalisation du soin (son en boucle pendant le focus). */
  arreterCanalisation() {
    if (this.sonCanal) this.sonCanal.stop();
    // Ceinture et bretelles : coupe aussi toute instance égarée jouant
    // sous la même clé, quelle que soit sa façon d'avoir été créée.
    this.sound.stopByKey('son-canal');
  }

  /* ----- Construction du niveau ----- */

  creerDecor() {
    // Brume en parallaxe derrière le niveau
    const nb = this.salleBoss ? 4 : 10;
    const largeur = this.salleBoss ? 780 : 1900;
    for (let i = 0; i < nb; i++) {
      this.add.image(
        Phaser.Math.Between(0, largeur),
        Phaser.Math.Between(40, 240),
        'decor-brume'
      ).setScale(Phaser.Math.FloatBetween(1.2, 2.6))
       .setAlpha(Phaser.Math.FloatBetween(0.2, 0.45))
       .setScrollFactor(Phaser.Math.FloatBetween(0.35, 0.55))
       .setDepth(-1);
    }
  }

  /** Décors posés au sol, tirés du tilemap (arbres, tombes, champignons…). */
  creerElements() {
    const solY = 17 * TUILE; // dessus du sol
    if (this.salleBoss) {
      // Arène : deux feux de chaque côté et quelques tombes
      [80, 720].forEach((x) => {
        this.add.image(x, solY, 'decor-feu').setOrigin(0.5, 1).setDepth(0);
      });
      [150, 420, 650].forEach((x, i) => {
        this.add.image(x, solY, i === 1 ? 'decor-croix' : 'decor-pierre')
          .setOrigin(0.5, 1).setDepth(0).setAlpha(0.9);
      });
      return;
    }
    // Arbres morts espacés le long du niveau
    for (let x = 120; x < 1900; x += 340) {
      this.add.image(x + Phaser.Math.Between(-40, 40), solY, 'decor-arbre')
        .setOrigin(0.5, 1).setDepth(0)
        .setScale(Phaser.Math.FloatBetween(0.8, 1.1)).setAlpha(0.95);
    }
    // Tombes et croix
    for (let i = 0; i < 8; i++) {
      this.add.image(
        Phaser.Math.Between(80, 1840), solY,
        i % 2 === 0 ? 'decor-pierre' : 'decor-croix'
      ).setOrigin(0.5, 1).setDepth(0).setAlpha(0.9);
    }
    // Champignons et fougères au pied du décor
    for (let i = 0; i < 10; i++) {
      this.add.image(
        Phaser.Math.Between(60, 1860), solY,
        i % 2 === 0 ? 'decor-champignon' : 'decor-buisson'
      ).setOrigin(0.5, 1).setDepth(0);
    }
  }

  creerNiveau() {
    this.plateformes = this.physics.add.staticGroup();
    this.pieces = this.physics.add.staticGroup();

    // Arène du boss : sol plat d'un seul écran ; niveau défilant sinon
    const nbTuilesSol = this.salleBoss ? 25 : 60;
    const rangees = [
      [0, 17, nbTuilesSol],   // sol
      [0, 18, nbTuilesSol]    // épaisseur du sol (dépasse sous l'écran)
    ];
    if (!this.salleBoss) {
      rangees.push(
        [5, 14, 3], [11, 11, 3], [17, 8, 4], [23, 12, 3],
        [29, 9, 4], [36, 6, 3], [41, 11, 3], [47, 13, 4], [53, 9, 4]
      );
    }
    rangees.forEach(([col, rangee, n]) => {
      // Tuile selon la ligne : herbe en surface, terre en dessous, pierre
      // pour les plateformes flottantes (éléments du tilemap)
      const cle = rangee === 17 ? 'tuile-sol'
        : rangee === 18 ? 'tuile-terre' : 'tuile-plateau';
      for (let i = 0; i < n; i++) {
        this.plateformes.create(
          (col + i) * TUILE + TUILE / 2,
          rangee * TUILE + TUILE / 2,
          cle
        );
      }
    });

    if (this.salleBoss) { this.totalPieces = 0; return; }

    // Pièces (coordonnées en pixels, centres) — bonus de score
    const posPieces = [
      [208, 416], [400, 320], [576, 224], [640, 224], [784, 352],
      [960, 256], [1024, 256], [1200, 160], [1360, 320], [1568, 384],
      [1760, 256], [672, 508], [880, 508], [1450, 508]
    ];
    posPieces.forEach(([x, y]) => this.pieces.create(x, y, 'piece'));
    this.totalPieces = posPieces.length;
  }

  creerJoueur() {
    this.joueur = this.physics.add.sprite(48, 460, 'chevalier');
    this.joueur.setCollideWorldBounds(true);
    this.joueur.setDepth(1);
    this.joueur.play('chevalier-idle');
    // Corps de collision : le torse du chevalier, pas la frame entière —
    // pieds calés sur la ligne de sol de la frame (y = 52 sur 56)
    this.joueur.body.setSize(26, 48, false);
    this.joueur.body.setOffset(15, 4);

    this.cameras.main.startFollow(this.joueur, true, 0.1, 0.1);

    // Halo de concentration (soin), caché par défaut
    this.halo = this.add.image(0, 0, 'focus').setVisible(false).setDepth(3);
  }

  creerEnnemis() {
    this.ennemis = this.physics.add.group();
    this.tireurs = this.physics.add.group();
    if (this.salleBoss) { this.creerBoss(); return; }
    const n = this.run.niveau;

    // Rôdeurs : 2 de base, +1 par niveau supplémentaire
    const rodeurs = [
      [700, 510, 620, 900],
      [1200, 510, 1000, 1500]
    ];
    for (let i = 0; i < n - 1; i++) {
      const cx = 300 + (((i + 1) * 210) % 1400); // répartis le long du sol
      rodeurs.push([cx, 510, cx - 120, cx + 120]);
    }
    rodeurs.forEach(([x, y, minX, maxX]) => {
      const e = this.ennemis.create(x, y, 'zombie');
      e.pv = 1;
      e.points = 50;
      e.vitesse = 80;
      e.minX = minX;
      e.maxX = maxX;
      e.setVelocityX(e.vitesse);
      e.play('zombie-marche');
      // corps = torse du zombie, pieds sur la ligne de sol de la frame (y = 44 sur 48)
      e.body.setSize(26, 40, false);
      e.body.setOffset(11, 4);
    });

    // Tireurs : 4 de base, +1 par niveau supplémentaire, placés au hasard
    const spots = [
      [480, 529], [900, 529], [1450, 529],        // sol
      [208, 433], [400, 337], [600, 241], [784, 369],
      [1000, 273], [1200, 177], [1360, 337],
      [1568, 401], [1760, 273]                    // plateformes
    ];
    const nbTireurs = 4 + (n - 1);
    const ordre = Phaser.Utils.Array.Shuffle(spots.map((_, i) => i));
    for (let i = 0; i < nbTireurs; i++) {
      const spot = i < spots.length ? spots[ordre[i]] : [250 + i * 150, 529];
      // −5 px : le squelette (48 px de frame, pieds à y = 44) repose sur la surface
      const t = this.tireurs.create(spot[0], spot[1] - 5, 'squelette');
      t.pv = 2;
      t.points = 75;
      t.prochainTir = this.time.now + Phaser.Math.Between(400, 1200);
      t.body.setAllowGravity(false);
      t.body.setImmovable(true);
      t.play('squelette-idle');
      t.body.setSize(26, 40, false);
      t.body.setOffset(11, 4);
    }

    this.totalEnnemis = this.ennemis.getLength() + this.tireurs.getLength();
    this.projectiles = this.physics.add.group();
  }

  /** Salle de boss : un adversaire massif qui bondit pour écraser le joueur. */
  creerBoss() {
    this.totalEnnemis = 1;
    this.projectiles = this.physics.add.group();

    this.boss = this.physics.add.sprite(650, 300, 'demon');
    this.boss.pv = BOSS_PV;
    this.boss.points = 500;
    this.boss.setCollideWorldBounds(true);
    this.boss.setDepth(1);
    this.boss.play('demon-idle');
    // corps = torse du démon, pieds sur la ligne de sol de la frame (y = 108 sur 112)
    this.boss.body.setSize(70, 96, false);
    this.boss.body.setOffset(21, 12);
    this.boss.body.setGravityY(600); // retombée plus lourde que les autres ennemis

    this.physics.add.collider(this.boss, this.plateformes);
    this.physics.add.overlap(this.joueur, this.boss, this.contactBoss, null, this);

    this.etatBoss = 'attente'; // 'attente' | 'prepare' | 'vol'
    this.prochainSautBoss = this.time.now + 1200;
  }

  /** Contact joueur / boss : écrasement par le dessus, sinon gros dégâts. */
  contactBoss(joueur, boss) {
    const ecrase = joueur.body.velocity.y > 0 &&
                   (joueur.y + joueur.body.height / 2) < boss.y - 10;
    if (ecrase) {
      // même grâce post-écrasement que pour les ennemis normaux
      this.rebonds.set(boss, this.time.now + 300);
      joueur.setVelocityY(-550);
      this.sauts = 1;
      this.sautCoupable = false;
      this.degatEnnemi(boss, this.degats);
    } else if (this.time.now < (this.rebonds.get(boss) || 0)) {
      return; // rebond en cours sur le boss : pas de dégâts
    } else {
      this.blesser(BOSS_CONTACT, boss.x);
    }
  }

  /** Comportement du boss : prépare un bond, saute vers le joueur, retombe. */
  majBoss() {
    const b = this.boss;
    if (!b || !b.active || this.etat !== 'jeu') return;
    const auSol = b.body.blocked.down || b.body.touching.down;
    b.setFlipX(this.joueur.x < b.x); // toujours face au joueur

    if (this.etatBoss === 'attente' && auSol && this.time.now >= this.prochainSautBoss) {
      this.etatBoss = 'prepare';
      b.setVelocityX(0);
      b.play('demon-prepa', true); // télégraphe animé : le démon s'accroupit
      // télégraphe : le boss s'écrase avant de bondir
      this.tweens.add({
        targets: b, scaleX: 1.15, scaleY: 0.82, duration: BOSS_TELEGRAPHE_MS,
        yoyo: true, onComplete: () => this.bossBondir()
      });
    } else if (this.etatBoss === 'vol' && auSol) {
      this.bossAtterrit();
    }
  }

  /** Départ du bond : projection en arc vers la position actuelle du joueur. */
  bossBondir() {
    const b = this.boss;
    if (!b || !b.active || this.etat !== 'jeu') return;
    const dx = Phaser.Math.Clamp(this.joueur.x - b.x, -BOSS_VITESSE_SAUT, BOSS_VITESSE_SAUT);
    b.setVelocity(dx, BOSS_IMPULSION);
    b.play('demon-vol', true); // monte, apex, tombe
    this.sound.play('son-saut', { volume: VOLUME.saut * 0.8 });
    this.etatBoss = 'vol';
  }

  /** Atterrissage du bond : secousse, poussière et zone d'écrasement. */
  bossAtterrit() {
    const b = this.boss;
    b.play('demon-atterri', true); // impact au sol
    this.sound.play('son-impact', { volume: VOLUME.impact });
    this.cameras.main.shake(250, 0.015);
    for (let i = 0; i < 6; i++) {
      const pousse = this.add.image(b.x, b.y + b.body.height / 2, 'boule')
        .setTint(0xbdbdbd).setScale(1.6).setAlpha(0.9).setDepth(2);
      this.tweens.add({
        targets: pousse,
        x: b.x + Phaser.Math.Between(-110, 110),
        y: b.y + b.body.height / 2 - Phaser.Math.Between(4, 26),
        alpha: 0, duration: 380,
        onComplete: () => pousse.destroy()
      });
    }
    // écrasement : dégâts si le joueur est près du point d'impact, au sol
    const j = this.joueur;
    const procheSol = Math.abs((j.y + j.body.height / 2) - (b.y + b.body.height / 2)) < 34;
    if (Math.abs(j.x - b.x) < BOSS_RAYON_ECRASEMENT && procheSol) {
      this.blesser(BOSS_CONTACT, b.x);
    }
    this.etatBoss = 'attente';
    this.prochainSautBoss = this.time.now + BOSS_PAUSE_MS;
    // retour à l'idle une fois l'animation d'atterrissage terminée
    this.time.delayedCall(300, () => {
      if (this.boss && this.boss.active && this.etatBoss === 'attente') {
        this.boss.play('demon-idle', true);
      }
    });
  }

  creerCollisions() {
    this.physics.add.collider(this.joueur, this.plateformes);
    this.physics.add.collider(this.ennemis, this.plateformes);
    this.physics.add.overlap(this.joueur, this.pieces, this.prendrePiece, null, this);
    this.physics.add.overlap(this.joueur, this.ennemis, this.contactEnnemi, null, this);
    this.physics.add.overlap(this.joueur, this.tireurs, this.contactEnnemi, null, this);

    // Boules de feu : détruites au contact du décor, blessent le joueur
    this.physics.add.collider(this.projectiles, this.plateformes, (boule) => boule.destroy());
    this.physics.add.overlap(this.joueur, this.projectiles, (joueur, boule) => {
      boule.destroy();
      this.blesser(1, boule.x);
    }, null, this);
  }

  creerUI() {
    // Colonne de gauche : vie, fiole, score
    this.gfxVie = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.gfxCharge = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.majVie();
    this.majCharge();

    this.texteScore = this.add.text(16, 52, '', {
      fontSize: '16px', color: '#ffffff', stroke: '#000000', strokeThickness: 4
    }).setScrollFactor(0).setDepth(10);
    this.majScore();

    // Aide aux contrôles : discrète, en bas de l'écran (le haut reste libre)
    this.add.text(LARGEUR / 2, HAUTEUR - 40,
      '←/→ ou Q/D : bouger · ↑/Espace : sauter (maintenir = plus haut)\nX : attaque · C : dash (invincible) · S maintenu : soin · R : recommencer le niveau', {
      fontSize: '12px', color: '#bbbbbb', align: 'center',
      stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);

    // Barre de vie du boss (salle de boss uniquement) : en haut, à droite
    if (this.salleBoss) {
      this.gfxBoss = this.add.graphics().setScrollFactor(0).setDepth(10);
      this.add.text(352, 19, 'BOSS', {
        fontSize: '10px', fontStyle: 'bold', color: '#ffffff',
        stroke: '#000000', strokeThickness: 2
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(11);
      this.majBossBar();
    }
  }

  majVie() {
    this.gfxVie.clear();
    const segW = 26, segH = 14, gap = 4;
    for (let i = 0; i < this.vieMax; i++) {
      const x = 16 + i * (segW + gap);
      this.gfxVie.fillStyle(0x000000, 0.4);
      this.gfxVie.fillRect(x - 2, 12, segW + 4, segH + 4);
      this.gfxVie.fillStyle(i < this.vie ? 0xef5350 : 0x3a3f4a, 1);
      this.gfxVie.fillRect(x, 14, segW, segH);
    }
  }

  majCharge() {
    this.gfxCharge.clear();
    const w = 120, h = 8;
    this.gfxCharge.fillStyle(0x000000, 0.4);
    this.gfxCharge.fillRect(14, 34, w + 4, h + 4);
    this.gfxCharge.fillStyle(0x66bb6a, 1);
    this.gfxCharge.fillRect(16, 36, w * (this.charge / this.chargeMax), h);
    // repères : un soin = COUT_SOIN unités
    this.gfxCharge.fillStyle(0x000000, 0.35);
    for (let i = 1; i < this.chargeMax / COUT_SOIN; i++) {
      this.gfxCharge.fillRect(16 + (w * COUT_SOIN * i) / this.chargeMax - 1, 36, 2, h);
    }
  }

  majScore() {
    const restants = this.ennemis.countActive(true) + this.tireurs.countActive(true) +
                     ((this.boss && this.boss.active) ? 1 : 0);
    this.texteScore.setText(
      `Niveau ${this.run.niveau} · Pièces : ${this.piecesPrises}/${this.totalPieces}` +
      ` · Ennemis : ${this.totalEnnemis - restants}/${this.totalEnnemis} · Score : ${this.score}`
    );
  }

  majBossBar() {
    if (!this.gfxBoss) return;
    this.gfxBoss.clear();
    if (!this.boss || !this.boss.active) return;
    const x = 340, y = 12, w = 380, h = 14;
    this.gfxBoss.fillStyle(0x000000, 0.5);
    this.gfxBoss.fillRect(x - 2, y - 2, w + 4, h + 4);
    this.gfxBoss.fillStyle(0xb71c1c, 1);
    this.gfxBoss.fillRect(x, y, w * Math.max(0, this.boss.pv) / BOSS_PV, h);
  }

  /* ----- Événements de jeu ----- */

  prendrePiece(joueur, piece) {
    piece.destroy();
    this.piecesPrises++;
    this.score += 10;
    this.sound.play('son-piece', { volume: VOLUME.piece });

    // Petit "+10" qui s'envole
    const txt = this.add.text(piece.x, piece.y, '+10', {
      fontSize: '14px', color: '#ffd54f', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setDepth(5);
    this.tweens.add({
      targets: txt, y: txt.y - 30, alpha: 0, duration: 500,
      onComplete: () => txt.destroy()
    });

    this.majScore();
  }

  /** Contact joueur / ennemi : écrasement par le dessus, sinon dégâts. */
  contactEnnemi(joueur, e) {
    const ecrase = joueur.body.velocity.y > 0 &&
                   (joueur.y + joueur.body.height / 2) < e.y;
    if (ecrase) {
      // grâce post-écrasement : pendant le rebond les boîtes se chevauchent
      // encore (utile pour les ennemis qui survivent au coup, ex. tireurs)
      this.rebonds.set(e, this.time.now + 300);
      joueur.setVelocityY(-450); // rebond
      this.sauts = 1;            // il reste un saut aérien après le rebond
      this.sautCoupable = false; // le rebond garde toute sa hauteur
      this.degatEnnemi(e, this.degats);
    } else if (this.time.now < (this.rebonds.get(e) || 0)) {
      return; // on quitte encore l'ennemi après un écrasement : pas de dégâts
    } else {
      this.blesser(1, e.x);
    }
  }

  /** Le joueur subit des dégâts, sauf s'il est invincible (i-frames / dash). */
  blesser(degats, sourceX) {
    if (this.etat !== 'jeu' || this.time.now < this.invinsibleJusquA) return;
    this.arreterCanalisation(); // le dégât interrompt aussi la canalisation
    this.sound.play('son-impact', { volume: VOLUME.recul });
    this.focusDebut = -Infinity;           // les dégâts interrompent le soin
    if (this.halo) this.halo.setVisible(false);
    this.vie -= degats;
    this.invinsibleJusquA = this.time.now + this.invincibleMs;
    this.blesseJusquA = this.time.now + 400; // anime « blessé » brièvement
    // recul opposé à la source des dégâts
    this.joueur.setVelocityX(this.joueur.x < sourceX ? -240 : 240);
    this.joueur.setVelocityY(-250);
    this.cameras.main.shake(120, 0.008);
    this.majVie();
    if (this.vie <= 0) this.perdre();
  }

  /** Applique des dégâts à un ennemi, le tue si ses PV tombent à 0. */
  degatEnnemi(e, degats) {
    e.pv -= degats;
    this.sound.play('son-impact', { volume: VOLUME.coupEnnemi });

    // Chaque coup porté recharge la fiole
    this.charge = Math.min(this.chargeMax, this.charge + this.chargeParCoup);
    this.majCharge();
    if (e === this.boss) this.majBossBar();
    const txt = this.add.text(e.x, e.y - 12, `+${this.chargeParCoup}`, {
      fontSize: '12px', color: '#7cff9e', stroke: '#000000', strokeThickness: 2
    }).setOrigin(0.5).setDepth(5);
    this.tweens.add({
      targets: txt, y: txt.y - 20, alpha: 0, duration: 450,
      onComplete: () => txt.destroy()
    });

    if (e.pv <= 0) {
      // petit éclatement (plus grand pour le boss)
      const eclat = this.add.image(e.x, e.y, 'boule')
        .setScale(e === this.boss ? 8 : 2).setAlpha(0.9);
      this.tweens.add({
        targets: eclat, scale: e === this.boss ? 12 : 3.2, alpha: 0, duration: 220,
        onComplete: () => eclat.destroy()
      });
      this.score += e.points || 50;
      e.destroy();
      this.majScore();
      // Le boss vaincu termine la partie : place à la cinématique de fin
      if (e === this.boss) this.finDePartie();
      else this.verifierNiveauTermine();
    } else {
      e.setTintFill(0xffffff); // clignote blanc : coup reçu
      this.time.delayedCall(90, () => { if (e.active) e.clearTint(); });
    }
  }

  /** Déclenche le dash : vélocité fixe, plus de gravité, i-frames. */
  dash() {
    this.sound.play('son-dash', { volume: VOLUME.dash });
    const maintenant = this.time.now;
    this.dashJusquA = maintenant + DASH_DUREE_MS;
    this.prochainDash = maintenant + this.dashRechargeMs;
    this.invinsibleJusquA = Math.max(this.invinsibleJusquA, this.dashJusquA + 60);
    this.joueur.body.setAllowGravity(false);
  }

  /** Déclenche un coup de mêlée devant le joueur (hitbox gérée dans update). */
  attaquer() {
    this.sound.play('son-attaque', { volume: VOLUME.attaque });
    const maintenant = this.time.now;
    this.prochaineAttaque = maintenant + ATTAQUE_RECHARGE_MS;
    this.attaqueActiveJusquA = maintenant + ATTAQUE_DUREE_MS;
    this.ennemisTouches.clear();

    // Visuel : arc blanc devant le joueur (décalé selon la portée)
    const decalage = Math.round(this.porteeAttaque * 0.58);
    const slash = this.add.image(
      this.joueur.x + (this.facingDroite ? decalage : -decalage),
      this.joueur.y, 'slash'
    ).setFlipX(!this.facingDroite).setDepth(4).setScale(1.4, 1.0);
    this.tweens.add({
      targets: slash, alpha: 0, duration: 160,
      onComplete: () => slash.destroy()
    });
  }

  /** Coups de mêlée actifs : touche ennemis et détruit les boules de feu. */
  appliquerCoups() {
    if (this.etat !== 'jeu' || this.time.now >= this.attaqueActiveJusquA) return;
    const x0 = this.joueur.x, y0 = this.joueur.y;
    const dansPortee = (ox, oy) =>
      (this.facingDroite
        ? (ox > x0 - 8 && ox < x0 + this.porteeAttaque)
        : (ox < x0 + 8 && ox > x0 - this.porteeAttaque)) &&
      Math.abs(oy - y0) < ATTAQUE_HAUTEUR;

    [this.ennemis, this.tireurs].forEach((groupe) => {
      groupe.children.iterate((e) => {
        if (!e || !e.active) return;
        if (!this.ennemisTouches.has(e) && dansPortee(e.x, e.y)) {
          this.ennemisTouches.add(e);
          this.degatEnnemi(e, this.degats);
        }
      });
    });

    // Le boss ne fait pas partie des groupes : test dédié. Sa silhouette
    // est massive (corps de 70 px dans un sprite de 112) : l'attaque porte
    // dès qu'un morceau de son CORPS est dans l'arc, pas uniquement son
    // centre — sinon il faut s'encastrer dedans et encaisser le contact.
    const b = this.boss;
    if (b && b.active && !this.ennemisTouches.has(b)) {
      const devant = this.facingDroite ? b.body.right > x0 : b.body.left < x0;
      const aPortee = this.facingDroite
        ? b.body.left < x0 + this.porteeAttaque
        : b.body.right > x0 - this.porteeAttaque;
      if (devant && aPortee && Math.abs(b.y - y0) < ATTAQUE_HAUTEUR) {
        this.ennemisTouches.add(b);
        this.degatEnnemi(b, this.degats);
      }
    }

    // Un coup de mêlée détruit aussi les boules de feu
    this.projectiles.children.iterate((b) => {
      if (b && b.active && dansPortee(b.x, b.y)) {
        b.destroy();
        this.score += 5;
        this.charge = Math.min(this.chargeMax, this.charge + 1);
        this.majScore();
        this.majCharge();
      }
    });
  }

  /** Condition de fin de niveau : plus aucun ennemi actif. */
  verifierNiveauTermine() {
    if (this.etat !== 'jeu') return;
    if (this.ennemis.countActive(true) === 0 && this.tireurs.countActive(true) === 0 &&
        (!this.boss || !this.boss.active)) {
      this.niveauTermine();
    }
  }

  /** Tous les ennemis sont morts : pause puis proposition de 3 améliorations. */
  niveauTermine() {
    if (this.etat !== 'jeu') return;
    this.etat = 'choix';
    this.physics.pause();
    this.focusDebut = -Infinity;
    if (this.halo) this.halo.setVisible(false);
    this.joueur.clearTint();
    this.run.score = this.score;
    this.proposerAmeliorations();
  }

  /** Affiche l'écran de choix : 3 améliorations tirées au hasard. */
  proposerAmeliorations() {
    const pool = Phaser.Utils.Array.Shuffle(AMELIORATIONS.slice());
    this.cartes = pool.slice(0, 3);

    this.add.rectangle(LARGEUR / 2, HAUTEUR / 2, LARGEUR, HAUTEUR, 0x000000, 0.6)
      .setScrollFactor(0).setDepth(9);
    this.add.text(LARGEUR / 2, 140, `Niveau ${this.run.niveau} terminé !`, {
      fontSize: '36px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#000000', strokeThickness: 6
    }).setOrigin(0.5).setScrollFactor(0).setDepth(10);
    this.add.text(LARGEUR / 2, 190,
      'Choisis une amélioration (1, 2, 3 ou clic) — le niveau suivant sera plus dur…', {
      fontSize: '16px', color: '#cccccc', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(10);

    this.cartes.forEach((am, i) => {
      const cx = 140 + i * 260;
      const cy = 380;
      const carte = this.add.rectangle(cx, cy, 230, 190, 0x2b3a52)
        .setStrokeStyle(2, 0x4fc3f7).setScrollFactor(0).setDepth(10)
        .setInteractive({ useHandCursor: true });
      this.add.text(cx, cy - 72, `${i + 1}`, {
        fontSize: '22px', fontStyle: 'bold', color: '#ffd54f',
        stroke: '#000000', strokeThickness: 3
      }).setOrigin(0.5).setScrollFactor(0).setDepth(11);
      this.add.text(cx, cy - 42, am.titre, {
        fontSize: '19px', fontStyle: 'bold', color: '#ffffff',
        align: 'center', wordWrap: { width: 200 },
        stroke: '#000000', strokeThickness: 3
      }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(11);
      this.add.text(cx, cy + 10, am.desc, {
        fontSize: '14px', color: '#cfe8ff', align: 'center',
        wordWrap: { width: 200 }
      }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(11);

      carte.on('pointerover', () => carte.setFillStyle(0x3a4f6e));
      carte.on('pointerout', () => carte.setFillStyle(0x2b3a52));
      carte.on('pointerdown', () => this.choisirAmelioration(i));
    });

    // Touches 1 / 2 / 3 pour choisir au clavier
    this.touche1 = this.input.keyboard.addKey('ONE');
    this.touche2 = this.input.keyboard.addKey('TWO');
    this.touche3 = this.input.keyboard.addKey('THREE');
  }

  /** Applique l'amélioration choisie, passe au niveau suivant. */
  choisirAmelioration(idx) {
    if (this.etat !== 'choix' || !this.cartes || !this.cartes[idx]) return;
    const am = this.cartes[idx];
    this.run.ameliorations.push(am.id);
    this.run.niveau += 1;
    this.run.score = this.score;
    // Vie et charge de la fiole sont conservées d'une salle à l'autre ;
    // « Cœur solide » donne aussi son point de vie immédiatement.
    const v = valeursDepuisAmeliorations(this.run.ameliorations);
    this.run.vie = Math.min(this.vie + (am.id === 'vie' ? 1 : 0), v.vieMax);
    this.run.charge = Math.min(this.charge, v.chargeMax);
    this.registry.set('run', this.run);
    this.scene.restart();
  }

  /** Nouvelle partie : retour au niveau 1, améliorations perdues. */
  reinitialiserPartie() {
    this.registry.set('run', { niveau: 1, ameliorations: [], score: 0 });
  }

  /** Boss vaincu : fin de la partie, place à la cinématique de fin. */
  finDePartie() {
    if (this.etat !== 'jeu') return;
    this.etat = 'fin'; // bloque le reste du gameplay pendant la pause
    this.physics.pause();
    this.run.score = this.score;
    this.registry.set('run', this.run);
    this.sauverRecord();
    this.arreterCanalisation();
    arreterMusiques(this);
    // transition douce : fondu au noir pendant la pause, puis cinématique
    this.cameras.main.fadeOut(700, 0, 0, 0);
    this.time.delayedCall(1000, () => this.scene.start('fin'));
  }

  /** Mémorise le meilleur score dans le navigateur (lu par le menu). */
  sauverRecord() {
    const record = Math.max(this.score, Number(localStorage.getItem('record') || 0));
    localStorage.setItem('record', record);
  }

  perdre() {
    if (this.etat !== 'jeu') return;
    this.etat = 'perdu';
    this.physics.pause();
    this.joueur.setTint(0xef5350);
    this.arreterCanalisation();
    arreterMusiques(this);
    this.sauverRecord();
    this.afficherFin('Perdu !',
      `Niveau ${this.run.niveau} atteint · R : nouvelle partie · ÉCHAP : menu`);
  }

  afficherFin(titre, sousTexte) {
    this.add.rectangle(LARGEUR / 2, HAUTEUR / 2, LARGEUR, HAUTEUR, 0x000000, 0.55)
      .setScrollFactor(0).setDepth(9);
    this.add.text(LARGEUR / 2, HAUTEUR / 2 - 30, titre, {
      fontSize: '44px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#000000', strokeThickness: 6
    }).setOrigin(0.5).setScrollFactor(0).setDepth(10);
    this.add.text(LARGEUR / 2, HAUTEUR / 2 + 30, sousTexte, {
      fontSize: '20px', color: '#cccccc',
      stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(10);
  }

  /** Effet visuel quand un soin aboutit. */
  effetSoin() {
    const ring = this.add.image(this.joueur.x, this.joueur.y, 'focus')
      .setTint(0x69f0ae).setDepth(3);
    this.tweens.add({
      targets: ring, scale: 2.2, alpha: 0, duration: 300,
      onComplete: () => ring.destroy()
    });
    const txt = this.add.text(this.joueur.x, this.joueur.y - 40, '+1 PV', {
      fontSize: '14px', color: '#69f0ae', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setDepth(5);
    this.tweens.add({
      targets: txt, y: txt.y - 24, alpha: 0, duration: 600,
      onComplete: () => txt.destroy()
    });
  }

  /** Exécute un saut (plein au sol ou aérien) et consomme le buffer d'input. */
  sauter(vitesse, sautsApres) {
    this.joueur.setVelocityY(vitesse);
    this.sound.play('son-saut', { volume: VOLUME.saut });
    this.sauts = sautsApres;
    this.sautCoupable = true;
    this.tempsSaut = -Infinity;
    // le saut interrompt un dash en cours
    this.dashJusquA = 0;
    if (!this.joueur.body.allowGravity) this.joueur.body.setAllowGravity(true);
  }

  /** Sélectionne l'animation du chevalier selon l'état courant — priorité
     décroissante : blessé > dash > attaque > soin > saut (montée/descente)
     > course > idle. */
  majAnimationJoueur(auSol, veutSeSoigner) {
    const j = this.joueur;
    const maintenant = this.time.now;
    let cle = 'chevalier-idle';
    if (maintenant < this.blesseJusquA) {
      cle = 'chevalier-blesse';
    } else if (maintenant < this.dashJusquA) {
      cle = 'chevalier-dash';
    } else if (maintenant < this.attaqueActiveJusquA + 150) {
      cle = 'chevalier-attaque'; // l'animation (~290 ms) dépasse la hitbox (130 ms)
    } else if (veutSeSoigner && auSol) {
      cle = 'chevalier-soin';
    } else if (!auSol) {
      cle = j.body.velocity.y < 0 ? 'chevalier-saut-monte' : 'chevalier-saut-tombe';
    } else if (j.body.velocity.x !== 0) {
      cle = 'chevalier-course';
    }
    if (j.anims.currentAnim?.key !== cle) j.play(cle, true);
  }

  /* ----- Boucle de jeu ----- */

  update() {
    const maintenant = this.time.now;

    // ----- Échap : retour au menu · M : couper le son -----
    if (Phaser.Input.Keyboard.JustDown(this.toucheEchap)) {
      this.scene.start('menu');
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.toucheM)) this.sound.mute = !this.sound.mute;

    // Boss vaincu : courte pause avant la cinématique
    if (this.etat === 'fin') return;

    // ----- Écran de choix d'amélioration : touches 1 / 2 / 3 -----
    if (this.etat === 'choix') {
      if (Phaser.Input.Keyboard.JustDown(this.touche1)) this.choisirAmelioration(0);
      else if (Phaser.Input.Keyboard.JustDown(this.touche2)) this.choisirAmelioration(1);
      else if (Phaser.Input.Keyboard.JustDown(this.touche3)) this.choisirAmelioration(2);
      return;
    }

    // ----- Écran de défaite : R lance une nouvelle partie -----
    if (this.etat === 'perdu') {
      if (Phaser.Input.Keyboard.JustDown(this.toucheR)) {
        this.reinitialiserPartie();
        this.scene.restart();
      }
      return;
    }

    // ----- Déplacement horizontal -----
    const gauche = this.cursors.left.isDown ||
                   this.touchesLettres.A.isDown || this.touchesLettres.Q.isDown;
    const droite = this.cursors.right.isDown || this.touchesLettres.D.isDown;

    if (gauche && !droite) {
      this.joueur.setVelocityX(-this.vitesseJoueur);
      this.joueur.setFlipX(true);
      this.facingDroite = false;
    } else if (droite && !gauche) {
      this.joueur.setVelocityX(this.vitesseJoueur);
      this.joueur.setFlipX(false);
      this.facingDroite = true;
    } else {
      this.joueur.setVelocityX(0);
    }

    // ----- Dash (C) : rapide et invincible -----
    if (Phaser.Input.Keyboard.JustDown(this.touchesLettres.C) &&
        maintenant >= this.prochainDash) {
      this.directionDash = (droite && !gauche) ? 1
        : (gauche && !droite) ? -1
        : (this.facingDroite ? 1 : -1);
      this.dash();
    }
    if (maintenant < this.dashJusquA) {
      // pendant le dash : trajectoire horizontale forcée
      this.joueur.setVelocityX(this.directionDash * DASH_VITESSE);
      this.joueur.setVelocityY(0);
    } else if (!this.joueur.body.allowGravity) {
      this.joueur.body.setAllowGravity(true); // fin du dash : gravité rendue
    }

    // ----- Coyote time : saut possible après avoir quitté un bord -----
    const auSol = this.joueur.body.blocked.down || this.joueur.body.touching.down;
    if (auSol) { this.sauts = 0; this.tempsSol = maintenant; }
    else if (this.sauts === 0 && maintenant - this.tempsSol >= COYOTE_MS) {
      this.sauts = 1; // coyote expirée sans sauter : il reste les sauts aériens
    }

    // ----- Input buffer : chaque appui sur "saut" est mémorisé BUFFER_MS -----
    if (Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
        Phaser.Input.Keyboard.JustDown(this.cursors.space)) {
      this.tempsSaut = maintenant;
    }
    if (maintenant - this.tempsSaut < BUFFER_MS) {
      const coyote = auSol || (this.sauts === 0 && maintenant - this.tempsSol < COYOTE_MS);
      if (coyote) {
        this.sauter(SAUT_PLEIN, 1);
      } else if (this.sauts < this.nbSautsMax) {
        this.sauter(SAUT_AIR, this.sauts + 1);
      }
      // sinon : le buffer reste armé, le saut partira dès l'atterrissage
    }

    // ----- Hauteur variable : relâcher le bouton coupe la montée -----
    const sautRelache = !(this.cursors.up.isDown || this.cursors.space.isDown);
    if (sautRelache && this.sautCoupable && this.joueur.body.velocity.y < 0) {
      this.joueur.setVelocityY(this.joueur.body.velocity.y * COUPE_SAUT);
      this.sautCoupable = false;
    }

    // ----- Gravité plus forte à la descente, vitesse de chute plafonnée -----
    if (this.joueur.body.velocity.y > 0) {
      this.joueur.body.setGravityY(GRAVITE_CHUTE - GRAVITE);
      if (this.joueur.body.velocity.y > MAX_CHUTE) this.joueur.setVelocityY(MAX_CHUTE);
    } else {
      this.joueur.body.setGravityY(0);
    }

    // ----- Attaque de mêlée (X) -----
    if (Phaser.Input.Keyboard.JustDown(this.touchesLettres.X) &&
        maintenant >= this.prochaineAttaque) {
      this.attaquer();
    }
    this.appliquerCoups();

    // ----- Soin (S maintenu) : consomme la fiole après une concentration -----
    const veutSeSoigner = this.touchesLettres.S.isDown &&
                          this.charge >= COUT_SOIN && this.vie < this.vieMax;
    const peutSeSoigner = veutSeSoigner && auSol && !gauche && !droite &&
                          maintenant >= this.dashJusquA;
    if (peutSeSoigner) {
      if (this.focusDebut === -Infinity) {
        this.focusDebut = maintenant;
        if (!this.sonCanal.isPlaying) this.sonCanal.play();
      }
      const progres = Phaser.Math.Clamp(
        (maintenant - this.focusDebut) / this.focusDureeMs, 0, 1);
      this.halo.setVisible(true)
        .setPosition(this.joueur.x, this.joueur.y)
        .setScale(0.5 + progres * 1.1)
        .setAlpha(0.3 + progres * 0.5)
        .setTint(0x7cff9e);
      this.joueur.setTint(0x9fffc4);
      if (maintenant - this.focusDebut >= this.focusDureeMs) {
        this.charge -= COUT_SOIN;
        this.vie = Math.min(this.vieMax, this.vie + 1);
        this.focusDebut = -Infinity; // on peut enchaîner tant que S est tenu
        this.arreterCanalisation();
        this.sound.play('son-soin', { volume: VOLUME.soin });
        this.effetSoin();
        this.majVie();
        this.majCharge();
      }
    } else {
      // concentration interrompue : bouger, sauter, dasher, relâcher, dégâts…
      this.focusDebut = -Infinity;
      this.arreterCanalisation();
      this.halo.setVisible(false);
      this.joueur.clearTint();
    }

    // ----- Clignotement pendant les i-frames -----
    if (maintenant < this.invinsibleJusquA) {
      this.joueur.setAlpha(Math.floor(maintenant / 80) % 2 === 0 ? 0.35 : 0.9);
    } else {
      this.joueur.setAlpha(1);
    }

    // ----- Animation du chevalier selon l'état courant -----
    this.majAnimationJoueur(auSol, veutSeSoigner);

    // ----- Patrouille des zombies : demi-tour aux bornes, orientation -----
    this.ennemis.children.iterate((e) => {
      if (!e || !e.body) return;
      if (e.x <= e.minX && e.body.velocity.x <= 0) e.setVelocityX(e.vitesse);
      else if (e.x >= e.maxX && e.body.velocity.x >= 0) e.setVelocityX(-e.vitesse);
      if (e.active) e.setFlipX(e.body.velocity.x < 0);
    });

    // ----- Tireurs, projectiles et boss -----
    this.majTireurs();
    this.majProjectiles();
    this.majBoss();

    // R : recommencer le niveau courant (améliorations conservées)
    if (Phaser.Input.Keyboard.JustDown(this.toucheR)) this.scene.restart();
  }

  /** Les tireurs envoient une boule de feu si le joueur est à portée. */
  majTireurs() {
    const j = this.joueur;
    const maintenant = this.time.now;
    this.tireurs.children.iterate((t) => {
      if (!t || !t.active) return;
      // retour à l'idle une fois l'animation de tir terminée
      if (t.anims.currentAnim?.key === 'squelette-attaque' && !t.anims.isPlaying) {
        t.play('squelette-idle', true);
      }
      if (maintenant < t.prochainTir) return;
      if (Math.abs(j.x - t.x) > TIREUR_PORTEE || Math.abs(j.y - t.y) > 240) return;
      t.prochainTir = maintenant + TIREUR_CADENCE_MS + Phaser.Math.Between(0, 500);
      const dir = j.x < t.x ? -1 : 1;
      t.setFlipX(dir < 0);          // le squelette fait face à sa cible
      t.play('squelette-attaque', true);
      const boule = this.projectiles.create(t.x + dir * 24, t.y, 'boule');
      boule.body.setAllowGravity(false); // vol rectiligne : ne retombe plus
      boule.setVelocityX(dir * BOULE_VITESSE);
      boule.naissance = maintenant;
    });
  }

  /** Nettoie les projectiles trop vieux ou hors du monde. */
  majProjectiles() {
    this.projectiles.children.iterate((b) => {
      if (!b || !b.active) return;
      if (this.time.now - b.naissance > 3000 ||
          b.x < -40 || b.x > 1960 || b.y < -40 || b.y > HAUTEUR + 40) {
        b.destroy();
      }
    });
  }
}
