# Too Good To Go

Suivez dans Gladys les paniers anti-gaspi de vos magasins **Too Good To Go** favoris : nombre de paniers disponibles, prix, créneau de retrait, et des scènes qui vous préviennent dès qu'un panier revient.

L'intégration utilise le service en ligne de Too Good To Go (connexion internet nécessaire) avec votre compte de l'application. Too Good To Go ne publie pas d'API officielle : l'intégration parle à l'API de l'application mobile, comme l'intégration Home Assistant.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Too Good To Go** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Connexion au compte

1. Ouvrez l'onglet **Configuration** de l'intégration, saisissez l'**adresse e-mail** de votre compte Too Good To Go et **enregistrez**.
2. Cliquez sur **Envoyer l'e-mail de connexion**. Too Good To Go vous envoie un e-mail avec un lien et un code PIN.
3. Au choix :
   - ouvrez l'e-mail **sur un ordinateur** (pas sur le téléphone où l'application est installée, qui ouvrirait l'application) et cliquez sur le lien : l'intégration le détecte dans les deux minutes ;
   - ou saisissez le **code PIN** de l'e-mail dans **Confirmer le code PIN**.
4. L'état de l'intégration passe à « connecté ». La session est gardée : inutile de recommencer après un redémarrage.

**Tester la connexion** relit vos favoris et affiche leur nombre. **Se déconnecter** oublie la session.

## Options

- **Autres paniers à suivre** : des identifiants de paniers à suivre sans les mettre en favoris, séparés par des virgules. L'identifiant est la fin du lien de partage d'un panier (`share.toogoodtogo.com/item/<id>`).
- **Intervalle de rafraîchissement** : 300 secondes par défaut, 120 au minimum. Too Good To Go bloque les clients qui l'interrogent trop souvent : si l'état indique « requêtes limitées », augmentez l'intervalle.
- **Fuseau horaire** : celui des créneaux de retrait (`Europe/Paris` par défaut).

## Appareils

Ouvrez l'écran **Découverte** de l'intégration : chaque magasin favori (et chaque panier suivi) y apparaît comme un appareil. Ajoutez ceux qui vous intéressent. Chaque appareil a (noms des fonctionnalités en anglais, renommables dans Gladys) :

- **Paniers disponibles** (`Bags available`) : le nombre de paniers restants (0 = épuisé) ;
- **Prix** (`Price`) et **Valeur d'origine** (`Original value`) du panier ;
- **Créneau de retrait** (`Pickup window`) : par exemple `18:00–18:30` aujourd'hui, ou `2026-12-01 18:00–18:30` un autre jour.

Un magasin ajouté plus tard en favori dans l'application apparaît dans la Découverte au rafraîchissement suivant.

## Scènes et tableaux de bord

**Déclencheurs** (carte « Too Good To Go » de l'éditeur de scènes) :

- **Paniers disponibles** : un magasin suivi qui n'avait plus de panier en propose à nouveau. Filtre : le magasin (facultatif). Variables : nom du magasin, nombre de paniers, prix, devise, créneau de retrait, lien vers le panier — par exemple pour envoyer « 3 paniers chez Boulangerie Martin, 18:00–18:30 ».
- **Paniers épuisés** : un magasin suivi n'a plus de panier. Variable : nom du magasin.
- **Reconnexion à Too Good To Go requise** : Too Good To Go a refusé la session, les magasins ne sont plus mis à jour. Variable : la raison.

Le premier relevé après un démarrage ne déclenche rien : il sert de point de départ.

**Actions** :

- **Actualiser les magasins Too Good To Go** : relit les favoris tout de suite. Résultats : nombre de magasins suivis, de magasins avec des paniers, de paniers au total.
- **Lire les paniers d'un magasin** : le dernier état connu d'un magasin (nom, paniers, prix, devise, créneau, lien), à utiliser dans un message.

**Widget « Favoris Too Good To Go »** : le nombre de magasins avec des paniers et de paniers disponibles, la liste des magasins (ceux qui ont des paniers d'abord) avec créneau, prix et lien vers l'application, l'état du compte, l'heure du dernier relevé et un bouton **Actualiser**. Réglage : n'afficher que les magasins qui ont des paniers.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-too-good-to-go/issues).
