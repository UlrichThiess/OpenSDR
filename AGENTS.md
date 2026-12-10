# Arbeitsablauf

Abgeschlossene Änderungen nach der Prüfung immer committen und auf den GitHub-Standardbranch `main` hochladen, sofern Ulrich für die jeweilige Aufgabe nichts anderes vorgibt.

# Versionsnummern

Jeder abgeschlossene Zwischenstand erhöht die vierte Stelle, zum Beispiel `2.2.6.1` → `2.2.6.2`. Nach einem dreistelligen Release beginnt die vierte Stelle wieder bei `1`. Versionsnummer in `OpenSDR/package.json` und beiden Projektversionen in `OpenSDR/package-lock.json` gemeinsam aktualisieren und die Browserdateien neu bauen.

Releases nur auf ausdrückliche Anweisung erstellen und ausschließlich dreistellig nummerieren (`X.Y.Z`). Bei einem neuen Release entfällt die vierte Stelle. Keine Release-Tags für Zwischenstände; die Projektwebseite zeigt weiterhin das veröffentlichte Release.
