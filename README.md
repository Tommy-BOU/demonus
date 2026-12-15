# Mini Platformer Roguelite (Phaser 3)

Petit jeu d'action-plateforme 2D en HTML5/JavaScript, en **boucle roguelite** : chaque niveau terminé offre une amélioration à choisir, mais le suivant est plus dur — et une mort fait tout perdre. Phaser 3 est fourni en local (`lib/phaser.min.js`) : aucune connexion internet ni installation nécessaires.

## Lancer le jeu

Double-clique sur `index.html` — c'est tout.

Alternative : servir le dossier avec un petit serveur HTTP, par exemple :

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
| R | Recommencer le niveau courant (après une mort : lance une nouvelle partie) |

## La boucle roguelite

1. **Élimine tous les ennemis du niveau** (6 au niveau 1).
2. L'écran propose **3 améliorations tirées au hasard** — choisis-en une (clic ou 1/2/3) : vie max, dégâts, capacité de la fiole, saut supplémentaire, durée des i-frames, recharge du dash, portée d'attaque, vitesse de soin, vitesse de déplacement, fiole plus vorace…
3. **Un nouveau niveau se recharge, plus dur** : +1 rôdeur et +1 tireur par niveau, et les tireurs changent de place à chaque fois.
4. En cas de mort : **retour au niveau 1, toutes les améliorations sont perdues**. Le score cumulé aussi — `R` relance une partie propre.

## Règles (en jeu)

- **Rôdeurs** (rouges, 1 PV, +50) : patrouillent, dangereux au contact.
- **Tireurs** (violets, 2 PV, +75) : immobiles, crachent des boules de feu (+5 si tu en détruis une d'un coup).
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
├── index.html          # page unique : charge Phaser puis le jeu
├── lib/
│   └── phaser.min.js   # Phaser 3.87, vendu en local (jeu jouable hors ligne)
├── js/
│   └── main.js         # tout le code du jeu (~700 lignes, vanilla JS)
└── README.md
```

## Architecture du code

Tout le jeu tient dans `js/main.js`, sans build ni dépendance npm :

- **`BootScene`** — scène d'amorçage : génère toutes les textures en code (joueur, blocs, pièces, ennemis, boules de feu, arc d'attaque, halo de soin, nuages) via `creerTextures()`. Aucune image à fournir, aucun asset externe.
- **`JeuScene`** — scène principale, découpée en méthodes :
  - `creerNiveau()` / `creerEnnemis()` / `creerCollisions()` / `creerUI()` : construction depuis des tableaux de données ;
  - `update()` : boucle de jeu — déplacement, dash, saut (buffer + coyote + hauteur variable), attaque, soin, patrouilles, tirs ;
  - méthodes d'événements : `contactEnnemi`, `blesser`, `degatEnnemi`, `prendrePiece`, `niveauTermine`, `perdre`… ;
  - **boucle roguelite** : l'état de la partie (`niveau`, `ameliorations`, `score`) vit dans le *registry* de Phaser (`this.registry.get('run')`) et survit à `scene.restart()` — seule la mort le remet à zéro (`reinitialiserPartie()`). Les valeurs effectives (vie max, dégâts, portée…) sont recalculées dans `create()` via `valeursDepuisAmeliorations()`.
- **Physique arcade** : gravité 1300 (montée) / 2000 (descente), monde de 1920×600 px sur une grille de tuiles de 32 px, caméra qui suit le joueur.

## Réglages et équilibrage

Toutes les constantes de gameplay sont regroupées en tête de `js/main.js`, commentées, prêtes à modifier :

- **Contrôle** : `VITESSE`, `SAUT_PLEIN`, `SAUT_AIR`, `COYOTE_MS` (120), `BUFFER_MS` (140), `COUPE_SAUT` (0.4), `GRAVITE`/`GRAVITE_CHUTE`, `MAX_CHUTE` ;
- **Combat** : `VIE_MAX` (5), `INVINCIBLE_MS` (1000), `DASH_VITESSE`/`DUREE`/`RECHARGE`, `ATTAQUE_PORTEE` (80)/`DUREE`/`RECHARGE`, `BOULE_VITESSE`, `TIREUR_PORTEE`, `TIREUR_CADENCE_MS` ;
- **Fiole de soin** : `CHARGE_MAX` (9), `CHARGE_PAR_COUP` (3), `COUT_SOIN` (3), `FOCUS_DUREE_MS` (900) ;
- **Roguelite** : réserve `AMELIORATIONS` (10 améliorations, chacune avec sa fonction `appliquer`) et scalage de la difficulté dans `creerEnnemis()` (`+1` rôdeur et `+1` tireur par niveau) ;
- **Niveau** : tableaux `rangees` (plateformes), `posPieces` (pièces), `rodeurs` et `tireurs` (ennemis) dans `creerNiveau()` / `creerEnnemis()`.

> Le niveau fait 60 tuiles de large (`world.setBounds(0, 0, 1920, …)`) : si tu rallonges le niveau, pense à agrandir les limites du monde et de la caméra.
