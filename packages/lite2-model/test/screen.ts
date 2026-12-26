/**
 * Haftanın şehrinin eleği (docs/LITE-2-TASARIMI.md §4.6, "Adillik kuralı"):
 * orada eller sabit, oyuncunun binasına göre düzeltilmiyor. Yayımlanmadan önce
 * dört ayrı robot oynuyor; birinin eline ikinci kez kurulabilir kart gelmediyse
 * tohum eleniyor.
 */
import type { Setup } from '../src/index';
import { playCity, type RobotName } from './robots';

const PLAYERS: readonly RobotName[] = ['novice', 'average', 'planner', 'mover'];

export const playable = (setup: Setup): boolean => PLAYERS.every((robot) => playCity(setup, robot).dead <= 1);
