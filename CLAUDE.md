# MeasureMap — Hinweise für Claude

React/TypeScript-SPA (Vite), Netlify-Projekt `measuremap-viewer-editor` (Git-verknüpft, `main`). README: `README.md` (EN), `README.de.md` (DE); dort steht auch die Versionshistorie.

## Gemeinsame Regeln der Vermessertools

Die Version folgt dem Schema `JJ.MM.Hauptversion.Subversion` (aktuell `26.12.2.2`). Kleine Funktionen und Fehlerkorrekturen erhöhen die Subversion. Große Funktionen oder eine ausdrückliche Anweisung erhöhen die Hauptversion und setzen die Subversion auf 0. Ein Push allein ändert die Version nicht.

Für diese App gelten die gemeinsamen Regeln aller öffentlichen Vermessertools von Michael Radeck (Version `JJ.MM.Hauptversion.Subversion`, Look wie Geodata Inspector & Cleaner, Kopf- und Fußleisten, Sprache/Interface, Schrift Inter, Favicon, Prüfung). Sie stehen an einer Stelle: `CLAUDE-APPS.md` im privaten Repo [mradeck/vermessertools-notizen](https://github.com/mradeck/vermessertools-notizen/blob/main/CLAUDE-APPS.md). Bei Arbeit an dieser App das Repo in die Sitzung holen und die Datei lesen. Diese CLAUDE.md enthält nur app-eigene Regeln.

**Notizen nachziehen:** Nach jedem Push dieser App auf `main` in derselben Sitzung im Repo `mradeck/vermessertools-notizen` die Projektseite der App und die Zeile in `Übersicht Vermessertools Code Entwicklung.md` (samt Änderungsprotokoll) aktualisieren.
