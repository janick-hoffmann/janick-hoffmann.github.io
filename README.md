# Persönliche Website

Statische Seite aus HTML und CSS, ohne Build-Schritt.

- `docs/`: die Website. Nur dieser Ordner wird veröffentlicht.
- `material/`: Rohdateien, lokal und per `.gitignore` ausgeschlossen (existiert nur auf dem eigenen Rechner).

## Ansehen

`docs/index.html` im Browser öffnen.

## Projekt hinzufügen

1. PDF nach `docs/projekte/` legen, Vorschaubild nach `docs/bilder/`. Dateinamen klein, ohne Leerzeichen und Umlaute.
2. In `docs/index.html` einen `<article class="project">`-Block kopieren und ausfüllen.

## Foto hinzufügen

1. Zwei WebP-Fassungen nach `docs/bilder/fotos/` legen: `name.webp` (höchstens 720 Pixel hoch) und `name-gross.webp` (längste Seite höchstens 1800 Pixel). Vorher Metadaten wie den Aufnahmeort entfernen.
2. In `docs/index.html` unter `#fotos` ein `<li>` kopieren und Dateinamen, Größe, `--v` (Breite geteilt durch Höhe) und Beschreibung anpassen.

## 3D-Modell hinzufügen oder austauschen

1. Baugruppe in Onshape als binäre STL exportieren (Einheit Millimeter).
2. `node werkzeuge/stl-zu-js.mjs "PFAD/DATEI.stl" schnalle` ausführen. Das Skript listet die gefundenen Teile auf. Steht das Modell auf der Seite, hilft ein `y` am Ende des Befehls.
3. Bei geänderten Teilen `data-farben` und `data-wege` in `docs/index.html` in derselben Reihenfolge anpassen.
4. Blickwinkel und Größe beim Start lassen sich mit `data-dreh`, `data-kipp` und `data-zoom` einstellen.

## Vor dem Veröffentlichen

- In `docs/index.html` darf kein `class="todo"` mehr vorkommen.
- PDFs auf Matrikelnummer, Adresse, Unterschrift und Namen anderer Personen prüfen.

## Farben ändern

Alle Farben stehen oben in `docs/style.css` unter `:root`.
