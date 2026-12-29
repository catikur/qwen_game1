import type { app as trApp } from '../tr/app';

/** English — 'app.' keys (Tur 23). */
export const app: Record<keyof typeof trApp, string> = {
  // apps/web App.tsx: boot, save, load, export/import.
  'app.boot.loading': 'Preparing the city…',
  'app.boot.migrated': 'Save migrated from v{version}.',
  'app.boot.resumed': 'Picking up where you left off.',
  'app.boot.failed': 'The game files did not download. Check your connection and reload the page.',
  'app.boot.reload': 'Reload',
  'app.save.saved': 'Slot {slot} saved.',
  'app.save.failed': 'Save failed: {message}',
  'app.load.migrated': 'Loaded (v{version} → current schema).',
  'app.load.loaded': 'Game loaded.',
  'app.export.saved': 'Save file saved.',
  'app.export.downloads': 'Save file saved to your Downloads folder.',
  'app.export.started': 'Download started.',
  'app.export.copied': 'No downloads in this view — the save was copied to the clipboard. Paste it into a text file to keep it.',
  'app.export.declined': 'Saving canceled.',
  'app.export.blocked': 'Downloads are blocked in this view — copy the save from the text box below.',
  'app.import.file': 'Save imported.',
  'app.import.text': 'Save loaded from text.',
  'app.load.problem.notJson': 'The file is not valid JSON.',
  'app.load.problem.noVersion': 'This file is not a CapitalForge save, or it is damaged.',
  'app.load.problem.newer': 'This save is from a newer version of the game (save format v{version}). Update the game.',
  'app.load.problem.noMigration': 'This save (save format v{version}) can’t be brought into this version.',
  'app.load.problem.broken': 'The save is incomplete or damaged.',
  'app.load.problem.unreadable': 'The save couldn’t be read.',
  'app.load.problem.empty': 'This slot is empty.',
  'app.load.problem.reportWithoutSave': 'This bug report has no save: it was left out when the report was saved.',
  'app.boot.notLoaded': 'The autosave didn’t open. {reason}',
  'app.boot.newer': 'The autosave is from a newer version of the game (save format v{version}). This version can’t open it and won’t write over it. Update the game.',
  'app.save.newerSlot': 'Slot {slot} holds a save from a newer version of the game; it wasn’t overwritten. Pick another slot.',
  'app.save.newerAutosave': 'Autosave is off: the slot holds a save from a newer version of the game. To keep this game, save it to another slot in Saves.',

  // NewGame.tsx: the guide option (the guide itself: `appPlay`).
  'app.start.guide': 'Start with the guide',
  'app.start.guideHint': 'Recommended for your first game; close it any time.',
};
