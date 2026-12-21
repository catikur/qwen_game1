/** `tools/steampipe.mjs`in türleri (Tur 112). */
export type DepotName = 'windows' | 'macos' | 'linux';

export interface SteamIds {
  app: number;
  depots: Record<DepotName, number>;
}

export const DEPOTS: Readonly<Record<DepotName, string>>;
export const REQUIRED: Readonly<Record<DepotName, readonly string[]>>;

export function readIds(json: unknown): SteamIds;
export function branchOf(value: string | undefined): string;
export function appBuild(options: {
  template: string;
  ids: SteamIds;
  version: string;
  commit?: string;
  contentRoot: string;
  buildOutput: string;
  branch?: string;
}): string;
export function checkContent(root: string): string[];
