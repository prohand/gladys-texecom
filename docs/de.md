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

## Szenen und Dashboards

### Szenenauslöser

Im Szeneneditor fügt die Integration fünf Auslöser hinzu. Jeder Filter ist optional: Leer gelassen, passt er auf alles.

- **Texecom-Bereichsstatus geändert**: Ein Bereich wird scharf- oder unscharfgeschaltet, startet eine Aus- oder Eingangsverzögerung oder löst Alarm aus. Filter: der Bereich, der neue Status (`disarmed`, `arming`, `armed`, `entry`, `alarm`). Variablen: Name und Nummer des Bereichs, neuer und vorheriger Status, Nummer des Benutzers, der scharf- oder unscharfgeschaltet hat.
- **Texecom-Alarm ausgelöst**: Ein Bereich löst Einbruchalarm aus. Filter: der Bereich. Variablen: Name und Nummer des Bereichs.
- **Texecom-Zone geändert**: Eine Zone wird aktiv, kehrt in Ruhe zurück oder meldet Sabotage. Filter: die Zone, der neue Zustand (`secure`, `active`, `tamper`). Variablen: Name, Nummer und Meldertyp der Zone, neuer und vorheriger Zustand.
- **Texecom-Code oder -Tag benutzt**: Ein Benutzer meldet sich an einem Bedienteil an. Filter: die Benutzernummer, die Methode (Code oder Tag). Variablen: Benutzernummer, Methode.
- **Verbindung zur Texecom-Zentrale geändert**: Die Verbindung zur Zentrale geht verloren oder wird wiederhergestellt. Filter: verloren oder wiederhergestellt. Variablen: Verbindungszustand, Adresse des Moduls.

Der Zustand, den die Zentrale direkt nach einer Verbindung meldet, löst nichts aus: Nur echte Änderungen tun das.

### Szenenaktion

**Texecom-Zentrale aktualisieren** fragt die Zentrale nach dem Zustand ihrer Bereiche und gibt ihn an die folgenden Aktionen weiter: _Zentrale hat geantwortet_, _Anzahl scharfer Bereiche_, _Scharfe Bereiche_, _Alarm aktiv_, _Bereiche im Alarm_ und, wenn Sie einen Bereich gewählt haben, _Bereichsstatus_. Eine Zentrale, die nicht antwortet, lässt die Szene nicht scheitern: Prüfen Sie _Zentrale hat geantwortet_.

### Dashboard-Widget

Das Widget **Texecom-Zentrale** zeigt die Verbindung, den Status jedes Bereichs, die Anzahl scharfer Bereiche, aktiver Zonen und Sabotagen, die Namen der aktiven Zonen und eine Schaltfläche **Aktualisieren**, die die Bereiche erneut bei der Zentrale abfragt.

## Grenzen

- Nur Überwachung: Scharf- und Unscharfschalten aus Gladys wird nicht unterstützt (wie bei der Home-Assistant-Integration).
- Das ComIP bedient jeweils nur einen Client.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-texecom/issues).
