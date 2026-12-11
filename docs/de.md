# GL.iNet

GL.iNet-Reiserouter über Ihr lokales Netzwerk in Gladys überwachen und steuern.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **GL.iNet** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- **Router-Adresse**: IP-Adresse oder Name des Routers in Ihrem Netzwerk (GL.iNet-Standard: `192.168.8.1`).
- **Benutzername**: `root` bei der GL.iNet-Firmware.
- **Admin-Passwort**: das Passwort der Weboberfläche des Routers.
- **Aktualisierungsintervall**: wie oft der Router ausgelesen wird (mindestens eine Minute).

Mit **Verbindung testen** prüfen Sie Adresse und Passwort. Alles bleibt in Ihrem lokalen Netzwerk: Es ist kein Cloud-Konto nötig.

## Verwendung

Öffnen Sie den Tab **Erkennung** und fügen Sie den Router hinzu. Er liefert die Anzahl der verbundenen Clients, die CPU-Temperatur, die Speicherauslastung, die Laufzeit und zwei Schalter, um das 2,4-GHz- und das 5-GHz-WLAN ein- oder auszuschalten. Ist der Router nicht erreichbar, zeigt die Integration das in ihrem Status an.

Die Werte stützen sich auf die API der GL.iNet-Firmware 4.x; ein Wert, den Ihr Modell nicht liefert, wird einfach nicht angezeigt.

## Szenen und Dashboards

- **Auslöser**: _Client verbunden_ und _Client getrennt_ werden ausgelöst, wenn ein Gerät dem Netzwerk des Routers beitritt oder es verlässt. Sie können nach Router und MAC-Adresse des Clients (Kleinbuchstaben) filtern und Name, MAC und IP-Adresse des Clients in der Szene verwenden.
- **Aktionen**: _Router aktualisieren_, _WLAN-Band ein- oder ausschalten_ und _Router neu starten_.
- **Widget**: _Router-Status_ zeigt Clients, Speicher, Temperatur, Verbindung, Modell, Firmware und WLAN-Status mit einer Schaltfläche zum Aktualisieren.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-gl-inet/issues).
