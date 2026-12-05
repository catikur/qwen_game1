/**
 * Metinlerin tek kaynağı iOS uygulamasının `L10n.swift`'i: dil başına bir
 * `private static let <dil>: [String: String] = [...]` sözlüğü. Web derlemesi
 * (`vite.config.ts` → `virtual:l10n`) ve testler bu ayrıştırıcıyı kullanıyor.
 */
export const SWIFT_LANGS = ['tr', 'en', 'de'] as const;
export type SwiftLang = (typeof SWIFT_LANGS)[number];

export function parseSwiftTable(source: string, name: SwiftLang): Record<string, string> {
  const start = source.indexOf(`private static let ${name}: [String: String] = [`);
  if (start < 0) throw new Error(`L10n.swift: ${name} sözlüğü bulunamadı`);
  const end = source.indexOf('\n    ]', start);
  const table: Record<string, string> = {};
  const line = /^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)",?\s*$/;
  for (const row of source.slice(start, end).split('\n')) {
    const match = line.exec(row);
    if (!match) continue;
    table[match[1]!] = match[2]!
      .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/\\(["\\])/g, '$1')
      .replace(/\\n/g, '\n');
  }
  return table;
}
