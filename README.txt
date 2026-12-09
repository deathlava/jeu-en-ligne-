ARÈNE WARRIOR — PIXEL ART / PVP / BOUTIQUE

Lancement : ouvrir index.html dans un navigateur moderne.

Commandes clavier :
- ZQSD ou WASD : déplacement
- Flèches : viser
- Espace : attaquer / tirer
- Maj : dash
- Échap : pause
- M : activer/désactiver le son

Modes :
- Solo : survie contre les ennemis.
- Multijoueur : PvP entre joueurs, sans monstres ni vagues PvE.
- L’hôte choisit une carte dans le salon : Jardin fortifié, Ruines souterraines ou Désert oublié.
- Protection temporaire de 10 secondes au début du match et à l’arrivée d’un joueur.

Boutique :
- Couteau : arme de départ gratuite, attaque au corps à corps.
- Pistolet : 120 pièces.
- Sniper : 350 pièces.
- Skins cosmétiques achetables avec l’or ; ils ne changent pas les statistiques.
- Les armes et skins débloqués sont sauvegardés localement.

Le multijoueur utilise PeerJS et nécessite une connexion Internet. Le ZIP ne publie pas automatiquement la version sur GitHub.

\nMISE A JOUR BACKROOMS / CARTES / EVENEMENTS
- Ajout de la carte Backrooms — Niveau 0, avec moquette jaune, murs de bureaux et éclairages fluorescents en pixel art.
- Ajout des cartes Station gelée et Quartier néon.
- L'hôte peut sélectionner plusieurs cartes dans le salon (Ctrl-clic), puis une carte est choisie aléatoirement au lancement de chaque match.
- Ajout d'un événement temporaire de survitesse annoncé à l'hôte pendant les matchs PvP.
- Le PvP reste sans ennemis PvE. Les armes et skins de la boutique restent séparés des statistiques.


COMPTE LOCAL ET SAUVEGARDES (VERSION ACTUELLE)
- Création d'un compte local avec pseudo, adresse e-mail et mot de passe.
- Connexion et option « Se souvenir de moi ».
- Les sauvegardes de progression sont séparées par compte sur ce navigateur.
- Le mot de passe est stocké sous forme d'empreinte SHA-256 locale, pas en clair.
- Export et import manuels de la progression en fichier JSON pour changer d'ordinateur.
- Limites importantes : aucun serveur ni base de données n'est inclus. Le compte n'existe que dans ce navigateur ; effacer ses données peut faire perdre les comptes et sauvegardes locales. L'adresse e-mail n'est pas vérifiée et la réinitialisation du mot de passe par e-mail n'est pas disponible. Les profils publics, amis et classements mondiaux/entre amis ne peuvent pas fonctionner sans backend en ligne. Ne réutilise pas un mot de passe important sur cette version locale.
\nCORRECTION MENU PAUSE\n- Le menu Échap propose maintenant « Retour au menu principal ».\n- En multijoueur, cette action ferme la connexion de la session avant le retour au menu.\n\nCOSMETIQUES\n- Les skins de personnage changent la tenue/couleur du personnage.\n- Les apparences d'armes changent la finition de l'arme visible à côté du personnage.\n- Les effets de tir changent la couleur des projectiles.\n- Les cosmétiques sont purement visuels et sont sauvegardés par compte local. En PvP, les tenues, armes cosmétiques et effets sélectionnés sont transmis aux autres joueurs dans les données de présence.\n