# AGENTS.md — Mini Platformer (Phaser 3)

Instructions pour les agents de code travaillant sur ce projet. Lis-le avant toute modification.

## Qu'est-ce que ce projet ?

Un jeu d'action-plateforme 2D **roguelite** jouable dans le navigateur, écrit en JavaScript vanilla avec **Phaser 3.87** (vendu en local dans `lib/phaser.min.js`). Boucle de jeu : éliminer tous les ennemis du niveau → choisir 1 amélioration parmi 3 tirées au hasard (vie max, dégâts, fiole, sauts, i-frames, dash, portée, vitesse…) → niveau suivant plus dur (+1 rôdeur et +1 tireur par niveau, placement des tireurs aléatoire). Une mort remet la partie à zéro (niveau 1, améliorations perdues). Kit du joueur : double saut (extensible), dash avec invincibilité, attaque de mêlée, barre de vie, fiole de soin à la Hollow Knight.

## Contraintes du projet

- **Aucun build, aucune dépendance npm.** Deux fichiers suffisent : `index.html` charge `lib/phaser.min.js` puis `js/main.js`. Ne pas introduire de bundler, de framework ni de package : le jeu doit rester jouable hors ligne en double-cliquant sur `index.html`.
- **Aucun asset externe.** Toutes les textures sont générées en code dans `BootScene.creerTextures()` (Phaser Graphics + `generateTexture`). N'ajoute pas de fichiers image ; si tu as besoin d'un nouveau visuel, génère-le de la même façon.
- **Un seul fichier de code** : `js/main.js`. Tout y est (2 scènes, ~700 lignes). Garder cette organisation tant que le jeu reste de cette taille.

## Lancer et vérifier

- **Jouer** : ouvrir `index.html` dans un navigateur, ou `python -m http.server 8741` puis http://localhost:8741.
- **Vérification minimale après chaque modification** : `node --check js/main.js` (le projet n'a pas de suite de tests ; c'est le seul check automatisé).
- **Vérification fonctionnelle** : c'est un jeu — tester manuellement dans le navigateur (console F12 pour les erreurs). Les scénarios à ne pas casser : saut/double saut, dash à travers un ennemi sans dégât, coup de mêlée, soin par concentration, fin de niveau → écran de choix d'amélioration → niveau suivant plus dur, mort → `R` relance au niveau 1 sans améliorations.

## Structure

```text
index.html          # page unique
lib/phaser.min.js   # Phaser 3.87 local
js/main.js          # tout le code du jeu
README.md           # doc joueur (commandes, règles, réglages)
```

Dans `js/main.js` :
- constantes de gameplay en tête de fichier, groupées et commentées (contrôle / combat / fiole) ;
- réserve d'améliorations `AMELIORATIONS` (id, titre, desc, `appliquer(v)`) + `valeursDepuisAmeliorations()` qui recalcule les valeurs effectives de la partie ;
- `BootScene` : génère les textures puis lance `JeuScene` ;
- `JeuScene` : `create()` construit tout via `creer*()`, `update()` contient la boucle de gameplay (machine à états `this.etat` : `'jeu'` / `'choix'` / `'perdu'`), les interactions sont dans des méthodes dédiées (`contactEnnemi`, `blesser`, `degatEnnemi`, `sauter`, `dash`, `attaquer`, `appliquerCoups`, `proposerAmeliorations`, `choisirAmelioration`…).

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
5. **État de la partie roguelite** : il vit dans `this.registry` sous la clé `'run'` (`{ niveau, ameliorations, score }`) pour survivre à `scene.restart()`. Ne **jamais** le réinitialiser dans `create()` ; seule `reinitialiserPartie()` (après une mort) y touche. Les valeurs effectives (vie max, dégâts, portée, vitesse…) sont des propriétés d'instance recalculées dans `create()` via `valeursDepuisAmeliorations()` — toujours utiliser `this.vieMax`, `this.degats`, `this.porteeAttaque`… et non les constantes de base, dans le gameplay.

## Pièges connus

- **`scene.restart()` réutilise l'instance de la scène** : tout état de partie doit être réinitialisé dans `create()` (score, vie, charge, timers…). Un champ oublié fuit entre deux parties.
- **Les ennemis détruits restent parfois référencés** : toujours tester `if (!e || !e.active) return;` avant d'utiliser un enfant de groupe dans `update()`.
- **Coordonnées du niveau** : grille de 32 px, monde de 1920×600 (60 tuiles). Les plateformes sont `[colonne, rangée, largeur]` dans `creerNiveau()` ; `world.setBounds` et `cameras.main.setBounds` doivent suivre si le niveau change.
- **Portée des tireurs** : `TIREUR_PORTEE` doit rester cohérente avec `BOULE_VITESSE` et la durée de vie des projectiles (3 s dans `majProjectiles`), sinon les boules disparaissent avant d'atteindre le joueur.
- **Windows** : des échecs d'écriture transitoires (`WinError 5, Accès refusé`) peuvent survenir sur les fichiers du projet — rejouer simplement l'opération.
