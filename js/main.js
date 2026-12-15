/* ============================================================
   Mini Platformer Roguelite — Phaser 3 (physique arcade)
   Niveaux successifs : élimine tous les ennemis, choisis 1
   amélioration parmi 3, affronte un niveau plus dur (plus
   d'ennemis). La mort = retour au niveau 1, améliorations perdues.
   Le joueur a : double saut (extensible), dash avec i-frames,
   attaque de mêlée, barre de vie et fiole de soin.
   Les graphismes sont générés en code (aucune image à fournir).
   ============================================================ */

const LARGEUR = 800;
const HAUTEUR = 600;
const TUILE = 32;

/* ----- Réglages du contrôle (game feel) ----- */
const VITESSE = 260;         // vitesse horizontale de base
const SAUT_PLEIN = -650;     // impulsion du saut au sol
const SAUT_AIR = -600;       // impulsion des sauts aériens
const COYOTE_MS = 120;       // coyote time : saut possible après avoir quitté un bord
const BUFFER_MS = 140;       // input buffer : un appui anticipé part à l'atterrissage
const COUPE_SAUT = 0.4;      // vitesse verticale restante quand on relâche en pleine montée
const GRAVITE = 1300;        // gravité de montée
const GRAVITE_CHUTE = 2000;  // gravité de descente (chute plus nerveuse)
const MAX_CHUTE = 900;       // vitesse de chute maximale

/* ----- Réglages du combat ----- */
const VIE_MAX = 5;               // points de vie de départ
const INVINCIBLE_MS = 1000;      // i-frames après un dégât
const DASH_VITESSE = 720;        // vitesse du dash
const DASH_DUREE_MS = 160;       // durée du dash
const DASH_RECHARGE_MS = 700;    // recharge du dash
const ATTAQUE_PORTEE = 80;       // portée horizontale du coup de mêlée
const ATTAQUE_HAUTEUR = 52;      // tolérance verticale du coup
const ATTAQUE_DUREE_MS = 130;    // durée d'activité de la hitbox
const ATTAQUE_RECHARGE_MS = 300; // recharge de l'attaque
const BOULE_VITESSE = 280;       // vitesse des projectiles ennemis
const TIREUR_PORTEE = 480;       // distance de détection des tireurs
const TIREUR_CADENCE_MS = 1700;  // temps entre deux tirs

/* ----- Fiole de soin (comme Hollow Knight) ----- */
const CHARGE_MAX = 9;        // capacité de la fiole (9 unités = 3 soins)
const CHARGE_PAR_COUP = 3;   // unités gagnées par coup porté à un ennemi
const COUT_SOIN = 3;         // unités consommées par un soin
const FOCUS_DUREE_MS = 900;  // durée de concentration pour se soigner

/* ----- Boucle roguelite : améliorations ----- */
// Valeurs de départ, que chaque amélioration vient modifier.
const VALEURS_DE_BASE = () => ({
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
const AMELIORATIONS = [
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
function valeursDepuisAmeliorations(ids) {
  const v = VALEURS_DE_BASE();
  (ids || []).forEach((id) => {
    const am = AMELIORATIONS.find((a) => a.id === id);
    if (am) am.appliquer(v);
  });
  return v;
}

/* ---------- Scène d'amorçage : crée les textures ---------- */
class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  create() {
    this.creerTextures();
    this.scene.start('jeu');
  }

  creerTextures() {
    const g = this.make.graphics({ add: false });

    // Bloc de terrain
    g.fillStyle(0x8d6e63, 1); g.fillRect(0, 0, TUILE, TUILE);
    g.fillStyle(0xa1887f, 1); g.fillRect(0, 0, TUILE, 6);
    g.fillStyle(0x6d4c41, 1);
    g.fillRect(4, 14, 7, 6); g.fillRect(20, 22, 7, 6); g.fillRect(12, 27, 6, 4);
    g.generateTexture('bloc', TUILE, TUILE);

    // Pièce
    g.clear();
    g.fillStyle(0xffd54f, 1); g.fillCircle(10, 10, 9);
    g.fillStyle(0xffb300, 1); g.fillCircle(10, 10, 5);
    g.generateTexture('piece', 20, 20);

    // Rôdeur (ennemi au corps à corps)
    g.clear();
    g.fillStyle(0xef5350, 1); g.fillRect(0, 4, 30, 24);
    g.fillStyle(0xffffff, 1); g.fillRect(5, 10, 6, 6); g.fillRect(19, 10, 6, 6);
    g.fillStyle(0x212121, 1); g.fillRect(7, 12, 3, 3); g.fillRect(21, 12, 3, 3);
    g.generateTexture('ennemi', 30, 28);

    // Tireur (ennemi à distance)
    g.clear();
    g.fillStyle(0x7e57c2, 1); g.fillRect(0, 6, 34, 24);
    g.fillStyle(0x5e35b1, 1); g.fillRect(0, 24, 34, 6);
    g.fillStyle(0xffffff, 1); g.fillRect(5, 12, 7, 7); g.fillRect(20, 12, 7, 7);
    g.fillStyle(0x212121, 1); g.fillRect(8, 14, 3, 3); g.fillRect(23, 14, 3, 3);
    g.generateTexture('tireur', 34, 30);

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

    // Joueur
    g.clear();
    g.fillStyle(0x4fc3f7, 1); g.fillRect(0, 6, 32, 38);
    g.fillStyle(0x0288d1, 1); g.fillRect(0, 38, 32, 6);
    g.fillStyle(0xffffff, 1); g.fillRect(15, 12, 6, 6); g.fillRect(24, 12, 6, 6);
    g.fillStyle(0x0e1116, 1); g.fillRect(17, 14, 3, 3); g.fillRect(26, 14, 3, 3);
    g.generateTexture('joueur', 32, 44);

    // Nuage (décor en parallaxe)
    g.clear();
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(14, 18, 10); g.fillCircle(30, 13, 13); g.fillCircle(46, 18, 10);
    g.fillRect(10, 16, 40, 12);
    g.generateTexture('nuage', 60, 34);

    g.destroy();
  }
}

/* ---------------- Scène principale ---------------- */
class JeuScene extends Phaser.Scene {
  constructor() { super('jeu'); }

  create() {
    // ----- État de la partie (persiste entre les niveaux via le registry) -----
    // { niveau, ameliorations: [ids…], score } — la mort remet tout à zéro.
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

    // Combat
    this.vie = this.vieMax;
    this.invinsibleJusquA = 0;      // i-frames (dégâts subis ou dash)
    this.dashJusquA = 0;            // fin du dash en cours
    this.prochainDash = 0;          // instant où le dash redevient disponible
    this.directionDash = 1;
    this.prochaineAttaque = 0;
    this.attaqueActiveJusquA = 0;
    this.ennemisTouches = new Set(); // ennemis déjà touchés par le coup en cours

    // Fiole de soin
    this.charge = 0;             // unités accumulées en frappant les ennemis
    this.focusDebut = -Infinity; // début de la concentration en cours

    // Monde plus large que l'écran : caméra qui suit le joueur
    this.physics.world.setBounds(0, 0, 1920, HAUTEUR);
    this.cameras.main.setBounds(0, 0, 1920, HAUTEUR);

    this.creerDecor();
    this.creerNiveau();
    this.creerJoueur();
    this.creerEnnemis();
    this.creerCollisions();
    this.creerUI();

    // Touches
    this.cursors = this.input.keyboard.createCursorKeys();
    this.touchesLettres = this.input.keyboard.addKeys('A,Q,D,X,C,S');
    this.toucheR = this.input.keyboard.addKey('R');
    this.input.keyboard.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,X,C,S');
  }

  /* ----- Construction du niveau ----- */

  creerDecor() {
    // Nuages en parallaxe derrière le niveau
    for (let i = 0; i < 10; i++) {
      this.add.image(
        Phaser.Math.Between(0, 1900),
        Phaser.Math.Between(40, 240),
        'nuage'
      ).setScale(Phaser.Math.FloatBetween(0.6, 1.4))
       .setAlpha(0.8)
       .setScrollFactor(Phaser.Math.FloatBetween(0.35, 0.55))
       .setDepth(-1);
    }
  }

  creerNiveau() {
    this.plateformes = this.physics.add.staticGroup();
    this.pieces = this.physics.add.staticGroup();

    // [colonne de départ, rangée, nombre de tuiles] — grille de 32 px
    const rangees = [
      [0, 17, 60],   // sol
      [0, 18, 60],   // épaisseur du sol (dépasse sous l'écran)
      [5, 14, 3], [11, 11, 3], [17, 8, 4], [23, 12, 3],
      [29, 9, 4], [36, 6, 3], [41, 11, 3], [47, 13, 4], [53, 9, 4]
    ];
    rangees.forEach(([col, rangee, n]) => {
      for (let i = 0; i < n; i++) {
        this.plateformes.create(
          (col + i) * TUILE + TUILE / 2,
          rangee * TUILE + TUILE / 2,
          'bloc'
        );
      }
    });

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
    this.joueur = this.physics.add.sprite(48, 460, 'joueur');
    this.joueur.setCollideWorldBounds(true);
    this.joueur.setDepth(1);

    this.cameras.main.startFollow(this.joueur, true, 0.1, 0.1);

    // Halo de concentration (soin), caché par défaut
    this.halo = this.add.image(0, 0, 'focus').setVisible(false).setDepth(3);
  }

  creerEnnemis() {
    this.ennemis = this.physics.add.group();
    this.tireurs = this.physics.add.group();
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
      const e = this.ennemis.create(x, y, 'ennemi');
      e.pv = 1;
      e.vitesse = 80;
      e.minX = minX;
      e.maxX = maxX;
      e.setVelocityX(e.vitesse);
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
      const t = this.tireurs.create(spot[0], spot[1], 'tireur');
      t.pv = 2;
      t.prochainTir = this.time.now + Phaser.Math.Between(400, 1200);
      t.body.setAllowGravity(false);
      t.body.setImmovable(true);
    }

    this.totalEnnemis = this.ennemis.getLength() + this.tireurs.getLength();
    this.projectiles = this.physics.add.group();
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
    // Barre de vie (segments) et fiole (barre de charge)
    this.gfxVie = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.gfxCharge = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.majVie();
    this.majCharge();

    this.texteScore = this.add.text(16, 52, '', {
      fontSize: '16px', color: '#ffffff', stroke: '#000000', strokeThickness: 4
    }).setScrollFactor(0).setDepth(10);
    this.majScore();

    this.add.text(LARGEUR / 2, 10,
      '←/→ ou Q/D : bouger · ↑/Espace : sauter (maintenir = plus haut)\nX : attaque · C : dash (invincible) · S maintenu : soin (fiole) · R : recommencer le niveau', {
      fontSize: '14px', color: '#dddddd', align: 'center',
      stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);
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
    const restants = this.ennemis.countActive(true) + this.tireurs.countActive(true);
    this.texteScore.setText(
      `Niveau ${this.run.niveau} · Pièces : ${this.piecesPrises}/${this.totalPieces}` +
      ` · Ennemis : ${this.totalEnnemis - restants}/${this.totalEnnemis} · Score : ${this.score}`
    );
  }

  /* ----- Événements de jeu ----- */

  prendrePiece(joueur, piece) {
    piece.destroy();
    this.piecesPrises++;
    this.score += 10;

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
      joueur.setVelocityY(-450); // rebond
      this.sauts = 1;            // il reste un saut aérien après le rebond
      this.sautCoupable = false; // le rebond garde toute sa hauteur
      this.degatEnnemi(e, this.degats);
    } else {
      this.blesser(1, e.x);
    }
  }

  /** Le joueur subit des dégâts, sauf s'il est invincible (i-frames / dash). */
  blesser(degats, sourceX) {
    if (this.etat !== 'jeu' || this.time.now < this.invinsibleJusquA) return;
    this.focusDebut = -Infinity;           // les dégâts interrompent le soin
    if (this.halo) this.halo.setVisible(false);
    this.vie -= degats;
    this.invinsibleJusquA = this.time.now + this.invincibleMs;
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

    // Chaque coup porté recharge la fiole
    this.charge = Math.min(this.chargeMax, this.charge + this.chargeParCoup);
    this.majCharge();
    const txt = this.add.text(e.x, e.y - 12, `+${this.chargeParCoup}`, {
      fontSize: '12px', color: '#7cff9e', stroke: '#000000', strokeThickness: 2
    }).setOrigin(0.5).setDepth(5);
    this.tweens.add({
      targets: txt, y: txt.y - 20, alpha: 0, duration: 450,
      onComplete: () => txt.destroy()
    });

    if (e.pv <= 0) {
      // petit éclatement
      const eclat = this.add.image(e.x, e.y, 'boule').setScale(2).setAlpha(0.9);
      this.tweens.add({
        targets: eclat, scale: 3.2, alpha: 0, duration: 220,
        onComplete: () => eclat.destroy()
      });
      this.score += e.texture.key === 'tireur' ? 75 : 50;
      e.destroy();
      this.majScore();
      this.verifierNiveauTermine();
    } else {
      e.setTintFill(0xffffff); // clignote blanc : coup reçu
      this.time.delayedCall(90, () => { if (e.active) e.clearTint(); });
    }
  }

  /** Déclenche le dash : vélocité fixe, plus de gravité, i-frames. */
  dash() {
    const maintenant = this.time.now;
    this.dashJusquA = maintenant + DASH_DUREE_MS;
    this.prochainDash = maintenant + this.dashRechargeMs;
    this.invinsibleJusquA = Math.max(this.invinsibleJusquA, this.dashJusquA + 60);
    this.joueur.body.setAllowGravity(false);
  }

  /** Déclenche un coup de mêlée devant le joueur (hitbox gérée dans update). */
  attaquer() {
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
    if (this.ennemis.countActive(true) === 0 && this.tireurs.countActive(true) === 0) {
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
    this.registry.set('run', this.run);
    this.scene.restart();
  }

  /** Nouvelle partie : retour au niveau 1, améliorations perdues. */
  reinitialiserPartie() {
    this.registry.set('run', { niveau: 1, ameliorations: [], score: 0 });
  }

  perdre() {
    if (this.etat !== 'jeu') return;
    this.etat = 'perdu';
    this.physics.pause();
    this.joueur.setTint(0xef5350);
    this.afficherFin('Perdu !',
      `Niveau ${this.run.niveau} atteint — Appuie sur R pour une nouvelle partie (niveau 1)`);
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
    this.sauts = sautsApres;
    this.sautCoupable = true;
    this.tempsSaut = -Infinity;
    // le saut interrompt un dash en cours
    this.dashJusquA = 0;
    if (!this.joueur.body.allowGravity) this.joueur.body.setAllowGravity(true);
  }

  /* ----- Boucle de jeu ----- */

  update() {
    const maintenant = this.time.now;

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
      if (this.focusDebut === -Infinity) this.focusDebut = maintenant;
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
        this.effetSoin();
        this.majVie();
        this.majCharge();
      }
    } else {
      // concentration interrompue : bouger, sauter, dasher, relâcher, dégâts…
      this.focusDebut = -Infinity;
      this.halo.setVisible(false);
      this.joueur.clearTint();
    }

    // ----- Clignotement pendant les i-frames -----
    if (maintenant < this.invinsibleJusquA) {
      this.joueur.setAlpha(Math.floor(maintenant / 80) % 2 === 0 ? 0.35 : 0.9);
    } else {
      this.joueur.setAlpha(1);
    }

    // ----- Patrouille des rôdeurs : demi-tour aux bornes -----
    this.ennemis.children.iterate((e) => {
      if (!e || !e.body) return;
      if (e.x <= e.minX && e.body.velocity.x <= 0) e.setVelocityX(e.vitesse);
      else if (e.x >= e.maxX && e.body.velocity.x >= 0) e.setVelocityX(-e.vitesse);
    });

    // ----- Tireurs et projectiles -----
    this.majTireurs();
    this.majProjectiles();

    // R : recommencer le niveau courant (améliorations conservées)
    if (Phaser.Input.Keyboard.JustDown(this.toucheR)) this.scene.restart();
  }

  /** Les tireurs envoient une boule de feu si le joueur est à portée. */
  majTireurs() {
    const j = this.joueur;
    const maintenant = this.time.now;
    this.tireurs.children.iterate((t) => {
      if (!t || !t.active || maintenant < t.prochainTir) return;
      if (Math.abs(j.x - t.x) > TIREUR_PORTEE || Math.abs(j.y - t.y) > 240) return;
      t.prochainTir = maintenant + TIREUR_CADENCE_MS + Phaser.Math.Between(0, 500);
      const dir = j.x < t.x ? -1 : 1;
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

/* ---------------- Lancement ---------------- */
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
  scene: [BootScene, JeuScene]
});
