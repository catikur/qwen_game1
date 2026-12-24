import type { Reason } from '@capital/lite2-model';

/** Aynı nedenin kaynakları (iki Liman, iki ev) tek satırda: modelde toplanıyorlar, etikette de. */
export function joined(reasons: readonly Reason[]): Reason[] {
  const out: Reason[] = [];
  for (const reason of reasons) {
    const same = reason.how === 'add' ? out.findIndex((o) => o.code === reason.code && o.how === 'add') : -1;
    if (same < 0) out.push(reason);
    else out[same] = { ...reason, value: out[same]!.value + reason.value };
  }
  return out;
}
