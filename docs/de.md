# Too Good To Go

Verfolgen Sie in Gladys die Überraschungstüten Ihrer **Too Good To Go**-Lieblingsgeschäfte: verfügbare Tüten, Preis, Abholzeit, und Szenen, die Sie benachrichtigen, sobald wieder eine Tüte da ist.

Die Integration nutzt den Online-Dienst von Too Good To Go (Internetverbindung erforderlich) mit Ihrem App-Konto. Too Good To Go veröffentlicht keine offizielle API: Die Integration spricht mit der API der mobilen App, wie die Home Assistant-Integration.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Too Good To Go** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container startet: Die Integration erscheint in der Liste.

## Anmeldung beim Konto

1. Öffnen Sie den Reiter **Konfiguration** der Integration, geben Sie die **E-Mail-Adresse** Ihres Too Good To Go-Kontos ein und **speichern** Sie.
2. Klicken Sie auf **Anmelde-E-Mail senden**. Too Good To Go schickt Ihnen eine E-Mail mit einem Link und einem PIN.
3. Entweder:
   - öffnen Sie die E-Mail **am Computer** (nicht auf dem Telefon mit der App, das die App öffnen würde) und klicken Sie auf den Link: Die Integration erkennt es innerhalb von zwei Minuten;
   - oder geben Sie den **PIN** der E-Mail unter **PIN bestätigen** ein.
4. Der Status der Integration wechselt auf „verbunden“. Die Sitzung bleibt erhalten: Nach einem Neustart ist keine neue Anmeldung nötig.

**Verbindung testen** liest Ihre Favoriten erneut und zeigt ihre Anzahl. **Abmelden** vergisst die Sitzung.

## Optionen

- **Weitere Tüten-IDs**: IDs von Tüten, die ohne Favorit verfolgt werden, durch Kommas getrennt. Die ID beendet den Teilen-Link einer Tüte (`share.toogoodtogo.com/item/<id>`).
- **Aktualisierungsintervall**: standardmäßig 300 Sekunden, mindestens 120. Too Good To Go sperrt zu häufige Anfragen: Zeigt der Status „Begrenzt“, erhöhen Sie das Intervall.
- **Zeitzone**: die der Abholzeiten (standardmäßig `Europe/Paris`).

## Geräte

Öffnen Sie den Bildschirm **Erkennung** der Integration: Jedes Lieblingsgeschäft (und jede verfolgte Tüte) erscheint als Gerät. Fügen Sie die gewünschten hinzu. Jedes Gerät hat (Funktionsnamen auf Englisch, in Gladys umbenennbar):

- **Verfügbare Tüten** (`Bags available`): die Anzahl der verbleibenden Tüten (0 = ausverkauft);
- **Preis** (`Price`) und **Originalwert** (`Original value`) der Tüte;
- **Abholzeit** (`Pickup window`): zum Beispiel `18:00–18:30` heute oder `2026-12-01 18:00–18:30` an einem anderen Tag.

Ein später in der App favorisiertes Geschäft erscheint bei der nächsten Aktualisierung in der Erkennung.

## Szenen und Dashboards

**Auslöser** (Karte „Too Good To Go“ im Szenen-Editor):

- **Überraschungstüten verfügbar**: Ein verfolgtes Geschäft ohne Tüten bietet wieder Tüten an. Filter: das Geschäft (optional). Variablen: Name des Geschäfts, Anzahl der Tüten, Preis, Währung, Abholzeit, Link zur Tüte — zum Beispiel, um „3 Tüten bei Bäckerei Müller, 18:00–18:30“ zu senden.
- **Überraschungstüten ausverkauft**: Ein verfolgtes Geschäft hat keine Tüten mehr. Variable: Name des Geschäfts.
- **Too Good To Go-Anmeldung erforderlich**: Too Good To Go hat die Sitzung abgelehnt, die Geschäfte werden nicht mehr aktualisiert. Variable: der Grund.

Die erste Abfrage nach einem Start löst nichts aus: Sie dient als Ausgangspunkt.

**Aktionen**:

- **Too Good To Go-Geschäfte aktualisieren**: liest die Favoriten sofort. Ergebnisse: Anzahl der verfolgten Geschäfte, der Geschäfte mit Tüten und der Tüten insgesamt.
- **Tüten eines Geschäfts lesen**: der zuletzt bekannte Zustand eines Geschäfts (Name, Tüten, Preis, Währung, Abholzeit, Link), zur Verwendung in einer Nachricht.

**Widget „Too Good To Go-Favoriten“**: die Anzahl der Geschäfte mit Tüten und der verfügbaren Tüten, die Liste der Geschäfte (die mit Tüten zuerst) mit Abholzeit, Preis und Link zur App, der Kontostatus, die Uhrzeit der letzten Abfrage und eine Schaltfläche **Aktualisieren**. Einstellung: nur Geschäfte mit Tüten anzeigen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-too-good-to-go/issues).
