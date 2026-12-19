export type VitrinLang = 'tr' | 'en' | 'de';
export type StoreKey = 'steam' | 'appStore' | 'googlePlay';
export type StoreLinks = Record<StoreKey, string | null>;
export type FactKey = 'buildings' | 'goods' | 'categories' | 'rivals' | 'scenarios' | 'badges';
export type ShotName = 'gece' | 'sehir' | 'zincir' | 'borsa' | 'karar' | 'telefon';
export type WayKey = 'free' | 'holding' | 'campaign' | 'league' | 'career' | 'editor';

export interface VitrinText {
  locale: string;
  name: string;
  title: string;
  description: string;
  langNav: string;
  eyebrow: string;
  headline: string;
  lede: string;
  play: string;
  lite: string;
  fine: string;
  card: string;
  factsLabel: string;
  facts: Record<FactKey, string>;
  shots: Record<ShotName, { caption: string; alt: string }>;
  features: { shot: ShotName; title: string; body: string }[];
  categoriesLabel: string;
  categories: string[];
  waysTitle: string;
  ways: Record<WayKey, { title: string; body: string }>;
  whereTitle: string;
  where: {
    browser: { title: string; body: string };
    steam: { title: string; body: string; action: string };
    lite: { title: string; body: string; web: string; appStore: string; googlePlay: string };
  };
  soon: string;
  access: string;
  support: string;
}

export const SITE: string;
export const DIR: string;
export const LANGS: readonly VitrinLang[];
export const STORE_LINKS: StoreLinks;
export const FACTS: Record<FactKey, number>;
export const SHOTS: Record<ShotName, { source: string; width: number; height: number }>;
export const CARD: { width: number; height: number; shot: ShotName };
export const TEXT: Record<VitrinLang, VitrinText>;
