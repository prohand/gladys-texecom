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

## Scènes et tableaux de bord

### Déclencheurs de scène

Dans l'éditeur de scènes, l'intégration ajoute cinq déclencheurs. Chaque filtre est facultatif : laissé vide, il accepte tout.

- **Statut d'un secteur Texecom modifié** : un secteur est armé, désarmé, entre en temporisation de sortie ou d'entrée, ou passe en alarme. Filtres : le secteur, le nouveau statut (`disarmed`, `arming`, `armed`, `entry`, `alarm`). Variables : nom et numéro du secteur, nouveau et ancien statut, numéro de l'utilisateur qui a armé ou désarmé.
- **Alarme Texecom déclenchée** : un secteur passe en alarme intrusion. Filtre : le secteur. Variables : nom et numéro du secteur.
- **Zone Texecom modifiée** : une zone détecte, revient au repos ou signale une autoprotection. Filtres : la zone, le nouvel état (`secure`, `active`, `tamper`). Variables : nom, numéro et type de détecteur de la zone, nouvel et ancien état.
- **Code ou badge Texecom utilisé** : un utilisateur s'identifie sur un clavier. Filtres : le numéro d'utilisateur, la méthode (code ou badge). Variables : numéro d'utilisateur, méthode.
- **Connexion à la centrale Texecom modifiée** : la liaison avec la centrale est perdue ou rétablie. Filtre : perdue ou rétablie. Variables : état de la connexion, adresse du module.

L'état que la centrale annonce juste après une connexion ne déclenche rien : seuls les vrais changements le font.

### Action de scène

**Actualiser la centrale Texecom** demande l'état des secteurs à la centrale et le transmet aux actions suivantes : _Centrale a répondu_, _Nombre de secteurs armés_, _Secteurs armés_, _Alarme en cours_, _Secteurs en alarme_ et, si vous avez choisi un secteur, _Statut du secteur_. Une centrale qui ne répond pas ne fait pas échouer la scène : testez _Centrale a répondu_.

### Widget de tableau de bord

Le widget **Centrale Texecom** affiche la connexion, le statut de chaque secteur, le nombre de secteurs armés, de zones actives et d'autoprotections, le nom des zones actives, et un bouton **Actualiser** qui redemande l'état des secteurs à la centrale.

## Limites

- Supervision uniquement : l'armement et le désarmement depuis Gladys ne sont pas pris en charge (comme l'intégration Home Assistant).
- Le ComIP ne sert qu'un client à la fois.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-texecom/issues).
