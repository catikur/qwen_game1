import type { VictoryKind } from '@capital/core';
import { t } from './i18n';
import './i18n/playTr';

/** Zaferin adı: zafer ekranı, kutlama bandı ve şehir kartı aynı sözü söylüyor. */
export function victoryTitle(kind: VictoryKind): string {
  if (kind === 'declared') return t('hud.victory.titleDeclared');
  return t(kind === 'monopoly' ? 'hud.victory.titleMonopoly' : 'hud.victory.titleNetWorth');
}
