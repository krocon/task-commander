# CLAUDE.md – Task Commander

## Promo-Webseite (`site/`) synchronisieren

- Die Promo-Webseite liegt in diesem Repo unter `site/` und wird auf `krocon.de` über das lokale Astro-CV-Projekt unter
  `/Users/marckronberg/dev.nosync/astro-krocon-de/public/products/task-commander/` ausgeliefert.
- **Pflicht bei jeder Änderung an `site/`:** Nach Änderungen an der Webseite in diesem Repo den gesamten Inhalt von `site/`
  als Kopie nach `/Users/marckronberg/dev.nosync/astro-krocon-de/public/products/task-commander/` synchronisieren
  (sofern der Zielpfad lokal vorhanden ist), z. B. mit
  `rsync -a --delete site/ /Users/marckronberg/dev.nosync/astro-krocon-de/public/products/task-commander/`.
