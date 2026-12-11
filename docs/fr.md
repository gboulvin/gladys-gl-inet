# GL.iNet

Surveillez et pilotez vos routeurs de voyage GL.iNet depuis Gladys, sur votre réseau local.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **GL.iNet** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et renseignez :

- **Adresse du routeur** : l'adresse IP ou le nom du routeur sur votre réseau (par défaut chez GL.iNet : `192.168.8.1`).
- **Nom d'utilisateur** : `root` sur le firmware GL.iNet.
- **Mot de passe d'administration** : celui de l'interface web du routeur.
- **Intervalle de rafraîchissement** : fréquence de lecture du routeur (une minute minimum).

Le bouton **Tester la connexion** vérifie l'adresse et le mot de passe. Tout reste sur votre réseau local : aucun compte cloud n'est nécessaire.

## Utilisation

Ouvrez l'onglet **Découverte** et ajoutez le routeur. Il fournit le nombre de clients connectés, la température du processeur, l'utilisation de la mémoire, la durée de fonctionnement, et deux interrupteurs pour activer ou couper le Wi-Fi 2,4 GHz et 5 GHz. Si le routeur est injoignable, l'intégration l'indique dans son statut.

Les lectures s'appuient sur l'API du firmware GL.iNet 4.x ; une valeur que votre modèle ne fournit pas n'est simplement pas affichée.

## Scènes et tableaux de bord

- **Déclencheurs** : _Client connecté_ et _Client déconnecté_ se déclenchent quand un appareil rejoint ou quitte le réseau du routeur. Filtrez sur le routeur et sur l'adresse MAC du client (en minuscules), et utilisez le nom, la MAC et l'adresse IP du client dans la scène.
- **Actions** : _Rafraîchir le routeur_, _Activer ou couper une bande Wi-Fi_ et _Redémarrer le routeur_.
- **Widget** : _État du routeur_ affiche les clients, la mémoire, la température, la connexion, le modèle, le firmware et l'état du Wi-Fi, avec un bouton de rafraîchissement.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-gl-inet/issues).
