import type { app as trApp } from '../tr/app';

/** Deutsch — 'app.' keys (Tur 69). */
export const app: Record<keyof typeof trApp, string> = {
  // apps/web App.tsx: boot, save, load, export/import.
  'app.boot.loading': 'Die Stadt wird vorbereitet…',
  'app.boot.migrated': 'Spielstand von v{version} migriert.',
  'app.boot.resumed': 'Weiter, wo du aufgehört hast.',
  'app.boot.failed': 'Die Spieldateien wurden nicht geladen. Prüfe deine Verbindung und lade die Seite neu.',
  'app.boot.reload': 'Neu laden',
  'app.save.saved': 'Platz {slot} gespeichert.',
  'app.save.failed': 'Speichern fehlgeschlagen: {message}',
  'app.load.migrated': 'Geladen (v{version} → aktuelles Schema).',
  'app.load.loaded': 'Spiel geladen.',
  'app.export.saved': 'Speicherdatei gespeichert.',
  'app.export.downloads': 'Speicherdatei in deinem Download-Ordner gespeichert.',
  'app.export.started': 'Download gestartet.',
  'app.export.copied': 'In dieser Ansicht gibt es keine Downloads — der Spielstand wurde in die Zwischenablage kopiert. Füge ihn in eine Textdatei ein, um ihn aufzubewahren.',
  'app.export.declined': 'Speichern abgebrochen.',
  'app.export.blocked': 'Downloads sind in dieser Ansicht gesperrt — kopiere den Spielstand aus dem Textfeld unten.',
  'app.import.file': 'Spielstand importiert.',
  'app.import.text': 'Spielstand aus Text geladen.',
  'app.load.problem.notJson': 'Die Datei ist kein gültiges JSON.',
  'app.load.problem.noVersion': 'Diese Datei ist kein CapitalForge-Spielstand oder sie ist beschädigt.',
  'app.load.problem.newer': 'Dieser Spielstand stammt aus einer neueren Version des Spiels (Speicherformat v{version}). Aktualisiere das Spiel.',
  'app.load.problem.noMigration': 'Dieser Spielstand (Speicherformat v{version}) lässt sich nicht in diese Version übernehmen.',
  'app.load.problem.broken': 'Der Spielstand ist unvollständig oder beschädigt.',
  'app.load.problem.unreadable': 'Der Spielstand konnte nicht gelesen werden.',
  'app.load.problem.empty': 'Dieser Speicherplatz ist leer.',
  'app.load.problem.reportWithoutSave': 'Dieser Fehlerbericht enthält keinen Spielstand: Er wurde beim Speichern weggelassen.',
  'app.boot.notLoaded': 'Die Autospeicherung wurde nicht geöffnet. {reason}',
  'app.boot.newer': 'Die Autospeicherung stammt aus einer neueren Version des Spiels (Speicherformat v{version}). Diese Version kann sie nicht öffnen und überschreibt sie nicht. Aktualisiere das Spiel.',
  'app.save.newerSlot': 'Speicherplatz {slot} enthält einen Spielstand aus einer neueren Version des Spiels; er wurde nicht überschrieben. Wähle einen anderen Platz.',
  'app.save.newerAutosave': 'Autospeicherung ist aus: Der Speicherplatz enthält einen Spielstand aus einer neueren Version des Spiels. Um dieses Spiel zu behalten, speichere es unter „Spielstände“ auf einem anderen Speicherplatz.',

  // NewGame.tsx: the guide option (the guide itself: `appPlay`).
  'app.start.guide': 'Mit Einführung starten',
  'app.start.guideHint': 'Empfohlen für dein erstes Spiel; jederzeit schließbar.',
};
