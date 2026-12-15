# Demonus (Phaser 3)

Petit jeu d'action-plateforme 2D en HTML5/JavaScript, en **boucle roguelite** : chaque niveau terminé offre une amélioration à choisir, mais le suivant est plus dur — et une mort fait tout perdre. Phaser 3 est fourni en local (`lib/phaser.min.js`) : aucune connexion internet ni installation nécessaires.

## Lancer le jeu

Le code utilise des **modules ES** : il doit être servi par un serveur HTTP local — ouvrir `index.html` directement depuis l'explorateur ne fonctionnera pas (blocage CORS du navigateur).

- **Le plus simple (Windows)** : double-clic sur `jouer.bat` — il lance le serveur local et ouvre le jeu dans ton navigateur.
- **À la main** :

```bash
python -m http.server 8741
# puis ouvrir http://localhost:8741
```

## Commandes

| Touche | Action |
|---|---|
| ← / → ou Q / D | Se déplacer |
| ↑ ou Espace | Sauter (double saut possible en l'air) — **maintenir = plus haut, relâcher tôt = petit saut** |
| X | **Attaque de mêlée** (détruit aussi les boules de feu, recharge la fiole) |
| C | **Dash** : rapide et **invincible** pendant toute sa durée |
| S (maintenu) | **Soin « Focus »** : ~0,9 s immobile → consomme 3 unités de fiole, rend 1 PV |
| 1 / 2 / 3 | Choisir une amélioration (écran de fin de niveau, ou clic sur la carte) |
| R | Recommencer le niveau courant (dans l'état où tu y es entré — après une mort : nouvelle partie) |
| Échap | Retour au menu principal |
| M | Couper / rétablir le son |

## La boucle roguelite

1. **Élimine tous les ennemis du niveau** (6 au niveau 1).
2. L'écran propose **3 améliorations tirées au hasard** — choisis-en une (clic ou 1/2/3) : vie max, dégâts, capacité de la fiole, saut supplémentaire, durée des i-frames, recharge du dash, portée d'attaque, vitesse de soin, vitesse de déplacement, fiole plus vorace…
3. **Un nouveau niveau se recharge, plus dur** : +1 rôdeur et +1 tireur par niveau, et les tireurs changent de place à chaque fois — et **toutes les 5 salles, place au boss** (voir plus bas).
4. Ta **vie et la charge de la fiole sont conservées d'une salle à l'autre** — aucune régénération gratuite entre deux salles (l'amélioration « Cœur solide » donne aussi son point de vie immédiatement).
5. En cas de mort : **retour au niveau 1, toutes les améliorations sont perdues**. Le score cumulé aussi — `R` relance une partie propre.

## Le boss (toutes les 5 salles)

- Après 5 salles normales (niveaux 6, 11, 16…), le **combat de boss** se déclenche dans une **arène fermée** : sol plat, pas de pièces, pas d'autres ennemis — un **démon** gardé par des feux et des tombes.
- Le boss est **massif** : **20 PV**, **2 dégâts** au contact — et il **bondit au-dessus de la salle pour t'écraser**. À l'atterrissage, une **zone de choc** inflige aussi 2 dégâts si tu es au sol autour du point d'impact.
- Le bond est **télégraphié** : le boss s'écrase au sol 450 ms avant de sauter — c'est le moment d'esquiver (dash, saut, changement de direction).
- Tu peux lui infliger des dégâts en **lui sautant dessus** (rebond) ou à l'**attaque de mêlée**. Sa **barre de vie** s'affiche en haut de l'écran.
- Victoire : **tuer le démon termine la partie** — la cinématique de fin se lance (vidéo `assets/video/cinematique.mp4` si tu en as déposé une, sinon directement l'écran), puis l'écran de victoire avec ton **score final** et ton **record**.

## Règles (en jeu)

- **Zombies** (rôdeurs, 1 PV, +50) : patrouillent en marchant, dangereux au contact.
- **Squelettes** (tireurs, 2 PV, +75) : immobiles, lancent des boules de feu (+5 si tu en détruis une d'un coup).
- Tu as **5 points de vie** (barre en haut à gauche). Chaque dégât déclenche un recul + 1 s d'invincibilité (clignotement).
- **Le dash rend invincible** : il traverse ennemis et projectiles sans dégâts — c'est ton outil d'esquive.
- Écraser un ennemi en sautant dessus lui inflige aussi un dégât (avec rebond).
- **Fiole de soin (style Hollow Knight)** : se recharge de **+3 par coup porté** à un ennemi (+1 par boule de feu détruite), capacité max 9. Maintenir **S** immobile au sol canalise un soin (0,9 s, halo vert) qui consomme 3 unités et rend 1 PV — enchaînable tant que S reste tenu. Toute interruption (mouvement, saut, dash, dégât) annule la concentration.
- Les **pièces** (+10) donnent un bonus de +50 au score **du niveau** si tu les as toutes ; le score se cumule d'un niveau à l'autre.

## Mécaniques de saut (game feel)

- **Input buffer (140 ms)** : un appui de saut fait jusqu'à 140 ms *avant* l'atterrissage part dès que le joueur touche le sol.
- **Coyote time (120 ms)** : on peut encore sauter jusqu'à 120 ms après avoir quitté le bord d'une plateforme.
- **Hauteur variable** : relâcher le bouton en pleine montée réduit la vitesse verticale à 40 % → petit saut.
- Chute plus lourde que la montée (2000 contre 1300) → le saut « pique » vers le bas, moins flottant.

## Structure du projet

```text
platformer/
├── index.html          # page unique : Phaser (script classique) + js/main.js (module ES)
├── jouer.bat           # (Windows) lance le serveur local et ouvre le jeu
├── package.json        # déclare "type": "module" (pour node --check) — aucune dépendance
├── lib/
│   └── phaser.min.js   # Phaser 3.87, vendu en local (global `Phaser`)
├── sources/                 # feuilles d'sprites et tilemap fournis (sources) :
│   ├── Knight sprite sheet.png  #   chevalier, zombie (rôdeur), squelette (tireur),
│   ├── zombie 16x16.png         #   démon (boss), plus le tilemap du décor —
│   ├── skeleton 16x16.png       #   normalisés par outils/ vers assets/
│   ├── demon 64x64.png
│   └── dark fantasy tilemap.png
├── audio/                  # effets + musiques fournis (thèmes menu / combat / boss)
├── assets/                 # feuilles normalisées + tuiles/décors chargés par le jeu
│   └── video/cinematique.mp4  # (à déposer) cinématique de fin — H.264/AAC
├── outils/                  # scripts de dev : normalisation des feuilles, extraction du tilemap
└── js/
    ├── config.js           # constantes de réglage + réserve d'améliorations roguelite
    ├── audio.js            # commutation des musiques (menu / combat / boss) + volumes
    ├── main.js             # point d'entrée : configuration et démarrage de Phaser
    └── scenes/
        ├── boot-scene.js   # chargement de tout, animations, dernières textures en code
        ├── menu-scene.js   # menu principal (Espace : nouvelle partie)
        ├── jeu-scene.js    # scène principale : gameplay, combat, UI, roguelite
        └── fin-scene.js    # cinématique mp4 + écran de victoire + record
```

## Architecture du code

Modules ES (`import`/`export`) chargés directement par le navigateur — aucun bundler, aucune dépendance npm. `index.html` charge d'abord `lib/phaser.min.js` en script classique (il définit le global `Phaser`), puis `js/main.js` en module : les modules s'exécutant après le parsing, le global est déjà disponible.

- **`js/config.js`** — toutes les constantes de réglage (contrôle, combat, fiole), la réserve `AMELIORATIONS` (avec sa fonction `appliquer` par amélioration) et `valeursDepuisAmeliorations()` qui recalcule les valeurs effectives d'une partie. C'est LE fichier à toucher pour l'équilibrage.
- **`js/scenes/boot-scene.js`** — scène d'amorçage : charge les **sprite sheets** (chevalier 56×56 : idle, attaque, soin, blessé, dash, saut ; zombie et squelette 48×48 : idle + marche/attaque ; démon 112×112 : idle + cycle de saut) et les **éléments du tilemap** (tuiles de sol, plateforme de pierre, arbres, tombes, champignons, feu, brume), crée toutes les animations, puis génère les dernières textures en code (pièce, boule de feu, arc d'attaque, halo). Les feuilles normalisées se régénèrent avec `node outils/normaliser-chevalier.js`, `node outils/normaliser-ennemis.js` et `node outils/extraire-tuiles.js`.
- **`js/scenes/jeu-scene.js`** — scène principale, découpée en méthodes :
  - `creerNiveau()` / `creerEnnemis()` / `creerCollisions()` / `creerUI()` : construction depuis des tableaux de données ;
  - `update()` : boucle de jeu — déplacement, dash, saut (buffer + coyote + hauteur variable), attaque, soin, patrouilles, tirs ;
  - méthodes d'événements : `contactEnnemi`, `blesser`, `degatEnnemi`, `prendrePiece`, `niveauTermine`, `perdre`… ;
  - **boucle roguelite** : l'état de la partie (`niveau`, `ameliorations`, `score`, `vie`, `charge`) vit dans le *registry* de Phaser (`this.registry.get('run')`) et survit à `scene.restart()` — seule la mort le remet à zéro (`reinitialiserPartie()`). Les valeurs effectives (vie max, dégâts, portée…) sont recalculées dans `create()` via `valeursDepuisAmeliorations()`.
- **`js/main.js`** — point d'entrée : importe les deux scènes et lance `new Phaser.Game(...)`.
- **Physique arcade** : gravité 1300 (montée) / 2000 (descente), monde de 1920×600 px sur une grille de tuiles de 32 px, caméra qui suit le joueur.

## Réglages et équilibrage

Toutes les constantes de gameplay sont regroupées en tête de `js/config.js`, commentées, prêtes à modifier :

- **Contrôle** : `VITESSE`, `SAUT_PLEIN`, `SAUT_AIR`, `COYOTE_MS` (120), `BUFFER_MS` (140), `COUPE_SAUT` (0.4), `GRAVITE`/`GRAVITE_CHUTE`, `MAX_CHUTE` ;
- **Combat** : `VIE_MAX` (5), `INVINCIBLE_MS` (1000), `DASH_VITESSE`/`DUREE`/`RECHARGE`, `ATTAQUE_PORTEE` (80)/`DUREE`/`RECHARGE`, `BOULE_VITESSE`, `TIREUR_PORTEE`, `TIREUR_CADENCE_MS` ;
- **Fiole de soin** : `CHARGE_MAX` (9), `CHARGE_PAR_COUP` (3), `COUT_SOIN` (3), `FOCUS_DUREE_MS` (900) ;
- **Roguelite** : réserve `AMELIORATIONS` (10 améliorations, chacune avec sa fonction `appliquer`) et scalage de la difficulté dans `creerEnnemis()` (`+1` rôdeur et `+1` tireur par niveau) ;
- **Niveau** : tableaux `rangees` (plateformes), `posPieces` (pièces), `rodeurs` et `tireurs` (ennemis) dans `creerNiveau()` / `creerEnnemis()`.

> Le niveau fait 60 tuiles de large (`world.setBounds(0, 0, 1920, …)`) : si tu rallonges le niveau, pense à agrandir les limites du monde et de la caméra.

## Héberger le jeu en ligne (GitHub Pages)

Le jeu est 100 % statique : il se partage gratuitement via GitHub Pages.

1. Crée un dépôt public sur github.com (par ex. `demonus`), sans fichier initial ;
2. Pousse le projet :

   ```bash
   git remote add origin https://github.com/<pseudo>/demonus.git
   git push -u origin main
   ```

3. Sur la page du dépôt : **Settings → Pages → Build and deployment → Source : Deploy from a branch**, branche `main`, dossier `/ (root)`, puis **Save** ;
4. Attends 1 à 2 minutes : le jeu est en ligne sur `https://<pseudo>.github.io/demonus/` — un simple lien à partager.

> Notes : le fichier `.nojekyll` à la racine évite tout traitement Jekyll côté GitHub. Les musiques sont en `.ogg` (lisible par Chrome, Firefox, Edge ; les Safari récents seulement) — les effets (mp3/wav) passent partout.
