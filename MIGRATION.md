# Einmalige Umstellung auf Webseite und Programmordner

Die neue Repository-Struktur enthält die Webseite als `index.html` und die Anwendung als `OpenSDR/index.html`. `.git` gehört ins gemeinsame Hauptverzeichnis. Künftig aktualisiert ein einziger `git pull --ff-only` beide Teile.

Ein unveränderter alter Checkout kann die Umstellung direkt per Pull übernehmen. Wurden die Programmdateien bereits von Hand in einen Unterordner verschoben oder wurde `index.html` durch die Webseite ersetzt, kann Git den Pull wegen lokaler Änderungen oder nicht erfasster Dateien ablehnen. In diesem Fall den alten Ordner vollständig behalten und den neuen Stand daneben klonen. **Keine Dateien löschen und kein `git reset --hard` verwenden.**

Vorher Empfang und lokalen Testserver beenden und in der Anwendung **Einstellungen → Sichern…** wählen. Die Sicherung enthält im aktuellen Programmstand auch `rdsHistory`. Ältere Programmdateien exportierten diese Verläufe noch nicht; deren vorhandener Browserspeicher wird durch das Umbenennen des Ordners nicht gelöscht. Beim bisherigen Browserprofil und derselben Anwendungsadresse bleiben die gespeicherten Daten nutzbar; bei einem Adresswechsel die Sicherung laden. Für `file://` hängt die Speicherung vom Browser ab.

## Mac: vorhandenes ~/OpenSDR

Im Terminal ausführen. Die Befehle behalten den bisherigen Ordner als Sicherung und klonen anschließend nach `~/OpenSDR`:

```sh
(
    set -e
    cd "$HOME"
    backup="OpenSDR-Sicherung-$(date +%Y%m%d-%H%M%S)"
    test ! -e "$backup"
    mv OpenSDR "$backup"
    git clone https://github.com/UlrichThiess/OpenSDR.git OpenSDR
)
```

Falls das Klonen scheitert, bleibt die Sicherung vollständig erhalten. Den Fehler beheben und den Clone-Befehl erneut ausführen, sofern das Zielverzeichnis noch nicht angelegt wurde. Keine alten Programmdateien über den neuen Checkout kopieren.

Starten wie bisher: `open -a "Google Chrome" "$HOME/OpenSDR/OpenSDR/index.html"`. Die Webseite liegt unter `~/OpenSDR/index.html`. Für den lokalen Webserver: `cd "$HOME/OpenSDR"` und `zsh Start.command`.

Danach genügt:

```sh
git -C "$HOME/OpenSDR" pull --ff-only
```

Der Pull aktualisiert Webseite, Anwendung und mitgelieferte Quellen. Den bisherigen Sicherungsordner erst entfernen, wenn die neue Installation und die gespeicherten Einstellungen geprüft sind.
