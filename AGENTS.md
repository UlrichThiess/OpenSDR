# Arbeitsablauf

Für neue Arbeiten den aktuellen Stand von `origin/develop` als Basis verwenden. Abgeschlossene Änderungen nach der Prüfung immer committen und auf `develop` hochladen. Bestehende lokale Änderungen erhalten.

`main` ist der öffentliche Standardbranch und enthält ausschließlich freigegebene Releases. Nur auf ausdrücklichen Release-Auftrag einen dreistelligen Stand auf `develop` vorbereiten, testen und nach erfolgreicher GitHub-CI denselben Commit per Fast-Forward auf `main` übernehmen. Den Release-Tag am geprüften Commit veröffentlichen. Keine Zwischenstände auf `main` hochladen. Siehe `OpenSDR/RELEASING.md`.

# Versionsnummern

Jeder abgeschlossene Zwischenstand erhöht die vierte Stelle, zum Beispiel `2.2.6.1` → `2.2.6.2`. Nach einem dreistelligen Release beginnt die vierte Stelle wieder bei `1`. Versionsnummer in `OpenSDR/package.json` und beiden Projektversionen in `OpenSDR/package-lock.json` gemeinsam aktualisieren und die Browserdateien neu bauen.

Releases nur auf ausdrückliche Anweisung erstellen und ausschließlich dreistellig nummerieren (`X.Y.Z`). Bei einem neuen Release entfällt die vierte Stelle. Keine Release-Tags für Zwischenstände; die Projektwebseite zeigt weiterhin das veröffentlichte Release.

# UI-Texte

Erklärungs- und Hinweistexte neutral und ohne direkte Anrede formulieren. Kein „du“, „dir“, „dein“ oder Wechsel zur Sie-Anrede. Beispiel: „In den Einstellungen kann das Laufband deaktiviert werden.“ Dies gilt sinngemäß auch für Übersetzungen.

# Fokusdarstellung

Keine grünen Fokusrahmen oder grünen Fokuslinien an Bedienelementen einführen.
