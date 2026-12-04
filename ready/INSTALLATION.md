# WebSDR installieren

## Ohne Installation testen

1. Das Verzeichnis `ready` vollständig auf den eigenen Rechner kopieren.
2. `ready/index.html` mit **Google Chrome** oder **Microsoft Edge** öffnen.
3. Oben **Testsignal (ohne Stick)** wählen und **Empfang starten** drücken. Nach einigen Sekunden sollte **TESTFM / PI 1234** erscheinen.

Für echten Empfang einen kompatiblen RTL2832U-USB-Stick anschließen, **USB-Stick** auswählen, **Empfang starten** drücken und den Stick im Browser freigeben. Ein SDRplay RSPduo wird nicht unterstützt. Sollte WebUSB beim direkten Öffnen der Datei vom Browser blockiert werden, das Projekt mit `Start.command` auf dem Mac starten und die angezeigte lokale Adresse in Chrome öffnen.

## Auf dem eigenen Webserver

Das komplette Verzeichnis `ready` in ein Webverzeichnis kopieren und `index.html` über **HTTPS** aufrufen. Es gibt keine Serverkomponente, keine Datenbank und keine externe CDN-Abhängigkeit. Der USB-Stick ist an dem Rechner angeschlossen, auf dem der Browser läuft.

## Version aus dem Quellcode erzeugen

Node.js 18 oder neuer: `npm ci`, danach `npm run build`. Das Ergebnis liegt wieder in `ready/` und enthält alle benötigten Dateien. Die Quellen und Hinweise stehen in `THIRD_PARTY_NOTICES.md`.
