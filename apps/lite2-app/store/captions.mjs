// Mağaza görselleri: hangi kareler, hangi ekranlarda, üç dilde başlıkları.
// Kareleri tools/lite2-web-e2e.mjs çekiyor (`magaza` sahneleri), başlığı
// images.mjs koyuyor; test/store.test.ts ikisini karşılaştırıyor.

/** `screen` CSS noktası, `scale` ile çarpılınca mağazanın istediği boy: iPhone 6,9", iPad 13", Play telefonu. */
export const DEVICES = {
  iphone: { screen: [430, 932], scale: 3 },
  ipad: { screen: [1032, 1376], scale: 2 },
  android: { screen: [360, 640], scale: 3 },
};

/** Sıra mağazadaki sıra: ilk üçü en çok görülen. */
export const SHOTS = [
  { name: 'sehir', tr: 'Üç karttan birini seç, şehrini kur', en: 'Pick a card, build your city', de: 'Nimm eine Karte, bau deine Stadt' },
  { name: 'kart', tr: 'Kurmadan önce sonucu gör', en: 'See the result before you build', de: 'Sieh das Ergebnis vor dem Bauen' },
  { name: 'zincir', tr: 'Zinciri tamamla, daha çok kazan', en: 'Complete the chain, earn more', de: 'Schließ die Kette, verdien mehr' },
  { name: 'rakip', tr: 'Rakibini geç, şehri sat', en: 'Beat your rival, sell the city', de: 'Zieh vorbei und verkauf die Stadt' },
  { name: 'holding', tr: 'Şehirlerin sen yokken de kazanıyor', en: 'Your cities earn while you’re away', de: 'Deine Städte verdienen weiter' },
  { name: 'lig', tr: 'Her hafta herkes aynı şehirde', en: 'One city a week, for everyone', de: 'Jede Woche eine Stadt für alle' },
];
