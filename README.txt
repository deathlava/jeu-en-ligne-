ARÈNE WARRIOR — REFONTE PvP / GRANDES CARTES / BOUTIQUE DU JOUR

Lancement : ouvrir index.html dans un navigateur moderne (Chrome, Edge, Firefox). Aucun serveur nécessaire.

Commandes clavier :
- ZQSD ou WASD : déplacement
- Flèches ou souris : viser
- Espace ou clic : tirer
- Maj : dash
- R : recharger (armes à munitions)
- Échap : pause
- M : activer/désactiver le son
- Ctrl+Maj+A : panneau admin (mot de passe par défaut : admin123, modifiable dans le panneau)

MODES
- Solo : survie contre des vagues d'ennemis (conservé).
- Multijoueur PvP : héberger ou rejoindre avec un code de salon à 4 lettres (PeerJS, sans serveur). Le mode en ligne ne fonctionne PAS depuis un fichier ouvert en local ou certaines previews : héberge le jeu en ligne (Netlify Drop, ou GitHub Pages en rendant le dépôt public).

NOUVEAUTÉS DE CETTE VERSION
- Grandes cartes 2400×1600 (plus grandes que l'écran) avec caméra qui suit le joueur, mini-carte en haut à droite (murs, ennemis, gemmes, joueurs) et limites du monde claires.
- 6 cartes : Jardin fortifié, Ruines souterraines, Désert oublié, Backrooms Niveau 0, Station gelée, Quartier néon. Aperçu de la carte + description dans le salon, sélection multiple avec tirage au sort, synchronisée en ligne.
- Murs avec collisions réelles (joueurs, ennemis, balles des deux camps). Contours, structures avec passages, colonnes.
- 16 armes : couteau, katana, hache, marteau, faux, pistolet, revolver, double pistolet, pistolet-mitrailleur, fusil d'assaut, fusil à pompe, sniper, arbalète, lanceur de glace, arme électrique, arme à plasma (légendaire). Munitions, rechargement (R), cadence, dispersion et plombs multiples équilibrés.
- Événements aléatoires synchronisés : SURVITESSE, BROUILLARD, PANNE GÉNÉRALE, GRAVITÉ LUNAIRE, DOUBLE DÉGÂTS, ZONE DANGEREUSE, CAISSES SURPRISE (détruisibles : or + gemmes). Annoncés à tous les joueurs.
- Monnaies : or (parties) + gemmes (boss, caisses, défis, victoires PvP).
- Boutique avec rotation quotidienne (minuit UTC) (identique pour tous, calculée sur l'heure), compte à rebours, 3 objets légendaires en gemmes, historique des achats.
- Inventaire (bouton 🎒) : onglets armes / skins / finitions d'armes / effets / légendaires, équiper en un clic, sauvegardé.
- Progression : niveau d'arène, XP, titres, défis quotidiens (3) et hebdomadaires (2) récompensés en gemmes, historique des 10 dernières parties.
- Protection de 10 secondes au début du match, affichée autour de chaque joueur.

BUGS CORRIGÉS
- Les boutons du menu ne répondaient pas dans l'ancienne version publiée (script coupé) : corrigé.
- La visée à la souris ne suivait pas la caméra : corrigé.
- Le dash et la pause fonctionnent de façon cohérente avec les murs.
- Les balles ennemies sont aussi bloquées par les murs.

DÉPLOIEMENT EN LIGNE (pour jouer avec tes potes)
1. Netlify Drop (le plus simple) : va sur https://app.netlify.com/drop et glisse-dépose le dossier (index.html + game.js). Tu obtiens un lien public immédiatement.
2. GitHub Pages : rends le dépôt public, puis Settings > Pages > branche main. Lien : https://<ton-compte>.github.io/<depot>/.
Aucun serveur à déployer : le multijoueur passe par le broker public PeerJS.

FONCTIONNALITÉS NON TERMINÉES (honnêteté)
- Escaliers / plateformes à plusieurs niveaux : non implémenté (le jeu reste en 2D vue de dessus).
- Classement global entre tous les joueurs : impossible sans serveur ; l'historique local et le score de salon restent disponibles.
- La rotation de la boutique est calculée sur l'heure de chaque joueur : identique pour tous en pratique, mais un vrai contrôle serveur serait plus sûr.
- Le rechargement de l'invité n'est pas visible par l'hôte (l'hôte calcule les dégâts, donc aucune triche possible).
- Le panneau admin est protégé côté client uniquement : un joueur technique peut contourner un mot de passe présent dans le code. Pour une vraie exclusivité, il faudrait un serveur.
