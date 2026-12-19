# Football Athlete

Installierbarer Fußball-Performance-Tracker als Progressive Web App (PWA). Die App läuft ohne Konto und speichert Trainings-, Test- und Check-in-Daten ausschließlich lokal im Browser auf dem jeweiligen Gerät.

## Auf dem iPhone installieren

1. Öffne die veröffentlichte HTTPS-Adresse in **Safari**.
2. Tippe auf **Teilen**.
3. Wähle **Zum Home-Bildschirm** und bestätige mit **Hinzufügen**.

Danach lässt sich die App über das neue Symbol starten. Offline funktioniert sie nach dem ersten erfolgreichen Laden.

## Funktionen

- Dashboard mit letzten Sprint-, Lauf- und Trainingswerten
- 10-m- und 30-m-Sprint, 505-Richtungswechsel und 6-Minuten-Lauf
- Trainingsprotokoll mit Dauer, RPE und Session-Load
- wöchentlicher Trainingsplan mit frei gewählten Wochentagen und Tagesform-Anpassung
- Check-in für Schlaf, Energie, Muskelkater, Stress und Schmerzen
- Ampel-Reaktionstest mit 20 Signalen und persönlicher Bestzeit
- 10-m-Sprint-Verlauf
- JSON-Export und -Import für lokale Backups

## Veröffentlichung

Das Repository veröffentlicht sich automatisch über GitHub Pages bei jedem Push auf `main`. Falls Pages noch nicht aktiviert ist: **Settings → Pages → Build and deployment → GitHub Actions** auswählen. Anschließend erscheint die HTTPS-Adresse im Pages-Bereich bzw. im erfolgreichen Workflow.

## Datenspeicherung und Grenzen

Die App nutzt `localStorage` dieses Browsers. Es gibt keine Cloud-Synchronisierung und die App überträgt keine Trainingsdaten. Löschen der Website-/Browserdaten oder ein Gerätewechsel kann gespeicherte Werte entfernen; exportiere daher regelmäßig eine JSON-Sicherung. Importierte Dateien sollten aus einer vertrauenswürdigen Quelle stammen.

Die Messwerte werden manuell eingetragen; es gibt keine Kamera-Zeitmessung oder Sensorintegration. Der Trainingsplaner passt einfache Belastungsvorschläge an den letzten aktuellen Check-in an. Er ist keine medizinische Beratung und ersetzt keine individuelle Betreuung.
