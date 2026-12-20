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
- dokumentierter Übungsumfang, Arbeitsgewicht und Wochenbelastung mit Trendübersicht
- wöchentlicher Trainingsplan mit frei gewählten Wochentagen, planbaren Testterminen und Tagesform-Anpassung
- stufenweise Trainingssteigerung nach zwei aufeinanderfolgenden vollständig protokollierten Wochen bei guter Tagesform und verträglicher Anstrengung
- Trainingseinheiten im Wochenplan abhaken; Status und Pläne bleiben lokal und im Backup erhalten
- Check-in für Schlaf, Energie, Muskelkater, Stress und Schmerzen sowie optionale manuelle Schlafdauer und Ruhepuls
- Übungslexikon für die Übungen des Wochenplans
- lokaler JSON-Import eigener Übungen und zusätzlicher, datierter Trainingseinheiten
- Ampel-Reaktionstest mit 20 Signalen und persönlicher Bestzeit
- 10-m-Sprint-Verlauf
- lokaler Import ausgewählter Apple-Health-Daten (Gewicht, aktive Energie, Workouts)
- grobe aktive-kcal-Schätzung für protokollierte Einheiten anhand Gewicht, Dauer und RPE
- optionaler HealthKit-Workout-Export mit geschätztem Energieverbrauch in der nativen iPhone-App
- JSON-Export und -Import für lokale Backups

## Veröffentlichung

Das Repository veröffentlicht sich automatisch über GitHub Pages bei jedem Push auf `main`. Falls Pages noch nicht aktiviert ist: **Settings → Pages → Build and deployment → GitHub Actions** auswählen. Anschließend erscheint die HTTPS-Adresse im Pages-Bereich bzw. im erfolgreichen Workflow.

## Datenspeicherung und Grenzen

Die App nutzt `localStorage` dieses Browsers. Es gibt keine Cloud-Synchronisierung und die App überträgt keine Trainingsdaten. Löschen der Website-/Browserdaten oder ein Gerätewechsel kann gespeicherte Werte entfernen; exportiere daher regelmäßig eine JSON-Sicherung. Importierte Dateien sollten aus einer vertrauenswürdigen Quelle stammen.

## Apple Health-Import

Die PWA kann HealthKit nicht direkt abfragen oder beschreiben und fordert keine HealthKit-Berechtigung an. Für einen manuellen Import wähle in Apple Health dein Profilbild und exportiere „Alle Gesundheitsdaten“. Entpacke die ZIP-Datei in der iPhone-App „Dateien“ und wähle anschließend `export.xml` in der App. Die Datei wird lokal verarbeitet; gespeichert werden nur Gewicht, aktive-Energie-Einträge und Workout-Zusammenfassungen, nicht die XML-Datei. Der Export enthält möglicherweise weitere sensible Gesundheitsdaten, die die App nicht speichert.

Gespeichert werden das jüngste Gewicht, Tageswerte für maximal ein Jahr und die letzten 200 Workouts. Health-Energieeinträge werden als Summe der importierten Datensätze je Tag angezeigt; mehrere Quellen können sich überschneiden. Für neue Trainingseinträge schätzt die App aktive kcal anhand eines Gewichts, das spätestens am Trainingstag erfasst wurde, sowie Dauer und RPE. Die Zuordnung von RPE zu Energie ist nicht individuell kalibriert: Das Ergebnis ist nur eine grobe Schätzung, kein gemessener Verbrauch. Importierte Health-Werte aktualisieren sich nicht automatisch; wiederhole den Export bei Bedarf. JSON-Sicherungen enthalten auch die importierten Gesundheitsdaten und sollten entsprechend geschützt werden.

Die Messwerte werden manuell eingetragen; es gibt keine Kamera-Zeitmessung oder Sensorintegration. Im Trainingslog kannst du Minuten, RPE, Übungen/Umfang und optional dein Gewicht festhalten. Die Übersicht vergleicht protokollierte Minuten × RPE pro Woche und vergleicht wiederholt gemessene Leistungstests. Das sind persönliche Verlaufshilfen, keine medizinischen Grenzwerte.

Schlafdauer und Ruhepuls sind freiwillige manuelle Angaben und werden getrennt von der subjektiven Tagesformskala angezeigt; sie verändern weder den Score noch den Trainingsplan automatisch. Die Web-App liest sie nicht automatisch aus Apple Health. Geplante Testtermine ersetzen nicht das anschließende manuelle Eintragen von Ergebnissen.

## Eigene Übungen und Einheiten

Im Wochenplan unter „Eigene Übungen & Einheiten“ eine JSON-Datei importieren oder das Beispiel herunterladen. Der Import wird nur auf dem Gerät verarbeitet. Eigene Übungen erscheinen im Übungslexikon; Einheiten erscheinen zusätzlich zum generierten Plan in der jeweiligen Woche und bleiben beim Neuerstellen des Plans erhalten. Einheiten lassen sich dort entfernen. Backups enthalten beides.

```json
{
  "version": 1,
  "exercises": [
    { "id": "pass-1", "name": "Passübung", "description": "Den Ball kontrolliert mit der Innenseite gegen eine freie Wand passen." }
  ],
  "sessions": [
    { "id": "einheit-1", "date": "2026-07-20", "title": "Technik", "duration": 30, "rpe": 5, "exerciseIds": ["pass-1"] }
  ]
}
```

Beide Listen sind erforderlich; eine darf leer sein. IDs bestehen aus Buchstaben, Ziffern, Bindestrich oder Unterstrich und müssen eindeutig sein. Einheiten können auch auf bereits importierte Übungen verweisen. `date` verwendet `JJJJ-MM-TT`, `duration` Minuten (1–240) und `rpe` die subjektive Anstrengung (1–10). Erneuter Import identischer IDs erzeugt keine Duplikate; abweichende Inhalte unter derselben ID werden abgelehnt. Die Datei darf höchstens 1 MB groß sein.

Importierte Einheiten werden **nicht** automatisch an Tagesform, Schmerzen oder andere Belastungen angepasst. Bei Schmerzen oder Krankheit aussetzen; nach längerer Pause langsam beginnen und eigene Einheiten sowie Testtermine auf mögliche Überschneidungen prüfen. Ohne aktuelle Ergebnisse oder Check-in schlägt der automatisch generierte Plan ein moderates Standardniveau vor; ein aktueller Check-in mit Schmerzen oder niedriger Tagesform hat Vorrang. Bestehende Pläne ändern sich erst bei ihrer Neuerstellung.

Absolvierte generierte und eigene Einheiten lassen sich im Wochenplan abhaken und wieder öffnen. Generierte Einheiten kannst du zusätzlich mit tatsächlicher Dauer und RPE protokollieren; der Plan markiert sie dann automatisch als absolviert. Beim erneuten Speichern des Wochenplans bleiben abgehakte Einheiten unverändert erhalten. Um einen abgehakten Trainingstag zu entfernen, zuerst das Häkchen entfernen.

Der moderate Standardplan enthält pro Einheit fünf kurze 10-m-Beschleunigungen, Grundkraft und lockere Ausdauer. Eine automatische Umfangsstufe wird nur nach zwei vorherigen Wochen freigeschaltet, in denen mindestens zwei Einheiten geplant, alle protokolliert und mit RPE höchstens 7 bewertet wurden; bei Krafteinheiten muss zusätzlich der tatsächlich absolvierte Umfang eingetragen sein. Außerdem muss bei der Planerstellung die Tagesform mindestens 70/100 betragen und schmerzfrei sein. Die Stufe erhöht Wiederholungen und Dauer schrittweise, maximal dreimal. Bei niedriger Tagesform oder Schmerzen greift diese Progression nicht. Das kann die Trainingssteuerung unterstützen, garantiert aber keine stetige Verbesserung; Trainingsreaktionen und Testergebnisse müssen beobachtet werden.

HealthKit-Workout-Export ist nur in der nativen iOS-App verfügbar: Im Trainingslog eine protokollierte Einheit manuell exportieren und den iOS-Lese-/Schreibdialog bestätigen. Gespeichert wird das Workout mit einer aktiven-kcal-Schätzung anhand von Gewicht, Dauer und RPE. Die iPhone-Web-App kann Health-Daten weiterhin nur aus einer Datei importieren. Die native App ist noch nicht signiert oder veröffentlicht, daher ist dieser Export derzeit nicht in der veröffentlichten PWA verfügbar. Vor einer Verteilung muss er auf einem echten iPhone getestet werden.

## Vorbereitete native iPhone-Version

Im Verzeichnis `ios/` liegt ein separates iOS-Projekt zur Vorbereitung einer nativen App. Nach ausdrücklicher Freigabe liest es das jüngste Gewicht, tägliche aktive Energie der letzten 30 Tage und bis zu 200 Workouts per HealthKit ein; nach der Verbindung erfolgt die Aktualisierung beim Öffnen. Einheiten werden nur auf ausdrückliche Aktion im Trainingslog geschrieben. Die App speichert Trainingsdaten lokal. HealthKit zeigt aus Datenschutzgründen nicht an, ob einzelne Leserechte verweigert wurden; fehlende Werte können daher auf fehlende Daten oder Berechtigungen zurückgehen.

Die native App ist **noch nicht signiert oder veröffentlicht**. Für eine Installation über TestFlight sind ein Apple-Developer-Program-Account, Signierung, Bereitstellung und Apple-Prüfung erforderlich. Für einen lokalen Build auf einem Mac mit Xcode und installiertem XcodeGen: `cd ios && xcodegen generate`, das Projekt öffnen, ein eigenes Signing-Team sowie eine eindeutige Bundle-ID wählen und die HealthKit-Funktion für die App-ID aktivieren. Vor einer Veröffentlichung müssen Lesen und Schreiben auf einem echten iPhone mit Health-Daten geprüft werden.

Die native App und die installierte Web-App haben getrennte lokale Speicher. Um Daten zu übernehmen, in der Web-App unter „Daten“ eine JSON-Sicherung exportieren und sie in der nativen App importieren. Auch JSON-Backups enthalten Gesundheitsdaten.
