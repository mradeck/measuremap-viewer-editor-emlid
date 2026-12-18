# MeasureMap · v26.12.2.2

[English](README.md) | **Deutsch**

Eigenständige React/TypeScript-SPA zur lokalen Georeferenzierung von Emlid-Fotos. Repository und Netlify-Projekt: `measuremap-viewer-editor-emlid`. Die vorhandene MetaLens-Metadatenansicht bleibt unter „Metadaten-Inspektor“ erreichbar. Beim Wechsel bleibt das geladene Vermessungsprojekt erhalten.

[MeasureMap öffnen](https://measuremap-viewer-editor.netlify.app/)

## Dach-/Motivebene und GSD · v2026.10.1.24

Unter **DJI → Route neu berechnen → Dach / Motivebene und GSD** die Dach-/Motivhöhe über dem Startboden und den Startversatz über demselben Boden eingeben. Die Vorschau zeigt den tatsächlichen vertikalen Aufnahmeabstand, **GSD auf Dach / Motiv** und als Vergleich die **GSD auf Startbodenniveau**, jeweils mit der eingestellten Fotoauflösung.

Aufnahmeabstand = relative Flughöhe + Startversatz − Dach-/Motivhöhe. Bei 40 m relativer Flughöhe, Start am Boden und einem 15 m hohen Dach beträgt der Aufnahmeabstand 25 m. Bei gleicher Flughöhe erzeugen höhere Dächer eine feinere geschätzte GSD und benötigen kleinere Bahn-/Fotoabstände für dieselben Überlappungsprozente. Die Schätzung nutzt Originalraster-/Fotoauslöser-Kalibrierung oder unterstützte Kameraoptik und eine horizontale Motivebene. Geneigte Kameras und Dächer haben unterschiedliche GSD innerhalb des Bildes.

**Motivebene übernehmen** erhält die Flughöhe, schreibt den Aufnahmeabstand in DJI `globalShootHeight`, aktiviert automatische Abstände und verwirft die bisherige ausführbare Route. Danach **Route neu berechnen** für die neuen Abstände. Export und Rückimport erhalten Flug- und Aufnahmehöhe. Beim Import wird die relative Motivebene daraus mit zunächst 0 m Startversatz abgeleitet; tatsächliche Dachhöhe und Startversatz prüfen. Ohne Kamerakalibrierung / Fotoauflösung wird keine GSD geraten. Motivebenen auf oder oberhalb der Flughöhe werden abgelehnt.

Die feste Dachkorrektur gilt für konstante Flughöhen relativ zum Start. Bei variablen Höhenfolgen und aktiver DEM-/DSM-Geländefolge ist sie deaktiviert: DSM-Dächer sind bereits Teil des Höhenmodells; dort steuert der Modellabstand die Abstände und GSD. Die Dachhöhe darf nicht doppelt abgezogen werden. Quelle: [DJI-Dachinspektionsworkflow](https://enterprise-insights.dji.com/de/blog/roof-inspection-workflow).

## Lokale Geländefolge und Start-Höhenrechenhilfe · v2026.10.1.23

Unter **DJI → Route neu berechnen → Geländefolge · lokales DEM / DSM** das Modell aktivieren und ein georeferenziertes, einbandiges Höhen-GeoTIFF laden. RGB-Orthofotos werden abgelehnt. Bestätigen, dass die Rasterwerte Höhen in Metern sind. Unterstützte horizontale CRS: ETRS89/WGS84 UTM, EPSG:4326 und EPSG:3857; auch gedrehte Raster und PixelIsPoint. Kleine zwischengespeicherte Rasterfenster erhalten die numerischen Höhen samt Nachkommastellen, ohne das gesamte Modell in den Speicher zu laden.

Tatsächliche Startkoordinaten eingeben (`startPositionRef` wird, soweit vorhanden, vorgefüllt), Abstand über dem Modell und Startversatz über der Modelloberfläche setzen; z. B. 2 m bei Handstart vom Boden. DEM/DTM bildet den Boden ab, DSM auch Dächer und Vegetation: die Modelloberfläche am Start berücksichtigen. Abtastabstand (1–50 m, Vorgabe 5 m) und zulässiges Steigen/Sinken (Vorgabe 2 m/s) wählen. **Route neu berechnen** klicken. Der Modellabstand fließt auch in automatische Bahn-/Fotoabstände und die GSD-Schätzung ein.

Die Route verwendet `relativeToStartPoint` und explizite Wegpunkthöhen `executeHeight`: **Modellhöhe an der Route − Modellhöhe am Start + gewünschter Abstand − Startversatz**. Beide Modellhöhen stammen aus derselben Datei; es wird keine unbekannte EGM96-/DHHN-/WGS84-Höhenumrechnung geraten. Absolute Höhenmodi und Echtzeit-Sensormodi werden hier nicht berechnet. Bahnen und Verbindungen werden mit Höhenstützpunkten verdichtet, Fotoaktionsgrenzen passend neu indiziert; zusätzliche Stützpunkte auf Geraden verwenden Durchflug. Anzeige mit Höhenprofil und Höhenbereich, Export mit numerischer Höhenfolge. NoData, fehlende Abdeckung, übermäßige Steig-/Sinkraten und mehr als 2.000 Punkte stoppen die Berechnung; der bisherige Flugplan bleibt bestehen. Gelände-/Schrägflug- und proprietäre Optimierungen werden nicht stillschweigend aktiviert.

Dies ist vorab berechnete Modellfolge, keine Echtzeit-Sensorregelung. Nach Umrissänderungen mit geladenem Modell neu berechnen. Eine Rasterneuberechnung in Pilot 2 kann die exportierte Höhenfolge ersetzen: importierte Wegpunkthöhen und tatsächliche Startreferenz vor der Ausführung prüfen. Modellgenauigkeit, Auflösung und Abtastung begrenzen die Abstandstreue; keine Hindernisgarantie zwischen Stützpunkten oder bei Start, Anflug, Rückkehr und Landung. Sicherheitsstart-/RTH-Einstellungen bleiben unabhängig. Die tatsächliche Controller-Ausführung ist noch nicht validiert. Siehe [DJI-Geländefolge](https://enterprise-insights.dji.com/blog/geospatial-solutions-faq) und [DJI-WPML-Höhenbezüge](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/waylines-wpml.html).

**Rechenhilfe · Handstart / erhöhter Start** für eine feste Boden-/Motivebene: **relative Flughöhe = gewünschter Abstand + Motivniveau gegenüber Startboden − Startversatz über Startboden**. Bei gleich hohem Boden, 30 m gewünschtem Abstand und 2 m erhöhtem Start sind 28 m relativ einzustellen. Unverändert 30 m relativ ergeben etwa 32 m über Boden. Ein 10 m höheres Motivniveau benötigt 38 m relativ. Voraussetzung: die tatsächliche erhöhte Startposition ist die Höhenreferenz des Controllers; den Bezug im jeweiligen Arbeitsablauf prüfen. Übernehmen passt Routen- und separate Aufnahmehöhe gemeinsam an. Für wechselndes Gelände die Modelleinstellungen verwenden.

## Überlappung, Fotodichte, GSD und erhaltene Flughöhe · v2026.10.1.22

Im DJI-Bereich sind Querüberlappung und **Fotodichte / Längsüberlappung** direkt in Prozent (0–95 %) einstellbar. Mehr Längsüberlappung bedeutet kürzere Fotoabstände und mehr Fotos. **Überlappung übernehmen**, anschließend **Route neu berechnen**. Automatische Abstände verwenden das importierte Originalraster mit Fotoauslösern oder bei fehlender Kalibrierung die Geometrie der Mavic 3 Enterprise Weitwinkelkamera. Manuelle Meterabstände bleiben verfügbar und aktualisieren die Überlappungswerte im Export.

**Flughöhe** zeigt die tatsächliche importierte Routenflughöhe, auch bei einem 0-Platzhalter in der Vorlage. Das Verschieben, Einfügen und Löschen von Eckpunkten sowie Rasteränderungen erhalten diese Höhe. **Flughöhe übernehmen** versetzt Routen- und Aufnahmehöhe gemeinsam; Höhenbezug und Differenz zwischen Start- und Motivebene bleiben erhalten. Die Aufnahmehöhe über dem Motiv wird separat angezeigt. Die Sicherheits-/Startflughöhe bleibt unabhängig.

Die GSD wird in cm/Pixel aus dem effektiven Bildfußabdruck geteilt durch die Fotoauflösung geschätzt. Tatsächliche Fotobreite und -höhe angeben; M3E-Vorgabe: 5280 × 3956 Pixel. Ohne Rasterkalibrierung verwendet die M3E-Berechnung 84° diagonalen Bildwinkel und Aufnahmehöhe; siehe [DJI-Kameraspezifikationen](https://enterprise.dji.com/mavic-3-enterprise/specs). Unbekannte Kameras benötigen ein kalibriertes Originalraster und explizite Fotoauflösung; es wird keine Auflösung geraten. Die Schätzung setzt eine ebene Motivfläche voraus; geneigte Kameras und Gelände verursachen unterschiedliche GSD innerhalb des Bildes. Überlappung verändert die Fotodichte, nicht die GSD. Die Aufnahmehöhe beeinflusst Bildfußabdruck und GSD.

## Lokale Routenneuberechnung · v2026.10.1.21

Nach einer Umrissänderung **DJI · Pilot 2 → Route neu berechnen** öffnen. Bahn- und Fotoabstand prüfen, dann **Route neu berechnen** klicken. Die neue Route erscheint direkt auf der Karte. **DJI-KMZ exportieren** enthält anschließend die geänderte Vorlage und eine neu erzeugte ausführbare `waylines.wpml`.

Bei importierten Missionen mit erkennbaren Flugbahnen und Fotointervallen werden die Abstände aus dem Original abgeleitet. Geänderte Quer-/Längsüberlappung und Aufnahmehöhe skalieren diese Kalibrierung. Die Ableitung ist eine Schätzung aus dem Original, keine Hersteller-Kameraspezifikation; Checkbox und Zahlenfelder ermöglichen manuelle Vorgaben. Bei Vorlagen nicht unterstützter Kameras ohne Kalibrierung geeignete Abstände selbst vorgeben. Rückgängig stellt die vorherige Route wieder her.

Unterstützt werden ein `mapping2d`-Polygon mit optionalen Innenaussparungen, konkave Umrisse, Flugrichtung, positiver Rand, konstante relative oder WGS84-Flughöhe sowie zeit-/distanzbasierte Fotoauslösung. Verbindungen zwischen Bahnen bleiben innerhalb der erweiterten Planungsfläche und außerhalb ihrer Aussparungen. Start-Kamera-/Fokusaktionen und Geräteparameter bleiben erhalten; Wegpunktaktionen und Indizes werden für die neuen Bahnen erzeugt. Manuell geänderte Wegpunkte werden bei der Neuberechnung ersetzt. Geländeprofile, variable Höhen, Schrägflug/Quick-Ortho, 3D-Missionen und eigene Wegpunktaktionen benötigen Pilot 2 und werden ausdrücklich zurückgewiesen.

Grenzen: 150 Eingabeeckpunkte, 300 gepufferte Punkte, 600 Bahnen, 2.000 erzeugte Wegpunkte und 10 km Eingabeausdehnung; Bahnabstand 0,25–500 m. Dauer ist eine reine Streckenschätzung ohne Aktionswartezeiten, Start/Rückkehr und Kurvendynamik. Es gibt keine Gelände-, Hindernis- oder Luftraumprüfung; DJI-eigene Optimierung wird nicht identisch nachgebildet. Vor dem Flug das Ergebnis in Pilot 2 importieren und prüfen. Der tatsächliche Controller-Test steht weiterhin aus.

Geometrie und Randberechnung nutzen [clipper-lib](https://github.com/junmer/clipper-lib), Boost Software License 1.0 mit JSBN (freizügige Tom-Wu-Lizenz). [Mitgelieferte Lizenzhinweise](public/third-party/clipper-notices.txt). Die Schrift Inter (SIL OFL 1.1, © The Inter Project Authors) wird über `@fontsource-variable/inter` selbst gehostet; Tailwind CSS (MIT) wird lokal gebündelt.

## DJI-Pilot-2-Flugpläne

**v2026.10.1.19** ergänzt die Gruppe **DJI · Pilot 2**. KML/KMZ über diese Gruppe, die Projektdateiauswahl oder Drag-and-drop laden. Flächenumriss und ausführbare Routen erscheinen violett auf der vorhandenen Foto-/CAD-/Orthofotokarte.

- Gesamte Mission in Metern verschieben oder im Uhrzeigersinn drehen. Fläche, Route, Startreferenz und gesetzte POI werden gemeinsam geändert. Drehpunkt ist das Mittel der Flächeneckpunkte; die Transformation nutzt einen lokalen metrischen Rahmen.
- Flughöhen um einen Betrag versetzen; Höhenbezug und Geländeprofil bleiben erhalten. Die separate Sicherheits-/Startflughöhe wird nicht geändert.
- Fluggeschwindigkeit setzen. Zeitbasierte Fotoauslöser bleiben unverändert; dadurch verändert eine andere Geschwindigkeit die Überlappung.
- Wegpunkte auswählen und Koordinaten, Höhe oder Geschwindigkeit ändern. Mit **Auf Karte ziehen** direkt verschieben. Indizes, Kameraaktionen, Aktionsgruppen, Kurveneinstellungen und unbekannte DJI-Felder bleiben erhalten.
- **v2026.10.1.20:** **Umriss bearbeiten** in der Kartenleiste oder DJI-Gruppe aktivieren. Nummerierte Eckpunkte ziehen; der Umriss folgt live. **+** auf einer Kante anklicken oder an die neue Position ziehen, um einen Punkt einzufügen. Eckpunkt anklicken und **Eckpunkt löschen** wählen. Mindestens drei Punkte bleiben erhalten; ein doppelter Abschlusskoordinatenpunkt wird nicht separat angezeigt. Auch die numerische Eckpunktansicht bietet Einfügen und Löschen.
- Flächeneckpunkte, Flugrichtung, Kameraüberlappung und Rand ändern. Dafür wird die bisherige ausführbare Route entfernt: Für unterstützte 2D-Missionen **Route neu berechnen** nutzen; alternativ die **Planungsvorlage** in Pilot 2 berechnen. Rückgängig stellt die vorherige Route wieder her.
- Bis zu 29 Änderungen zurücknehmen oder den Importstand wiederherstellen. Ein weiterer Flugplan ersetzt die aktive DJI-Mission; Fotos und Kartenebenen bleiben geladen.
- Als neue KMZ exportieren. WPML-Version, Geräteparameter und Zusatzressourcen bleiben erhalten. Ohne Bearbeitung bleiben beide XML-Dateien exakt erhalten; vor dem Download wird der Export erneut eingelesen. Aktualisierte Distanz-/Dauerfelder sind geometrische Schätzungen ohne Aktionswartezeiten und Kurvendynamik.

Die [DJI-WPML-Dokumentation](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html) unterscheidet Planungsvorlage (`wpmz/template.kml`) und ausführbare Route (`wpmz/waylines.wpml`). Eine einzelne DJI-Vorlagen-KML wird als Planungsvorlage verpackt. Allgemeine Geometrie-KML ohne DJI-Geräte-/Missionsparameter ist darstellbar und bearbeitbar, aber nicht als ausführbare DJI-Mission exportierbar. Die lokale 2D-Rasterberechnung ist oben beschrieben; Drohnen-/Kameramodelle werden nicht stillschweigend angenommen.

Vor dem Flug in Pilot 2 importieren und Route, Höhenbezug, Startpunkt und Aktionen prüfen. Originaldateien bleiben unverändert. Struktur- und Exporttests einschließlich eines ausschließlich lokal geprüften Pilot-2-Beispiels mit 51 Wegpunkten bestanden; **der Importtest auf einem echten DJI-Controller steht noch aus**. Private Flugpläne werden nicht in GitHub oder die Website aufgenommen.

## Start und Bereitstellung

Node.js ab 20.19 (oder ab 22.12) verwenden.

```sh
npm ci
npm run dev
```

Für den eigenen Webserver:

```sh
npm run typecheck
npm test
npm run build
```

Den gesamten Inhalt von `dist/` auf einen statischen Webserver kopieren. Unterverzeichnisse sind unterstützt (`base: './'`). Kein Backend und keine Foto-Uploads nötig. Nicht direkt über `file://` öffnen; zum lokalen Prüfen `npm run preview` verwenden.

Die Version folgt dem Schema `JJ.MM.Hauptversion.Subversion` (aktuell `26.12.2.2`). Kleine Funktionen und Fehlerkorrekturen erhöhen die Subversion. Große Funktionen oder eine ausdrückliche Anweisung erhöhen die Hauptversion und setzen die Subversion auf 0. Ein Push allein ändert die Version nicht.

## Arbeitsablauf

1. Emlid-Fotoordner, einzelne Dateien oder ZIP laden. CSV und Fotos dürfen gemeinsam oder nacheinander geladen werden.
2. CSV benötigt `Latitude` und `Longitude`; der Emlid-Export wird anhand seiner englischen Spaltenüberschriften eingelesen. Komma, Semikolon, Tab und zitierte Felder werden unterstützt.
3. Zuordnung erfolgt zuerst exakt über `Point photos`, dann über einen eindeutigen Emlid-Punktnamen im Dateinamen. Mehrdeutige Treffer werden nicht automatisch zugeordnet. Alternativ im Fotodetail einen Vermessungspunkt wählen. Die Emlid-Versatzkorrektur ist **standardmäßig aktiv**; ihre Wirkung auf automatische Zuordnungen ist unten beschrieben.
4. DXF importieren und den Vorschlag für die Quelle je Datei prüfen. Die Karte rechnet automatisch in geografische Koordinaten um. „Clean · DXF-Export“ öffnet die Bereinigung mit eigener Zielauswahl.
5. OSM und optional ALKIS Bayern einblenden. Fotos, Messpunkte und DXF kontrollieren; einzelne DXF-Layer und Beschriftungen ein-/ausblenden.
6. Fotos einzeln oder gemeinsam als ZIP exportieren. Fotos ohne Position, ausgeschlossene Fotos und Nicht-JPEGs werden ausgelassen; Fehler werden angezeigt und im Protokoll dokumentiert.

Dateien bleiben im Arbeitsspeicher des Browsers. Ein Neuladen verwirft das Projekt; vor dem Schließen exportieren. Die Karte lädt externe OSM- und optionale ALKIS-Kacheln für den sichtbaren Ausschnitt.

## Metadaten und Höhen

Die JPEG-Bilddaten werden **nicht neu komprimiert**. EXIF wird über piexifjs aktualisiert; ICC- und andere JPEG-Segmente bleiben erhalten. Standard-XMP wird zusammengeführt, vorhandene Panorama-, Copyright- und Drohneninformationen bleiben erhalten. Unlesbares EXIF/XMP führt zu einem Exportfehler für die betreffende Datei, nicht zu einem Ersatz durch leere Metadaten. Herstellerspezifische MakerNote-Strukturen können absolute Offsets verwenden; deren interne Gültigkeit ist mit piexifjs nicht für jedes Kameramodell garantiert.

| Bereich | Inhalt |
| --- | --- |
| EXIF GPSLatitude / GPSLongitude | CSV Latitude / Longitude, DMS-Rationale mit 1e-6 Bogensekundenauflösung |
| EXIF GPSAltitude | CSV `Elevation`, bei Neufahrn DHHN2016 / NHN; keine Mischung mit Ellipsoidhöhe |
| EXIF GPSHPositioningError | `Lateral RMS`, sofern vorhanden |
| EXIF GPSProcessingMethod | Herkunft „Emlid RTK FIX; surveyed point“, abhängig vom tatsächlichen CSV-Status |
| MetaLens Survey XMP | UTM Easting/Northing, CRS, Ellipsoid- und orthometrische Höhe, RTK-Status, Messzeit, vollständiger Original-CSV-Datensatz |
| ZIP positions.csv / positions.json | Zuordnung, Position, Datenherkunft, ursprüngliche GPS-Position, Fehlerprotokoll |

XMP-Namensraum: `https://michael-radeck.de/ns/metalens/survey/1.0/`, Präfix `mls`. ExifTool zeigt die Felder unter `XMP-mls` an. Der CSV-Originaldatensatz bewahrt unter anderem RMS-Werte, Antennenhöhe, Empfänger, Korrekturquelle, Datum und Höhenbezug.

**Die Emlid-Position ist der vermessene Punkt, nicht automatisch die Kameraposition.** Kameraversatz, Orientierung und relative Flughöhe werden nicht erfunden. DJI-RTK-Tags werden nicht für Emlid-Aufnahmen erzeugt. Manuell gesetzte Positionen erhalten keine RTK-Qualität und entfernen vorherige MetaLens-UTM-/RTK-Daten. Vorhandene Hersteller-XMP bleibt als Originalinformation erhalten.

Der Pointcloudmanager liest Handyfoto-Positionen über Standard-EXIF (`src/io/phonePhotoImport.ts`). Seine Drohnenposen stammen aus Photogrammetrie-Kameradaten (`src/io/droneCameraImport.ts`), nicht aus einem universellen UTM-EXIF-Tag. Exportierte JPEGs können dort über den Handyfoto-/GPS-Import verwendet werden. Der zusätzliche MetaLens-XMP-Bereich ist gespeichert, wird vom derzeitigen Pointcloudmanager aber nicht automatisch als Kamerapose ausgewertet.

## Formate

- JPEG: Import, Vorschau, GPS lesen und schreiben.
- PNG, WebP, HEIC/HEIF: Import und gegebenenfalls GPS lesen; Vorschau abhängig von Browser/Codec. Metadatenexport unterstützt JPEG-Originale. Es findet keine stillschweigende Konvertierung statt.
- DXF: POINT, LINE, LWPOLYLINE, POLYLINE einschließlich Bulge-Bögen, CIRCLE, ARC, TEXT und MTEXT als Kartenoverlay. Weitere Elementtypen, z. B. INSERT und SPLINE, werden gemeldet und nicht dargestellt. Keine vollständige CAD-Engine.
- Fotos mit vorhandenem GPS und ohne neue Zuordnung werden im ZIP unverändert übernommen.

## ALKIS Bayern

Dienst: <https://geoservices.bayern.de/od/wms/alkis/v1/parzellarkarte>

WMS 1.1.1 im Karten-CRS EPSG:3857, das laut GetCapabilities unterstützt wird. Vier Darstellungen: Farbe, Grau, Umriss gelb, Umriss schwarz. Deckkraft einstellbar. Daten nur in Bayern. Quellenhinweis direkt in der Karte: Bayerische Vermessungsverwaltung / LDBV, Datenlizenz Deutschland – Namensnennung 2.0. OSM-Quellenhinweis ebenfalls direkt in der Karte.

## Google Fotos

Eine Verbindung ist grundsätzlich über die [Google Photos Picker API](https://developers.google.com/photos/picker/guides/get-started-picker) möglich: Nutzer meldet sich an, wählt Fotos aus, die App liest diese Auswahl. Dafür müssen Google-Cloud-Projekt, aktivierte API, OAuth-Client-ID und freigegebene Webadresse eingerichtet werden. Diese Version enthält **keine aktive Google-Verknüpfung**.

Ein beliebiges vorhandenes Album lässt sich nicht über die Library API dauerhaft auslesen; ihr Lesezugriff beschränkt sich auf app-erstellte Inhalte. [Google API-Änderungen](https://developers.googleblog.com/en/google-photos-picker-api-launch-and-library-api-updates/).

Google entfernt beim API-Download mit `=d` die Standortmetadaten. Die Picker-Verknüpfung würde daher nicht zuverlässig die vorhandenen Handy-GPS-Daten liefern. [Offizielle Download-Dokumentation](https://developers.google.com/photos/picker/guides/media-items). Lokale Originaldateien sind für diesen Anwendungsfall die erste Wahl; alternativ ist eine gesonderte Takeout-JSON-Auswertung denkbar.

## Prüfung

`npm test` prüft CSV-Parsing, eindeutige/mehrdeutige Zuordnung, Positionspriorität, EXIF-Präzision, JPEG-Bilddaten-Erhaltung, bestehende EXIF-Felder und XMP-Merging. Zusätzliche Tests prüfen chronologische Sortierung, Foto-Zoom und Verschieben, Emlid-Versatzkorrektur und die Proportionen der Karten-Thumbnails. Der mitgelieferte JPEG-Test ist ein synthetisches 2×2-Bild ohne private Informationen.

Integrationstest mit lokal vorhandenem Neufahrn-Datensatz:

```sh
EMLID_TEST_SOURCE='/Pfad/zum/emlid-app/neufahrn' npm test
```

Die Vermessungsdaten und Fotos werden nicht ins Repository aufgenommen. Geprüft: 107 Punkte, 11 eindeutige Fotozuordnungen und 441 unterstützte DXF-Elemente; Bytegleichheit der JPEG-Bilddaten und ICC-Profile, GPS-/Höhenwerte, manuelle Position ohne alte RTK-Angaben. Browserprüfung: ZIP-/DXF-Import, ALKIS, Export, schmale Ansicht und Erhalt des Projekts beim Wechsel zum Inspektor.

## Bestehender Inspektor

Die bisherigen Funktionen für Panorama-, HDR- und Copyright-Metadaten bleiben erhalten. Für den optionalen JXL-Decoder können `jxl.min.js` und `jxl.wasm` in `public/` abgelegt werden. Tailwind CSS wird lokal über npm/Vite gebündelt (kein CDN); die Vermessungsansicht hat eigene lokale CSS-Dateien. Die Seite stellt keine Anfragen an Schrift- oder CSS-CDNs.

## Erscheinungsbild, Sprache und Footer

Über die Kopfzeile lässt sich das Interface der Reihe nach auf **automatisch** (folgt der Systemeinstellung `prefers-color-scheme`, Halbkreis-Symbol), **hell** (Sonne) und **dunkel** (Mond) schalten; der Sprachknopf zeigt eine Vektorfahne mit dem Kürzel **DE** bzw. **EN**. Ohne gespeicherte Wahl gelten „automatisch“ und die Browsersprache. Interface und Sprache werden bereits vor dem ersten Zeichnen gesetzt, damit nichts aufblitzt. Das gilt auch für den Metadaten-Inspektor, Hilfe, Fotozuordnung, Zahlenformate und Statusmeldungen. Nur Sprache und Darstellungspräferenz werden in `localStorage` gespeichert; Fotos und Vermessungsdaten bleiben temporär im Arbeitsspeicher. Technische CSV-Spalten, EXIF-/XMP-Schlüssel und exportierte Zahlen werden nicht übersetzt.

Das Farbschema ist neutral Grau/Blau wie in den übrigen öffentlichen Apps von Michael Radeck; Statusfarben (OK grün, Warnung bernstein, Fehler rot) bleiben semantisch. Zwei Fußleisten: oben **Weitere Apps** (Geodata Inspector & Cleaner, GeoTIFF Inspector, Geoid-TIFF 2 PGM Converter, DXF Coordinate Forge, PointCloud Manager, GPS / UTM Converter, SkyCheck, michael-radeck.de), darunter „Ein Werkzeug von Michael Radeck · © Jahr · Version“ sowie OpenStreetMap, ALKIS/LDBV, Datenlizenz, Formate/Datenschutz, Quellcode, **Hilfe / Bugreport / Kontakt** (Dialog mit E-Mail-Links, Version im Betreff), **Lizenzen / Copyright** (Dialog), Impressum und Ko-fi.

**Fotoordner öffnen** verwendet in unterstützten Browsern (Chrome/Edge) `showDirectoryPicker` mit reinem Lesezugriff. Unterstützte Projektdateien werden einschließlich Unterordnern lokal eingelesen, versteckte Einträge und macOS-Metadaten ausgelassen. Kein Server-Upload, keine gespeicherten Ordnerhandles. Abbrechen verändert das Projekt nicht. Zugriffsbestätigungen bleiben unter Kontrolle des Browsers. Ohne diese API bleibt die bisherige Ordnerauswahl: „Upload files to this site?“ meint die Bereitstellung an die Webseite, keinen tatsächlichen Server-Upload durch MeasureMap. Ein Hinweis unter dem Button erläutert das. Alternativ **Dateien hinzufügen** verwenden. Lesefehler stoppen den Import; kein automatischer Wechsel zu einem anderen Picker.

## Hinweis zur lokalen Fotoauswahl · v2026.10.1.30 · 2026-10-09

Neben **Fotoordner öffnen** erläutert ein **(i)**-Button, dass keine Bilder oder Projektdateien ins Internet hochgeladen werden. Hover oder Tastaturfokus zeigt den Hinweis; für Touch lässt er sich auch anklicken. Escape schließt ihn. Der Text erklärt die Browserformulierung „Upload“ und nennt **Dateien hinzufügen** als Alternative zur direkten Stapelauswahl. Deutsch/Englisch sowie helles/dunkles Design werden berücksichtigt.

## Einheitliches Erscheinungsbild · v2026.10.1.31 · 2026-11-02

Neutrales Grau/Blau-Farbschema statt des bisherigen Mint-/Petrol-Schemas, hell und dunkel, auch im Metadaten-Inspektor. Interface-Knopf jetzt mit drei Stufen automatisch → hell → dunkel; ohne gespeicherte Wahl gilt „automatisch“ (bisher hell) und die Browsersprache (bisher Deutsch). Sprachknopf mit den gemeinsamen Vektorfahnen. Fußleisten nach dem gemeinsamen Muster mit neuen Dialogen **Hilfe / Bugreport / Kontakt** und **Lizenzen / Copyright**; die doppelten Impressum-Links im Inspektor entfallen. Funktionen unverändert.

## Versionsschema · 26.31.1 · 2026-11-02

26.31.1 — Umstellung von `vJahr.Monat.…` (zuletzt v2026.10.1.31) auf `Jahr.Push.Iteration`; Push-Zähler aus der Zahl der `main`-Commits 2026 abgeleitet. Fenstertitel, Kopfzeile und Mail-Betreff zeigen `v26.31.1`, die Fußleiste `Version 26.31.1`. Funktionen unverändert.

## Look wie Geodata Inspector & Cleaner · 26.32.1 · 2026-11-02

26.32.1 — Kopfleiste im Stil des Geodata Inspector & Cleaner: Markenzeichen, Titel in Großbuchstaben mit Version und Unterzeile, Datenschutz-Chip, dann **Metadaten-Inspektor** (bzw. **Zurück zur Fotokarte**), Menü **Über** (Über mich, Copyright), Hilfe **(i)**, Interface- und Sprachknopf in fester Reihenfolge – in der Fotokarte und im Metadaten-Inspektor. Buttons, Panels, Eyebrows und Dialoge folgen dem Cleaner. Inter selbst gehostet über `@fontsource-variable/inter` (SIL OFL 1.1) statt Google Fonts; Tailwind für den Metadaten-Inspektor lokal gebündelt statt vom CDN; ungenutzte esm.sh-Importmap entfernt. Neue Adresse: https://measuremap-viewer-editor.netlify.app/ (Canonical- und Open-Graph-Tags). Fußleiste: Geoid Forge heißt jetzt **Geoid-TIFF 2 PGM Converter** (https://geoid-tiff2pgm-converter.netlify.app/). Funktionen unverändert.

## Favicon und einzeilige Fußleiste · 26.32.2 · 2026-11-02

26.32.2 — Favicon jetzt wie das Markenzeichen der Kopfleiste (helles Interface): gedrehte, abgerundete Raute in Weiß mit blauem Rahmen und dem blauen Scan-Symbol statt des grünen Icons; zusätzlich `favicon-32.png` und `apple-touch-icon.png` (180 px, weißer Grund). Die untere Fußleiste steht ab 1200 px Breite in einer Zeile (Autor links, Links rechts), auf schmalen Bildschirmen bricht sie um. Dafür heißt der Link **Formate & Datenschutz** (voller Titel „Formate, Datenschutz & Google Fotos“ als Tooltip, Dialog unverändert) und die Datenlizenz steht als **dl-de/by-2-0** (voller Name als Tooltip). Funktionen unverändert.


## DXF · 26.33.1 · 2026-12-16

Dateiname und Modellkoordinaten liefern einen Vorschlag. Ohne Zonenhinweis wird bei sechsstelligen UTM-Ostwerten Zone 32 angenommen. GK und DB_REF können gleich aussehen. Lokale Baustellensysteme brauchen Passpunkte. Bei gemischten Systemen die Zeichnung vorab aufteilen.

Für die Kartenansicht sind zusätzlich zu den 78 projizierten Systemen aus [catalog.json](catalog.json) die geografischen EPSG-Codes 4326, 4258 und 5681 verfügbar. Der DXF-Export verwendet Meter, X als Ostwert und Y als Nordwert. Beispiele sind UTM32 ↔ UTM33, DHDN mit BeTA2007 und DB_REF mit sieben Parametern. EPSG 9928–9935 im Dateinamen wählen nur den horizontalen DB_REF-Anteil. Bei regulären CRS-Wechseln bleibt Z unverändert. Historische Transformationen können um Meter abweichen. Lage an unabhängigen Punkten prüfen.

„Datei prüfen“ lädt die CAD-Laufzeit von jsDelivr. Die DXF bleibt lokal (maximal 25 MB). Duplikate im gleichen Layer und über Layer hinweg sind zur Entfernung vorausgewählt. Entfernte Gruppen und Punkte lassen sich zusätzlich ausschließen. „Bereinigen“ erzeugt eine neue R2018-Modellraumdatei aus allen Layern, auch ausgeblendeten. Blöcke werden zerlegt, Kurven angenähert, Papierlayouts entfallen. Auslassungen im JSON-Bericht prüfen. Für reine Bereinigung die Quelle als Ziel belassen. [Lizenz und Gitterquelle](public/THIRD-PARTY-NOTICES.txt).

## Viewer · 26.35.1 · 2026-12-16

Kartenschalter und aufklappbare DXF-Layer stehen unter dem Viewer, auch im Vollbild. „Plan“ zeigt die DXF im gewählten Bezugssystem. Bei mehreren sichtbaren Systemen lässt sich das Raster-CRS auswählen. Das zuschaltbare Raster zeigt X oben und Y rechts. Der Abstand folgt dem Zoom. 3DFACE-Umrisse werden dargestellt. Ausgeblendete Layer bleiben im Export enthalten.

## Lokale DXF über Passpunkte georeferenzieren

Bei einer einzelnen Datei mit `lok_KS` im Namen öffnet sich die Zuordnung automatisch, sofern kein EPSG-Code angegeben ist. Alternativ unter Kartenebenen „Über Passpunkte georeferenzieren“ wählen. Das Zielsystem festlegen und links im Plan sowie rechts auf der Karte denselben Punkt wählen. Für präzise Ergebnisse vermessene Zielkoordinaten verwenden.

- **2D** erhält Z und benötigt zwei weit auseinanderliegende Paare.
- **2D + Höhenversatz** verschiebt alle Höhen um den Mittelwert aus Zielhöhe minus Quellhöhe.
- **3D-Helmert** benötigt mindestens drei nicht kollineare XYZ-Paare. Drehung und Maßstab wirken auf alle Achsen.

Der Punktfang liest vorhandene DXF-Höhen. Zielhöhen in Metern mit einheitlichem Höhenbezug eingeben. Kartenklicks liefern nur die Lage. Auch Z = 0 wird in den Höhenmodi transformiert. Unabhängige Kontrollpunkte zählen nicht zum RMS. „Auf Karte übernehmen“ aktualisiert die Ansicht. Für eine dauerhafte Kopie unter „Clean · DXF-Export“ prüfen und bereinigen, dann DXF und JSON-Bericht herunterladen. Das Original bleibt unverändert.

## Mehrere DXFs und Sammelexport

Dateien gleichzeitig oder nacheinander hinzufügen. Das Auge neben jedem Dateinamen steuert die Sichtbarkeit in Plan und Karte. Der Sammelexport verarbeitet alle Layer der gewählten Originale. Die Filter aus dem separaten Clean-Export gelten hier nicht.

**Bild einpassen** — Ein JPG, PNG oder WebP ohne GPS direkt auf die Karte ziehen oder „Bild einpassen“ wählen. Der normale Dateiimport bleibt für Fotos erhalten. In der Planansicht wechselt das Einpassen zur Karte. ALKIS bei Bedarf einschalten. Das Bild innen verschieben, an einer Kante drehen und an einer Ecke proportional skalieren. Die gegenüberliegende Ecke bleibt fest. „Karte bewegen“ schaltet die Griffe vorübergehend aus. Unter „Ziel-CRS“ stehen die projizierten DXF-Systeme zur Wahl, zuerst EPSG:25832 (Voreinstellung), EPSG:25833 und EPSG:31468 (GK4 mit BeTA2007). EPSG:3857 behält die ursprüngliche Bildausrichtung ohne Neuberechnung der Pixel bei. „Als Layer übernehmen“ fügt es der Sitzung hinzu. Deckkraft, Karte und Griffe werden nicht ins Bild gerendert. Die visuelle Einpassung ist eine Näherung ohne Entzerrung oder Genauigkeitsnachweis.

Die drei Griffe am rechten Kartenrand bewegen, drehen oder skalieren das Bild auch bei starker Vergrößerung. Zum Drehen horizontal ziehen, zum Vergrößern nach rechts oder oben. Die Randgriffe nutzen die Bildmitte als Dreh- und Skalierzentrum. Mit Umschalt wird die Bewegung zehnmal feiner. Bei unterstützter Mauszeigersperre ist der Weg unbegrenzt. Leertaste halten und ziehen verschiebt den Kartenausschnitt samt Bild.

„GeoTIFF-Export“ am Layer lädt bei gleichem CRS die Originaldatei herunter. Bei einem CRS-Wechsel entsteht ein neu berechnetes Kartenbild mit unveränderter Pixelanzahl und 8 Bit je RGBA-Kanal. Dieser Bildexport eignet sich nicht für die Übertragung von Höhenrastern oder zusätzlichen Messkanälen.

Mehrere GeoTIFFs lassen sich gemeinsam oder nacheinander laden. Unter den DXFs folgen die aufklappbare Fotogruppe und dann die GeoTIFFs, das zuletzt geladene oben. Auge und Deckkraft ändern nur die Kartenansicht.

DATAflor-Objekte vom Typ `DFDTMVISPOINT` mit eindeutiger XYZ-Position werden beim Sammelexport zu normalen 3D-Punkten. Koordinatengleiche Punkte bleiben erhalten. Die grafische Höhenbeschriftung wird nicht übernommen.

Unter „Sammelexport“ mindestens zwei Dateien anhaken, ein gemeinsames Ziel-CRS wählen und „DXFs zusammenführen“ starten. Die Auswahl ist unabhängig von der Sichtbarkeit. Lokale Zeichnungen zuerst über Passpunkte zuordnen. Dateien mit unterschiedlichen Höhenbezügen vorher abgleichen.

Das Ergebnis ist eine R2018-Modellraum-DXF in Metern. Präfixe wie `D01$0$` trennen gleichnamige Layer der Quelldateien. Der JSON-Bericht ordnet Kennungen und Auslassungen den Dateien zu. Es findet keine dateiübergreifende Dublettensuche statt.

In Karte und Plan zeigt der Mauszeiger bis sieben Pixel neben sichtbarer DXF-Geometrie Datei, Layer, Objekttyp und horizontale XY-Länge. Geschlossene Umrisse zeigen Umfang und Fläche. Näherungswerte sind mit ≈ markiert.

Bei 3D-Polylinien zeigt die Mausinfo zusätzlich die räumliche Gesamtlänge und die interpolierte Höhe am nächsten Punkt des Segments. Die Steigung in Zeichenrichtung beträgt 100 × ΔZ / horizontale Segmentlänge. Senkrechte Segmente zeigen den Höhenbereich und einen Strich für die Steigung. Alle Angaben gelten für Zeichnungen in Metern.
