/**
 * Yazıyı panoya. Telefonun web görünümü `navigator.clipboard`'u vermeyebiliyor
 * ya da izin istemeden geri çevirebiliyor; o zaman seçip kopyalama komutu.
 */
export async function toClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    field.style.cssText = 'position:fixed;opacity:0;font-size:16px';
    const back = document.activeElement;
    document.body.append(field);
    field.select();
    // Eski iOS'ta `select` salt okunur alanda seçmiyor.
    field.setSelectionRange(0, text.length);
    const done = document.execCommand('copy');
    field.remove();
    if (back instanceof HTMLElement) back.focus();
    return done;
  }
}
