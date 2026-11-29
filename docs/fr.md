# Texecom

Suivez votre centrale d'alarme Texecom Premier / Premier Elite dans Gladys, sur votre réseau local : les zones (détecteurs) et la mise en service des secteurs, en temps réel. Pas de cloud, pas de compte.

## Prérequis

- Une centrale Texecom Premier ou Premier Elite équipée d'un module **ComIP** ou **SmartCom** relié à votre réseau.
- Le port de communication du module réglé sur **Crestron System** (menu installateur de la centrale, en général fait par votre installateur). Un SmartCom déjà utilisé par l'application Texecom Connect ne peut pas servir Gladys en même temps.
- Une adresse IP fixe pour le module (réservation DHCP dans votre box ou votre routeur).

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Texecom** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Adresse IP du module** : l'adresse du ComIP / SmartCom, par exemple `192.168.1.50`.
- **Port** : `10001` par défaut sur un ComIP.
- **Secteurs** : les secteurs à suivre, séparés par des virgules, sous la forme `numéro:nom`, par exemple `1:Maison, 2:Garage`.
- **Zones** : les zones à suivre, sous la forme `numéro:nom:type`, par exemple `1:Porte d'entrée:opening, 2:Couloir:motion, 3:Cuisine:smoke`. Le type vaut `motion` (mouvement), `opening` (ouverture), `smoke` (fumée), `leak` (fuite d'eau) ou `vibration` ; `motion` s'il est omis.

La centrale n'envoie que des numéros : les noms et types saisis ici sont ceux qu'affiche Gladys. Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration indique si la centrale répond et quels secteurs sont armés.

## Appareils

Ouvrez l'onglet **Découverte** et ajoutez les appareils :

- **Secteur** : _Armed_ (1 quand il est armé, y compris pendant la temporisation d'entrée et l'alarme), _Intruder alarm_ (1 pendant une alarme) et _Status_, un texte parmi `disarmed` (désarmé), `arming` (temporisation de sortie), `armed` (armé), `entry` (temporisation d'entrée) et `alarm` (alarme).
- **Zone** : la détection (mouvement, fumée, fuite, vibration : 1 en cas de détection ; ouverture : 1 fermé, 0 ouvert) et _Tamper_ (1 en cas d'autoprotection).

Toutes les valeurs sont en lecture seule et mises à jour dès que la centrale signale un changement : utilisez-les dans vos scènes (« quand le secteur Maison passe en alarme, allumer toutes les lumières »). Une zone affiche sa première valeur à son premier changement après la connexion.

## Limites

- Supervision uniquement : l'armement et le désarmement depuis Gladys ne sont pas pris en charge (comme l'intégration Home Assistant).
- Le ComIP ne sert qu'un client à la fois.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-texecom/issues).
