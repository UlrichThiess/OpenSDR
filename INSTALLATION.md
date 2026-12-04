# WebSDR installieren

## Auf dem Mac starten

```sh
git clone https://github.com/UlrichThiess/websdr.git
cd websdr
open -a "Google Chrome" index.html
```

Die startfertige `index.html` liegt direkt im Hauptverzeichnis. Die Ordner `assets/` und `vendor/` müssen daneben liegen. Für die Benutzung sind weder npm noch eine Internetverbindung erforderlich. Chrome oder Edge verwenden.

Zum Testen **Testsignal (ohne Stick)** und **Empfang starten** wählen. Nach wenigen Sekunden erscheint **TESTFM / PI 1234**. Für echten Empfang einen kompatiblen RTL2832U-Stick anschließen, **USB-Stick** wählen und den Stick im Browser freigeben. SDRplay RSPduo wird nicht unterstützt.

Falls der Browser USB bei `file://` blockiert, im Projektverzeichnis `zsh Start.command` starten (Python 3.9 oder neuer). Das öffnet dieselbe fertige Anwendung über `http://127.0.0.1:4173/`. Das Terminal offen lassen.

## Aktualisieren

Im geklonten Verzeichnis `git pull --ff-only` ausführen und die Seite neu laden.

## Auf einen Webserver kopieren

`index.html`, `assets/`, `vendor/`, `LICENSE`, `LICENSE-APACHE-2.0.txt`, `THIRD_PARTY_NOTICES.md` und diese Anleitung in ein Webverzeichnis kopieren. `index.html` über **HTTPS** aufrufen. Unterverzeichnisse funktionieren ebenfalls. Es gibt keine Serverkomponente und keine Datenbank. Der SDR-Stick steckt am Rechner des Browser-Benutzers.

## Bedienung

- Den Griff **⠿** oben an einem Bereich ziehen, um ihn umzuordnen oder rechts anzudocken. Alternativ die Bereichsauswahl und die Pfeile **↑ / ↓** verwenden.
- Die Senderliste belegt rechts die gesamte Arbeitshöhe. Die Trennlinie ziehen, um die Breite zu ändern; mit fokussierter Trennlinie funktionieren auch **← / →**.
- Bei schmalen Fenstern werden die Bereiche untereinander angeordnet. Das Desktop-Layout bleibt gespeichert.
- **Layout zurücksetzen** stellt die ursprüngliche Anordnung wieder her.
- **Glättung** steuert die Spektrumkurve. Standard ist **Langsam**; die Pegelskala folgt Änderungen mit fünf Sekunden Zeitkonstante. Der Wasserfall zeigt aktuelle Werte in einer eigenen Farbskala im ICOM-Stil.

## Für Entwickler

Node.js 18 oder neuer: `npm ci`, `npm test`, `npm run build`. Der Build aktualisiert `index.html`, `assets/` und `vendor/` direkt im Hauptverzeichnis und erzeugt zusätzlich das vollständige Webpaket in `dist/`. Die HTML-Vorlage liegt in `src/index.html`. Änderungen an den generierten Dateien beim nächsten Build werden überschrieben.
