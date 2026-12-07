# OpenSDR veröffentlichen

## Freigabe und Nummerierung

**Versionsnummern ändern und Releases veröffentlichen ausschließlich auf ausdrückliche Anweisung von Ulrich.** Keine automatischen Releases bei Commits, Pull Requests, Builds oder Änderungen an Betriebsarten. Bestehende Release-Tags nicht auf andere Commits verschieben.

| Nummer | Bedeutung |
| --- | --- |
| 2.x.y | Generation mit DAB/DAB+ |
| 2.1.0 | Erstes nummeriertes Release mit DAB/DAB+ |
| 2.1.1 | Freigegebener Stand mit RT+, Senderverläufen und Anzeigeverbesserungen |
| 2.2.0 | Mögliche weitere Entwicklung innerhalb der DAB-Generation |
| 3.0.0 | Nächste zusätzlich implementierte Betriebsart, nur nach Freigabe |

Dies ist die Projektkonvention für Betriebsarten und Entwicklungsstände, keine Zusage über API-Kompatibilität. `main` kann unveröffentlichte Änderungen enthalten. Ein reproduzierbarer öffentlicher Stand wird durch den Release-Tag bezeichnet.

## Ablauf nach ausdrücklichem Auftrag

1. Versionsnummer in `package.json` sowie den beiden Projektversionen in `package-lock.json` setzen. `package.json` ist die Quelle für die Versionsanzeige; der Build übernimmt sie in HTML und JavaScript.
2. `CHANGELOG.md`, README und Installationshinweise für den konkreten Stand aktualisieren, einschließlich bekannter Grenzen.
3. Mit Node.js 22 oder neuer `npm ci`, `npm test` und `npm run build` ausführen; fertige Dateien, Lizenztexte und Änderungen prüfen.
4. Quellen und generierte Browserdateien committen, zu GitHub übertragen und den erfolgreichen CI-Lauf prüfen.
5. Tag `vX.Y.Z` am geprüften Commit anlegen und ein reguläres GitHub-Release mit passenden Hinweisen veröffentlichen. Das automatisch angebotene Quellcode-ZIP enthält auch `index.html`, `assets/` und `vendor/` und ist direkt benutzbar.
6. Release-Tag, Download und die Antwort unter `https://api.github.com/repos/UlrichThiess/OpenSDR/releases/latest` kontrollieren.

Die Anwendung fragt diesen Endpunkt beim Start und per Knopfdruck ab. Entwürfe und Vorab-Releases werden nicht als Updates angeboten. Ein numerischer Vergleich verhindert, dass beispielsweise 2.10.0 als älter als 2.9.0 gilt. Der Hinweis öffnet nur das Release; er installiert nichts. Die CI prüft Tests und Build, veröffentlicht aber keine Releases.
