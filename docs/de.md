# Texecom

Verfolgen Sie Ihre Texecom-Premier- / Premier-Elite-Alarmzentrale in Gladys, in Ihrem lokalen Netzwerk: die Zonen (Melder) und die Scharfschaltung der Bereiche, in Echtzeit. Keine Cloud, kein Konto.

## Voraussetzungen

- Eine Texecom-Premier- oder Premier-Elite-Zentrale mit einem **ComIP**- oder **SmartCom**-Modul im Netzwerk.
- Der Kommunikationsport des Moduls auf **Crestron System** eingestellt (Errichtermenü der Zentrale, meist durch Ihren Errichter). Ein SmartCom, das bereits von der Texecom-Connect-App genutzt wird, kann Gladys nicht gleichzeitig bedienen.
- Eine feste IP-Adresse für das Modul (DHCP-Reservierung im Router).

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Texecom** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **IP-Adresse des Moduls**: die Adresse des ComIP / SmartCom, z. B. `192.168.1.50`.
- **Port**: standardmäßig `10001` bei einem ComIP.
- **Bereiche**: die zu verfolgenden Bereiche, durch Kommas getrennt, als `Nummer:Name`, z. B. `1:Haus, 2:Garage`.
- **Zonen**: die zu verfolgenden Zonen, als `Nummer:Name:Typ`, z. B. `1:Haustür:opening, 2:Flur:motion, 3:Küche:smoke`. Der Typ ist `motion` (Bewegung), `opening` (Öffnung), `smoke` (Rauch), `leak` (Wasser) oder `vibration`; ohne Angabe `motion`.

Die Zentrale sendet nur Nummern: Gladys zeigt die hier eingetragenen Namen und Typen. Speichern Sie und klicken Sie auf **Verbindung testen**: Die Integration meldet, ob die Zentrale antwortet und welche Bereiche scharf sind.

## Geräte

Öffnen Sie den Reiter **Erkennung** und fügen Sie die Geräte hinzu:

- **Bereich**: _Armed_ (1 wenn scharf, auch während der Eingangsverzögerung und des Alarms), _Intruder alarm_ (1 während eines Alarms) und _Status_, ein Text aus `disarmed`, `arming`, `armed`, `entry` und `alarm`.
- **Zone**: die Erkennung (Bewegung, Rauch, Wasser, Vibration: 1 bei Erkennung; Öffnung: 1 geschlossen, 0 offen) und _Tamper_ (1 bei Sabotage).

Alle Werte sind schreibgeschützt und werden aktualisiert, sobald die Zentrale eine Änderung meldet: Nutzen Sie sie in Ihren Szenen. Eine Zone zeigt ihren ersten Wert bei ihrer ersten Änderung nach dem Verbindungsaufbau.

## Grenzen

- Nur Überwachung: Scharf- und Unscharfschalten aus Gladys wird nicht unterstützt (wie bei der Home-Assistant-Integration).
- Das ComIP bedient jeweils nur einen Client.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-texecom/issues).
