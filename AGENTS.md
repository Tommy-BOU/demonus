# AGENTS.md — Mini Platformer (Phaser 3)

Instructions pour les agents de code travaillant sur ce projet. Lis-le avant toute modification.

## Qu'est-ce que ce projet ?

Un jeu d'action-plateforme 2D **roguelite** jouable dans le navigateur, écrit en JavaScript vanilla avec **Phaser 3.87** (vendu en local dans `lib/phaser.min.js`). Boucle de jeu : éliminer tous les ennemis du niveau → choisir 1 amélioration parmi 3 tirées au hasard (vie max, dégâts, fiole, sauts, i-frames, dash, portée, vitesse…) → niveau suivant plus dur (+1 rôdeur et +1 tireur par niveau, placement des tireurs aléatoire) ; **toutes les 5 salles, une arène de boss** (massif, 20 PV, 2 dégâts, bondit pour écraser le joueur). Une mort remet la partie à zéro (niveau 1, améliorations perdues). Kit du joueur : double saut (extensible), dash avec invincibilité, attaque de mêlée, barre de vie, fiole de soin à la Hollow Knight.

## Contraintes du projet

- **Aucun build, aucune dépendance npm.** `index.html` charge `lib/phaser.min.js` (script classique, global `Phaser`) puis `js/main.js` en **module ES**. Pas de bundler ni de package : les modules sont chargés nativement par le navigateur. `package.json` ne sert qu'à déclarer `"type": "module"` (pour que `node --check` traite les `.js` comme des modules) — il ne doit contenir **aucune dépendance**.
- **Serveur HTTP local obligatoire** : les modules ES ne se chargent pas en `file://` (CORS). Lancer via `jouer.bat` ou `python -m http.server 8741`.
- **Assets** : le décor (tuiles de terrain, plateformes, décors) est extrait du tilemap `sources/dark fantasy tilemap.png` par `node outils/extraire-tuiles.js` ; les personnages viennent des feuilles du dossier `sources/`, normalisées par `node outils/normaliser-chevalier.js` et `node outils/normaliser-ennemis.js` en `assets/*.png` (grilles uniformes, pieds calés). Les feuilles sources ne sont **pas** chargées par le jeu. Toutes les autres textures (pièce, boule de feu, arc, halo) sont générées en code dans `BootScene.creerTextures()`. Après modification d'une feuille ou du tilemap, relancer les outils correspondants.
- **Découpage en modules** : `js/config.js` (constantes + améliorations), `js/audio.js` (musiques + volumes), `js/scenes/boot-scene.js` (chargement + animations + textures), `js/scenes/menu-scene.js` (menu principal), `js/scenes/jeu-scene.js` (scène principale), `js/scenes/fin-scene.js` (cinématique + victoire), `js/main.js` (point d'entrée). Ne pas regrosser `jeu-scene.js` sans raison : extraire dans un nouveau module quand une responsabilité prend le dessus (UI, types d'ennemis, boss…).

## Lancer et vérifier

- **Jouer** : `jouer.bat` (Windows) ou `python -m http.server 8741` puis http://localhost:8741. Un serveur est **obligatoire** (modules ES) — jamais d'ouverture directe en `file://`.
- **Vérification minimale après chaque modification** : passer `node --check` sur chaque module :

```bash
for f in js/config.js js/scenes/boot-scene.js js/scenes/jeu-scene.js js/main.js; do node --check "$f"; done
```

  Le projet n'a pas de suite de tests : c'est le seul check automatisé. `node --check` ne détecte **pas** les identifiants non importés — relire les imports en cas de doute.
- **Vérification fonctionnelle** : c'est un jeu — tester manuellement dans le navigateur (console F12 pour les erreurs). Les scénarios à ne pas casser : saut/double saut, dash à travers un ennemi sans dégât, coup de mêlée, soin par concentration, fin de niveau → écran de choix d'amélioration → niveau suivant plus dur, mort → `R` relance au niveau 1 sans améliorations.

## Structure

```text
index.html              # Phaser (script classique) + js/main.js (module ES)
jouer.bat               # lance le serveur local et ouvre le jeu (Windows)
package.json            # "type": "module", aucune dépendance
lib/phaser.min.js       # Phaser 3.87 local
sources/                # feuilles et tilemap fournis (sources des outils)
├── Knight sprite sheet.png # chevalier (source)
├── zombie 16x16.png        # rôdeur (source)
├── skeleton 16x16.png      # tireur (source)
├── demon 64x64.png         # boss (source)
└── dark fantasy tilemap.png# décor (source)
audio/                  # effets et musiques fournis (mp3/ogg/wav) — cochés dans js/audio.js
assets/                 # feuilles normalisées + tuiles/décors, chargées par le jeu
assets/video/cinematique.mp4 # cinématique de fin (à déposer, H.264/AAC ; repli si absent)
outils/                 # scripts de dev (normalisation, extraction du tilemap)
js/config.js            # constantes de réglage + AMELIORATIONS + valeursDepuisAmeliorations()
js/audio.js             # commutation des musiques (menu/combat/boss) + volumes de mixage
js/main.js              # point d'entrée : new Phaser.Game(...)
js/scenes/boot-scene.js # chargement de tout, animations, dernières textures en code
js/scenes/menu-scene.js # menu principal (musique déverrouillée au premier geste)
js/scenes/jeu-scene.js  # scène principale (gameplay, combat, UI, roguelite)
js/scenes/fin-scene.js  # cinématique mp4 + écran de victoire + record
README.md               # doc joueur (commandes, règles, réglages)
```

Dans le code :
- constantes de gameplay dans `js/config.js`, groupées et commentées (contrôle / combat / fiole) — pas de nombre magique dans les scènes ;
- réserve d'améliorations `AMELIORATIONS` (id, titre, desc, `appliquer(v)`) + `valeursDepuisAmeliorations()` qui recalcule les valeurs effectives de la partie — le tout dans `js/config.js` ;
- `BootScene` (`js/scenes/boot-scene.js`) : charge les 4 feuilles normalisées, les éléments du tilemap et tout l'audio (`preload`), crée les animations (`creerAnimations()`), génère les dernières textures en code puis lance le **menu** ;
- `MenuScene` / `FinScene` : menu principal (Espace ou clic → nouvelle partie, record dans `localStorage['record']`) ; fin de partie (vidéo `assets/video/cinematique.mp4` si présente, sinon victoire directe) ;
- `JeuScene` (`js/scenes/jeu-scene.js`) : `create()` construit tout via `creer*()`, `update()` contient la boucle de gameplay (machine à états `this.etat` : `'jeu'` / `'choix'` / `'perdu'`), les interactions sont dans des méthodes dédiées (`contactEnnemi`, `blesser`, `degatEnnemi`, `sauter`, `dash`, `attaquer`, `appliquerCoups`, `proposerAmeliorations`, `choisirAmelioration`…) ;
- `js/main.js` : uniquement la configuration `Phaser.Game` et le démarrage.

## Conventions

- **Langue** : commentaires, chaînes affichées à l'écran et docs en **français**. Identifiants en français également (ex. `joueur`, `ennemis`, `tireurs`) — garder la cohérence.
- **Nouveaux réglages de gameplay** → constante nommée en tête de fichier (pas de nombre magique dans `update()`), avec valeur par défaut commentée.
- **Style** : classes ES6 Phaser, méthodes `creerX()` pour la construction, `majX()` pour l'UI/état, callbacks fléchés pour les itérations de groupes.

## Invariants à préserver (game feel)

Ces systèmes sont le cœur du ressenti de contrôle — ne pas les retirer ni les dégrader lors d'une refactorisation :

1. **Saut** : input buffer (`BUFFER_MS`), coyote time (`COYOTE_MS`), hauteur variable (`COUPE_SAUT`), gravité de descente supérieure à la montée, vitesse de chute plafonnée (`MAX_CHUTE`).
2. **Dash** : i-frames pendant toute sa durée (+60 ms de grâce), gravité coupée pendant le dash, interruption propre par un saut, recharge `DASH_RECHARGE_MS`.
3. **Soin (focus)** : concentration `FOCUS_DUREE_MS` immobile au sol, interrompue par mouvement, saut, dash ou dégât ; recharge la fiole en frappant (`CHARGE_PAR_COUP`).
4. **Invincibilité** : tout passage de dégât passe par `blesser()`, qui vérifie `invinsibleJusquA` — ne pas contourner ce garde-fou ailleurs.
5. **État de la partie roguelite** : il vit dans `this.registry` sous la clé `'run'` (`{ niveau, ameliorations, score, vie, charge }`) pour survivre à `scene.restart()`. Ne **jamais** le réinitialiser dans `create()` ; seule `reinitialiserPartie()` (après une mort) y touche. La **vie et la charge de la fiole sont conservées d'une salle à l'autre** (pas de régénération gratuite) : elles sont lues dans `create()` (`this.run.vie ?? vieMax`, `this.run.charge ?? 0`) et sauvegardées uniquement dans `choisirAmelioration()` ; l'amélioration « vie » donne aussi son point immédiatement. `R` relance donc la salle dans l'état où on y est entré. Les valeurs effectives (vie max, dégâts, portée, vitesse…) sont des propriétés d'instance recalculées dans `create()` via `valeursDepuisAmeliorations()` — toujours utiliser `this.vieMax`, `this.degats`, `this.porteeAttaque`… et non les constantes de base, dans le gameplay.

## Pièges connus

- **`scene.restart()` réutilise l'instance de la scène** : tout état de partie doit être réinitialisé dans `create()` (score, vie, charge, timers…). Un champ oublié fuit entre deux parties.
- **Les ennemis détruits restent parfois référencés** : toujours tester `if (!e || !e.active) return;` avant d'utiliser un enfant de groupe dans `update()`.
- **Coordonnées du niveau** : grille de 32 px, monde de 1920×600 (60 tuiles) — mais **800×600 dans les salles de boss** (`this.salleBoss` : `niveau > 1 && niveau % 5 === 1`, arène d'un écran, sol plat, pas de pièces). `world.setBounds`, `cameras.main.setBounds`, `creerNiveau` et `creerEnnemis` dépendent tous de ce flag. Les plateformes sont `[colonne, rangée, largeur]` dans `creerNiveau()`.
- **Le boss vit hors des groupes** `ennemis`/`tireurs` (c'est un sprite isolé, `this.boss`) : `verifierNiveauTermine()`, `majScore()` **et `appliquerCoups()`** (la mêlée) le traitent à part — toute nouvelle logique « tous les ennemis morts » ou « frapper les ennemis » doit l'inclure (oublié une fois : la mêlée ne touchait pas le boss). Ses points valent `e.points` (500), comme les autres ennemis (50/75).
- **Portée de mêlée vs rayon de contact** : l'attaque (80 px) doit rester **supérieure** à la distance de contact (somme des demi-largeurs des corps), sinon frapper = échanger des dégâts. Les gros ennemis sont frappés **au bord de leur corps** (`body.left`/`body.right` dans `appliquerCoups`), pas au centre de leur sprite — le boss (sprite 112, corps 70 via `body.setSize(70, 96, false)` + `setOffset(21, 12)` : cornes et bras débordent) est ainsi atteignable sans s'encastrer dedans.
- **Écrasement des ennemis qui survivent au coup** : après un stomp, les boîtes se chevauchent encore pendant le rebond (`velocity.y < 0` → `ecrase` faux → dégâts au frame suivant). La grâce `this.rebonds` (Map ennemi → échéance, 300 ms) dans `contactEnnemi` et `contactBoss` l'empêche — ne pas la retirer, et l'ajouter à tout nouveau contact joueur/ennemi.
- **Portée des tireurs** : `TIREUR_PORTEE` doit rester cohérente avec `BOULE_VITESSE` et la durée de vie des projectiles (3 s dans `majProjectiles`), sinon les boules disparaissent avant d'atteindre le joueur.
- **Modules ES** : les imports relatifs doivent inclure l'extension `.js` (`'../config.js'`) ; `index.html` doit charger `phaser.min.js` **avant** le module (le global `Phaser` doit exister quand les classes `extends Phaser.Scene` sont évaluées) ; toute erreur de chargement s'affiche dans la console F12, pas à l'écran.
- **Animations du joueur** : choisies exclusivement par `majAnimationJoueur()` (priorité blessé > dash > attaque > soin > saut > course > idle), appelée à chaque `update()` — ne pas multiplier les `play()` dispersés. Le corps de collision du chevalier est plus petit que sa frame (56×56) : `setSize(26, 48)` + `setOffset(15, 4)`, pieds alignés sur la ligne de sol de la frame (y = 52). Toute nouvelle animation doit exister dans `BootScene.creerAnimations()`. La feuille source `sources/Knight sprite sheet.png` (7 rangées : idle, attaque, soin, blessé, dash, saut, course) est normalisée par `outils/normaliser-chevalier.js` — le relancer (`node outils/normaliser-chevalier.js`) après toute mise à jour de la feuille, et mettre à jour `N_RANGEES` si le nombre de rangées change.
- **Audio** : les navigateurs bloquent le son tant que la page n'a reçu aucun geste (non contournable en code) ; un `play()` pendant la phase verrouillée est ignoré. `MenuScene` tente donc la musique dès `create()`, la rejoue sur `sound.once('unlock')` et réessaie chaque seconde (timer + garde `!this.lance`) — `jouerMusique` est idempotent, pas de doublon. Les musiques vivent dans le gestionnaire global de Phaser et sont commutées uniquement par `js/audio.js` (`jouerMusique` / `jouerMusiqueBoss` / `arreterMusiques`) — ne pas faire de `sound.play` de musique ailleurs. Musique de boss = intro puis boucle (chaînage dans `jouerMusiqueBoss`). La cinématique de fin est un mp4 facultatif : si le fichier manque, échoue à charger (`loaderror`) ou ne démarre pas en 4 s (`videoDemarre` + timer), `FinScene` retombe sur l'écran de victoire — pas d'écran noir. Pièges Phaser Video : ni `setScale` dans `play`/`playing` (`videoWidth` du game object pas toujours fiable), ni l'événement `playing` (pas émis de façon fiable) — cadrage et détection de démarrage dans `update()` via l'élément sous-jacent (`this.video.video.videoWidth` / `.currentTime > 0.1`, gardes `> 0`). La vidéo ne se passe qu'avec ÉCHAP (`keydown-ESC`) ; l'arrivée est en fondu (`fadeOut` dans `finDePartie`, `fadeIn` dans `FinScene`).
- **Sons en boucle** : ne jamais démarrer un son en boucle par un `sound.play(..., { loop: true })` répété — chaque appel crée une nouvelle instance qui se superpose et devient irrécupérable via `sound.get()`. Créer **une seule instance explicite** (`this.sonCanal = this.sound.add(..., { loop: true })` dans `create()`, détruite au `shutdown`) et la piloter avec `play()` / `stop()` (voir `arreterCanalisation()`).
- **Windows** : des échecs d'écriture transitoires (`WinError 5, Accès refusé`) peuvent survenir sur les fichiers du projet — rejouer simplement l'opération.
