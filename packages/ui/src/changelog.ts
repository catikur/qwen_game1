/**
 * Değişiklik günlüğü (Tur 74): oyun içindeki "Yenilikler" sayfası bunu
 * gösteriyor. En yeni sürüm başta. Her sürümün maddeleri üç dilde, aynı
 * sırada; `apps/web/test/version.test.ts` en yeni girdinin oyunun sürümü
 * olduğunu ve dillerin eşit olduğunu sınıyor.
 *
 * Geç inen parça: yalnız sayfa açılınca. Yeni sürüm: `tools/set-version.mjs`,
 * sonra buraya bir girdi (`docs/YAYIN.md` → "Sürüm").
 */
export const CHANGELOG_LOCALES = ['tr', 'en', 'de'] as const;
export type ChangelogLocale = (typeof CHANGELOG_LOCALES)[number];

export interface ChangelogEntry {
  /** "büyük.küçük.yama" */
  version: string;
  /** Yayın günü, YYYY-AA-GG. */
  date: string;
  notes: Record<ChangelogLocale, string[]>;
}

/** Girdinin o dildeki maddeleri; bilinmeyen dilde İngilizcesi. */
export function changelogNotes(entry: ChangelogEntry, locale: string): string[] {
  return (CHANGELOG_LOCALES as readonly string[]).includes(locale) ? entry.notes[locale as ChangelogLocale] : entry.notes.en;
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.28.2',
    date: '2026-12-29',
    notes: {
      tr: [
        'Karar kartı kısa ekranda artık gündemin altında başlıyor, onu örtmüyor. Sığmayan seçenekler kartın içinde kayıyor.',
        'Telefonda hava simgesi tarihin üstüne binmiyor; şehrin adı uzun olunca da CEO\'nun portresinin köşesinde kalıyor.',
      ],
      en: [
        'On short screens the decision card now starts below the agenda instead of covering it. Choices that do not fit scroll inside the card.',
        'On phones the weather icon no longer sits on top of the date, and with a long city name it stays at the corner of the CEO portrait.',
      ],
      de: [
        'Auf niedrigen Bildschirmen beginnt die Entscheidungskarte jetzt unter der Agenda, statt sie zu verdecken. Was nicht passt, lässt sich in der Karte scrollen.',
        'Auf dem Handy liegt das Wettersymbol nicht mehr über dem Datum; auch bei langen Stadtnamen bleibt es an der Ecke des CEO-Porträts.',
      ],
    },
  },
  {
    version: '1.28.1',
    date: '2026-12-28',
    notes: {
      tr: [
        'Kaydın varken bağlantı koparsa ve oyunun dosyaları inmezse artık yeni oyun ekranı değil, "Yenile" düğmesi geliyor. Eskiden orada kurulan yeni şirket, duran kaydının üstüne yazıyordu.',
        'Açılış biraz daha hafif: ilk ekran için inen dosyalar yaklaşık onda bir küçüldü.',
      ],
      en: [
        'If you have a save and the game files fail to load because the connection drops, you now get a "Reload" button instead of the new game screen. Before, a new company founded there replaced your save.',
        'A slightly lighter start: the files needed for the first screen are about a tenth smaller.',
      ],
      de: [
        'Hast du einen Spielstand und die Spieldateien laden wegen einer Verbindungsstörung nicht, erscheint jetzt der Knopf „Neu laden“ statt des Startbildschirms. Bisher überschrieb eine dort gegründete Firma deinen Spielstand.',
        'Etwas schlankerer Start: Die Dateien für den ersten Bildschirm sind rund ein Zehntel kleiner.',
      ],
    },
  },
  {
    version: '1.28.0',
    date: '2026-12-28',
    notes: {
      tr: [
        'Erken zafer: hedefin yarısına varır, en güçlü rakibinin bir buçuk katı değere ulaşırsan ve şirketine süren ortak bir saldırı yoksa zaferi tam hedefi beklemeden ilan edebilirsin.',
        'Hedefler paneli, hedefin üçte birinden sonra bu üç koşulu tek tek yazıyor: hangisi tamam, hangisi eksik. Hak bir kez gelince sende kalıyor; düğmesi panelin başında, haberi gündemde.',
        'Erken zafer kariyerine ve rozetlerine geçiyor, yeni bir şehir açtırıyor. İstersen oynamayı sürdür: tam hedefe varınca erken zaferin tam zafere dönüyor.',
        'Yıldırım rozeti yalnız tam hedefle geliyor. Senaryolarda ve ligde erken ilan yok.',
      ],
      en: [
        'Early victory: once you reach half of the target, are worth one and a half times as much as your strongest rival and no joint attack on your company is under way, you can declare victory without waiting for the full target.',
        'From a third of the target on, the Goals panel lists these three conditions and shows which are met. Once you earn the right, you keep it; its button is at the top of the panel and the agenda tells you.',
        'An early victory goes on your career record and badges and lets you open a new city. You can keep playing: reach the full target and it becomes a full victory.',
        'The Blitz badge still needs the full target. There is no early declaration in scenarios or in the league.',
      ],
      de: [
        'Vorzeitiger Sieg: Hast du die Hälfte des Ziels erreicht, bist anderthalbmal so viel wert wie dein stärkster Rivale und läuft kein gemeinsamer Angriff auf deine Firma, kannst du den Sieg ausrufen, ohne auf das volle Ziel zu warten.',
        'Ab einem Drittel des Ziels zeigt das Ziele-Fenster diese drei Bedingungen und welche davon erfüllt sind. Das Recht bleibt dir, sobald du es hast; der Knopf steht oben im Fenster, die Tagesordnung sagt Bescheid.',
        'Ein vorzeitiger Sieg geht in deine Karriere und deine Abzeichen ein und lässt dich eine neue Stadt eröffnen. Du kannst weiterspielen: Erreichst du das volle Ziel, wird daraus ein voller Sieg.',
        'Das Abzeichen „Blitzsieg“ verlangt weiterhin das volle Ziel. In Szenarien und in der Liga gibt es kein vorzeitiges Ausrufen.',
      ],
    },
  },
  {
    version: '1.27.0',
    date: '2026-12-27',
    notes: {
      tr: [
        'Kuşatma: şirketin zafer hedefinin üçte birine varınca en güçlü rakip banka kredisiyle hisselerini topluyor. Yirmi gün hazırlığın, sonra altmış gün dayanman var; yarıyı geçerse şirket onun.',
        'Üç yolun var. Kalkan her gün gerektiği kadar hisse geri alıyor. Karşı saldırı rakibi önce sana alıyor; kuşatma sürerken hissesi %75 pahalı. Halka arzla yatırımcı getirirsen rakibin toplaması gereken hisse artıyor.',
        'Kart her yolun bedelini ve bugünkü gidişle nasıl biteceğini yazıyor. Kalkanın parasını büyük yatırım, inşaat müdürü ve devralma önerisi de ayrı tutuyor.',
        'Dayanırsan rakip kredisini zararla kapatıyor ve 45 gün savunmasız kalıyor: onu bildik fiyattan alabilirsin. Kuşatma şehir başına bir kez geliyor; senaryolarda ve Rahat zorlukta yok.',
      ],
      en: [
        'Siege: when your company reaches a third of the victory target, the strongest rival buys up your shares with a bank loan. You have twenty days to prepare, then sixty days to hold out; if it passes half, the company is theirs.',
        'You have three ways out. The shield buys back as many shares as needed each day. The counterattack takes the rival over first; during the siege its shares cost 75% more. A share issue brings in investors, so the rival has to collect more shares.',
        'The card shows what each way costs and how it ends at your current pace. Major projects, the construction manager and takeover advice also leave the shield\'s money alone.',
        'If you hold out, the rival closes its loan at a loss and is left without defenses for 45 days: you can buy it at the usual price. A siege comes once per city; there is none in scenarios or on Relaxed difficulty.',
      ],
      de: [
        'Belagerung: Erreicht deine Firma ein Drittel des Siegziels, kauft der stärkste Rivale mit einem Bankkredit deine Aktien auf. Du hast zwanzig Tage zur Vorbereitung und musst dann sechzig Tage durchhalten; kommt er über die Hälfte, gehört die Firma ihm.',
        'Du hast drei Wege. Der Schutzschild kauft jeden Tag so viele Aktien zurück wie nötig. Der Gegenangriff übernimmt den Rivalen zuerst; während der Belagerung kosten seine Aktien 75 % mehr. Eine Aktienausgabe holt Investoren dazu, der Rivale muss dann mehr Aktien sammeln.',
        'Die Karte zeigt, was jeder Weg kostet und wie er beim heutigen Tempo endet. Auch Großprojekte, die Bauleitung und Übernahmevorschläge lassen das Geld für den Schutzschild unangetastet.',
        'Hältst du durch, löst der Rivale seinen Kredit mit Verlust ab und steht 45 Tage ohne Verteidigung da: Du kannst ihn zum üblichen Preis kaufen. Eine Belagerung kommt einmal pro Stadt; in Szenarien und auf „Entspannt“ gibt es keine.',
      ],
    },
  },
  {
    version: '1.26.0',
    date: '2026-12-27',
    notes: {
      tr: [
        'İnşaat müdürü: şirketin 30 binaya varınca rutin inşaatı bir müdüre bırakabilirsin. Her gün bir bölgeye bakıp en ucuz arsaya en çok kazandıran binayı kuruyor; ücreti yapı bedelinin %10\'u.',
        'Kuralı sen koyuyorsun: kasada şirket değerinin ne kadarı kalsın, bir bina en geç kaç günde kendini ödesin. Kuralına bugün uyan en kazançlı bina hemen altında yazıyor.',
        'Üretim, depo, Ar-Ge, sanayi ve liman sende kalıyor. Büyük yatırım yapabiliyorsan, süren bir devralma emrin ya da öndeki bir ihale teklifin varsa müdür onun parasını ayırıyor.',
        'Her gün kendin bakarsan yine daha iyi sonuç alırsın; müdür, işi ara sıra yapan oyuncunun yerini tutuyor. Başka bir şehre geçtiğinde de kurmayı sürdürüyor. Senaryo sürerken müdür yok.',
      ],
      en: [
        'Construction manager: once your company has 30 buildings, you can leave routine construction to a manager. Each day the manager looks at one district and puts the best-earning building on its cheapest plot; the fee is 10% of the construction cost.',
        'You set the rule: what share of your net worth stays in the bank, and how many days a building may take to pay back. The panel shows the most profitable building that fits your rule today.',
        'Production, depots, research, industrial areas and the port stay with you. If you can start a major project, or have a takeover order or a leading auction bid open, the manager sets that money aside.',
        'Looking after it yourself every day still gives a better result; the manager fills in for a player who builds now and then, and keeps building when you move to another city. There is no manager while a scenario runs.',
      ],
      de: [
        'Bauleitung: Ab 30 Gebäuden kannst du das Bauen einer Bauleitung überlassen. Sie sieht sich jeden Tag ein Viertel an und baut auf dem günstigsten Grundstück das ertragreichste Gebäude; das Honorar beträgt 10 % der Baukosten.',
        'Die Regel legst du fest: welcher Anteil deines Nettovermögens in der Kasse bleibt und in wie vielen Tagen sich ein Gebäude amortisieren muss. Darunter steht das ertragreichste Gebäude, das heute zu deiner Regel passt.',
        'Produktion, Lager, Forschung, Industrie und Hafen bleiben bei dir. Kannst du ein Großprojekt beginnen oder läuft ein Übernahmeauftrag oder ein führendes Gebot, legt die Bauleitung das Geld dafür zurück.',
        'Wer sich jeden Tag selbst kümmert, erzielt weiterhin das bessere Ergebnis; die Bauleitung ersetzt, wer nur ab und zu baut. Sie baut auch weiter, wenn du in eine andere Stadt wechselst. Solange ein Szenario läuft, gibt es keine Bauleitung.',
      ],
    },
  },
  {
    version: '1.25.0',
    date: '2026-12-27',
    notes: {
      tr: [
        'Büyük yatırım: şirketin büyüyünce üç büyük işten birini seçiyorsun, daha da büyüyünce bir tane daha. Üçüncüsünden o şehirde vazgeçiyorsun.',
        'Genel Merkez Kulesi yönetim yükünü kaldırıyor. İnşaat Şirketi o şehirde her yeni binayı %20 ucuzlatıyor. Mağaza Yenileme mağazalarının %15 daha çok müşteriye bakmasını sağlıyor.',
        'Hangisinin iyi olduğu nasıl oynadığına bağlı. Kart her işin bedelini, senin son 60 gündeki hızınla 200 günde ne getireceğini ve günlük kârını nasıl değiştireceğini yazıyor.',
        'İş otuz günde bitiyor ve genel merkezinin çatısında görünüyor: önce iskele, sonra kule, vinç ya da tabela. Senaryo sürerken büyük iş yok; onun kuralları ve süresi kendi hedefine göre kurulu.',
      ],
      en: [
        'Major projects: once your company has grown, you pick one of three, and a second one when it has grown further. You give up the third in that city.',
        'The Headquarters Tower removes your overhead. The Construction Company makes every new building in that city 20% cheaper. The Store Renovation lets your stores serve 15% more customers.',
        'Which one is best depends on how you play. The card shows the cost of each project, what it brings in over 200 days at your pace of the last 60, and how it changes your daily profit.',
        'A project takes thirty days and shows on the roof of your headquarters: first scaffolding, then a tower, a crane or a sign. There are no major projects while a scenario runs; its rules and time limit are set for its own goal.',
      ],
      de: [
        'Großprojekte: Ist dein Unternehmen gewachsen, wählst du eins von dreien, und ein zweites, wenn es weiter gewachsen ist. Auf das dritte verzichtest du in dieser Stadt.',
        'Die Firmenzentrale beseitigt deine Gemeinkosten. Das Bauunternehmen macht jedes neue Gebäude in dieser Stadt 20 % billiger. Mit der Ladenmodernisierung bedienen deine Läden 15 % mehr Kunden.',
        'Welches das beste ist, hängt davon ab, wie du spielst. Die Karte zeigt die Kosten, was das Projekt bei deinem Tempo der letzten 60 Tage in 200 Tagen einbringt und wie es deinen Tagesgewinn ändert.',
        'Ein Projekt dauert dreißig Tage und ist auf dem Dach deiner Zentrale zu sehen: erst ein Gerüst, dann ein Turm, ein Kran oder ein Schild. Solange ein Szenario läuft, gibt es keine Großprojekte; seine Regeln und Fristen sind auf das eigene Ziel abgestimmt.',
      ],
    },
  },
  {
    version: '1.24.0',
    date: '2026-12-26',
    notes: {
      tr: [
        'Devralma artık bir karar. Aldığın şirket kendi adı ve rengiyle çalışmaya devam ediyor, sen de seçiyorsun: kendi adıyla sürsün, şirketine katılsın ya da parça parça satılsın. Kart her yolun günlük kârını ve parasını yazıyor.',
        'Kendi adıyla sürmesinin bedeli yok. Katmak bugün para istiyor, karşılığında o şehirdeki bütün mağazalarında mal kalıcı ucuzluyor; kart kaç günde çıkacağını yazıyor. Satılan şirketin parası aynı gün kasada, yönetim yükün de hafifliyor. Acelesi yok: kendi adıyla süren şirketi Borsa\'daki "Şirketlerin" bölümünden sonra da katabilir ya da satabilirsin.',
        'Paran bir rakibi almaya yettiğinde Gündem adını ve bedelini yazıyor. Eskiden bu yolu ancak zafer eşiğini geçince söylüyordu.',
        'Devraldığın rakibin yerine gelecek şirket, koltuğun boşaldığı günden sayılıyor. Erken boşalan ilk yer artık 200. günde doluyor; eskiden 245. günü bekliyordu.',
      ],
      en: [
        'A takeover is now a decision. The company you buy keeps running under its own name and color, and you choose: let it run, merge it into yours, or sell it off piece by piece. The card shows the daily profit and the cash of each path.',
        'Letting it keep its name costs nothing. Merging costs cash today and makes goods cheaper for good in all your stores in that city; the card tells you how many days it takes to pay back. A company you sell off pays you the same day and lowers your overhead. No rush: a company running under its own name can still be merged or sold later, from "Your companies" in the stock market.',
        'When you can afford to take over a rival, the agenda shows the name and the price. It used to mention this only after you passed the victory threshold.',
        'The company that replaces a rival you took over is now counted from the day the seat opens. The first seat emptied early now fills on day 200; it used to wait until day 245.',
      ],
      de: [
        'Eine Übernahme ist jetzt eine Entscheidung. Das gekaufte Unternehmen läuft unter eigenem Namen und in eigener Farbe weiter, und du wählst: weiterführen, eingliedern oder in Teilen verkaufen. Die Karte zeigt für jeden Weg den Tagesgewinn und das Geld.',
        'Unter eigenem Namen weiterführen kostet nichts. Eingliedern kostet heute Geld und macht Waren in allen deinen Läden dieser Stadt dauerhaft billiger; die Karte zeigt, nach wie vielen Tagen es sich amortisiert. Beim Verkauf in Teilen ist das Geld noch am selben Tag da, und deine Gemeinkosten sinken. Es eilt nicht: Ein weitergeführtes Unternehmen kannst du auch später noch in der Börse unter „Deine Unternehmen“ eingliedern oder verkaufen.',
        'Sobald dein Geld für die Übernahme eines Rivalen reicht, nennt die Agenda Namen und Preis. Bisher tat sie das erst, wenn du die Siegschwelle überschritten hattest.',
        'Das Unternehmen, das einen übernommenen Rivalen ersetzt, zählt jetzt ab dem Tag, an dem der Platz frei wird. Der erste früh frei gewordene Platz füllt sich an Tag 200, bisher erst an Tag 245.',
      ],
    },
  },
  {
    version: '1.23.0',
    date: '2026-12-22',
    notes: {
      tr: [
        'Zafere tek adım kala yol gösteriyor: değerin hedefi geçtiği hâlde biri önündeyse Gündem onu ve farkı yazıyor. Dokununca Borsa o şirketin satırında açılıyor.',
        'Hedefler paneli ne yapabileceğini de söylüyor: kasanda boşta duran para bu şirketin hisselerinin ne kadarına yetiyor, payın ne getirir. Önündekinin hissesini almak arayı kapatır; yarıyı geçersen şirket senin olur.',
        'Kurallar aynı: bu yol önceden de vardı, oyun söylemiyordu.',
      ],
      en: [
        'Guidance when victory is one step away: if your value is past the target but someone is still ahead of you, the agenda shows who and by how much. Tap it and the stock market opens at that company.',
        'The Goals panel also tells you what you can do: how much of that company\'s shares your idle cash covers and what a stake brings. Buying shares of the company ahead of you closes the gap; pass half and the company is yours.',
        'The rules are the same: this path was always there, the game just did not mention it.',
      ],
      de: [
        'Hilfe, wenn zum Sieg nur ein Schritt fehlt: Liegt dein Wert über dem Ziel, aber jemand ist noch vor dir, zeigt die Agenda, wer es ist und wie groß der Abstand ist. Ein Tipp darauf öffnet die Börse bei diesem Unternehmen.',
        'Das Fenster „Ziele“ sagt auch, was du tun kannst: für welchen Teil der Aktien dieses Unternehmens dein ungenutztes Bargeld reicht und was ein Anteil bringt. Aktien des Unternehmens vor dir zu kaufen schließt die Lücke; über der Hälfte gehört es dir.',
        'Die Regeln sind gleich: Diesen Weg gab es schon immer, das Spiel hat ihn nur nicht erwähnt.',
      ],
    },
  },
  {
    version: '1.22.0',
    date: '2026-12-22',
    notes: {
      tr: [
        'Santrallerin yeni müşterisi: şehrin evleri. Kendi binalarından ve rakiplerden artan gücü menzildeki evler alıyor, şebeke fiyatının %5 altından. Enerjiyle büyüyen şirket artık perakendeyle büyüyene yakın hızda kazanıyor.',
        'Evlerin talebi nüfusla sınırlı ve menzilleri örtüşen santraller aynı evleri paylaşıyor: yan yana santral dizmek pazarı büyütmüyor, yeni bir mahalleye ulaşmak büyütüyor. Yapı menüsünün tahmini, santralin paneli ve defteri evlere satışı ayrı yazıyor.',
        'Karanlık kış\'ın hedefi aynı: rakiplere satmak. Evlere satış kasana giriyor ama hedefe sayılmıyor.',
      ],
      en: [
        'A new customer for power plants: the city\'s homes. Homes in range buy the power your own buildings and rivals leave over, at 5% below the grid price. A company that grows on energy now wins at close to the pace of one that grows on retail.',
        'Homes\' demand is limited by population, and plants with overlapping ranges share the same homes: lining plants up side by side does not grow the market, reaching a new neighborhood does. The build menu\'s estimate, the plant\'s panel and its ledger list sales to homes separately.',
        'The goal of Dark Winter is the same: sell to rivals. Sales to homes go into your cash but do not count toward the goal.',
      ],
      de: [
        'Neue Kunden für Kraftwerke: die Haushalte der Stadt. Haushalte in Reichweite kaufen den Strom, den deine eigenen Gebäude und die Rivalen übrig lassen, 5\u00a0% unter dem Netzpreis. Ein Unternehmen, das mit Energie wächst, gewinnt jetzt fast so schnell wie eines, das mit Einzelhandel wächst.',
        'Der Bedarf der Haushalte ist durch die Einwohnerzahl begrenzt, und Kraftwerke mit überlappender Reichweite teilen sich dieselben Haushalte: Kraftwerke nebeneinander vergrößern den Markt nicht, ein neues Viertel schon. Die Schätzung im Baumenü, das Panel des Kraftwerks und seine Bilanz führen den Verkauf an Haushalte getrennt auf.',
        'Das Ziel von Dunkler Winter bleibt gleich: an Rivalen verkaufen. Verkäufe an Haushalte fließen in deine Kasse, zählen aber nicht zum Ziel.',
      ],
    },
  },
  {
    version: '1.21.0',
    date: '2026-12-21',
    notes: {
      tr: [
        'Geri alım artık değeri yakmıyor: hazineye çektiğin hisse şirket değerine ve hissenin fiyatına ödediğin bedelle giriyor. Baskına karşı savunma nakde mal oluyor, şirketin değerine değil; hazineden satınca bedel ortalama maliyetle düşüyor.',
        'Aynı kural rakipler için de geçerli: kendini savunan rakibin değeri de düşmüyor. Eski bir kayıtta önceden geri alınmış hisseler eskisi gibi sıfır sayılıyor; yeni geri alımlar bedeliyle giriyor.',
        'Geri alım artık hissenin fiyatını da düşürmüyor: şirket büyüdükçe kilit pahalılaşıyor. Kurtarma\'da boşa çalışan binaları yıkmadan yalnız geri alımla savunan yetişemiyor; önce yık, baskın büyürse halka arzla yatırımcı getir.',
      ],
      en: [
        'Buybacks no longer burn value: shares you move into treasury count toward company value and the share price at what you paid. Defending against a raid now costs cash, not company value; when you sell from treasury, the cost goes down at the average price.',
        'The same rule applies to rivals: a rival that defends itself no longer loses value either. In an older save, shares bought back earlier still count as zero; new buybacks count at their cost.',
        'Buybacks also no longer push your share price down, so locking control gets more expensive as the company grows. In Rescue, defending with buybacks alone without demolishing the idle buildings is no longer enough; demolish first, and bring in investors with a share issue if the raid grows.',
      ],
      de: [
        'Rückkäufe vernichten keinen Wert mehr: Aktien im Eigenbestand zählen mit dem bezahlten Preis zum Unternehmenswert und zum Aktienkurs. Die Abwehr eines Angriffs kostet jetzt Bargeld, nicht Unternehmenswert; verkaufst du aus dem Eigenbestand, sinkt der Buchwert zum Durchschnittspreis.',
        'Dieselbe Regel gilt für Rivalen: Ein Rivale, der sich verteidigt, verliert ebenfalls keinen Wert mehr. In einem älteren Spielstand zählen früher zurückgekaufte Aktien weiterhin als null; neue Rückkäufe zählen mit ihrem Preis.',
        'Rückkäufe drücken auch den Aktienkurs nicht mehr: Je größer das Unternehmen, desto teurer die Sperre. In Rettung reicht die Abwehr nur mit Rückkäufen nicht mehr, wenn die ungenutzten Gebäude stehen bleiben; reiß sie zuerst ab und hol bei einem wachsenden Angriff mit einer Kapitalerhöhung Investoren herein.',
      ],
    },
  },
  {
    version: '1.20.0',
    date: '2026-12-19',
    notes: {
      tr: [
        'Kampanyanın finali: altıncı bölüm, Üç şehrin holdingi. Başkentte büyüyen holding aynı gün liman kentine ve sanayi kentine açılıyor; sen sanayi kentinde sıfırdan başlıyorsun, limandaki şirketin yalnız kasası var. Hedef 650 gün içinde üç şehirde de zafer; hiçbir şehri kaybetmemek.',
        'Tek şehirde kalan kazanamıyor: şehirden şehre dönüp her birine talimat veren ve oynadığı şehri koruyan kazanıyor. Açılış ekranı uzaktaki iki şehri ayrı anlatıyor; sonuç ekranı kaç şehirde zafer olduğunu üç üzerinden yazıyor.',
        'Kampanyanın üç rozeti, üçü de Steam başarımı: Mirasçı (mirası alıp senaryoyu kazan), Bölümün ustası (bir bölümün bütün senaryolarını üç yıldızla bitir), Üç şehrin holdingi (finali kazan).',
        'Kampanyadan başlatılan senaryonun şehir kartı bölümü ve kampanyanın yıldızlarını da söylüyor. Senaryo editöründe yeni bölüm: Üçüncü şehir (holding).',
      ],
      en: [
        'The campaign finale: chapter six, Holding of Three Cities. The holding that grew in the capital opens in a port city and an industrial city on the same day; you start from scratch in the industrial city, and the company in the port has nothing but its cash. The goal is victory in all three cities within 650 days without losing any of them.',
        'Staying in one city does not win: you win by moving from city to city, giving each one orders and defending the city you play. The opening screen describes the two remote cities separately; the result screen counts the cities won out of three.',
        'Three campaign badges, each one a Steam achievement: Heir (take the legacy and win the scenario), Chapter master (finish every scenario of a chapter with three stars), Holding of three cities (win the finale).',
        'The city card of a scenario started from the campaign also names the chapter and the campaign\'s stars. A new section in the scenario editor: Third city (holding).',
      ],
      de: [
        'Das Finale der Kampagne: Kapitel sechs, Holding der drei Städte. Die in der Hauptstadt gewachsene Holding eröffnet am selben Tag in einer Hafenstadt und in einer Industriestadt; du beginnst in der Industriestadt bei null, und die Firma im Hafen hat nur ihre Kasse. Das Ziel ist der Sieg in allen drei Städten binnen 650 Tagen, ohne eine Stadt zu verlieren.',
        'Wer in einer Stadt bleibt, gewinnt nicht: Es gewinnt, wer von Stadt zu Stadt wechselt, jeder Anweisungen gibt und die gespielte Stadt verteidigt. Der Startbildschirm beschreibt die beiden entfernten Städte getrennt; der Ergebnisbildschirm zählt die gewonnenen Städte von drei.',
        'Drei Abzeichen der Kampagne, jedes eine Steam-Errungenschaft: Erbe (nimm das Erbe an und gewinne das Szenario), Meister des Kapitels (schließ jedes Szenario eines Kapitels mit drei Sternen ab), Holding der drei Städte (gewinne das Finale).',
        'Die Stadtkarte eines aus der Kampagne gestarteten Szenarios nennt auch das Kapitel und die Sterne der Kampagne. Neu im Szenario-Editor: Dritte Stadt (Holding).',
      ],
    },
  },
  {
    version: '1.19.0',
    date: '2026-12-19',
    notes: {
      tr: [
        'Taşınan miras: kampanyadan başlatılan senaryonun açılış ekranı, kampanyada önceki senaryoyu kazandıysan bir miras sunuyor. Yıldız başına açılış kasanın %5\'i (üç yıldızda %15); bedeli şehrin en değerli rakibinin husumeti: seni tanıyor, fiyat savaşı açabilir, ihalede inadına artırabilir, lobide karşına çıkabilir.',
        'Miras isteğe bağlı: "Mirası al" düğmesiyle alınıyor, almazsan senaryo eskisi gibi başlıyor. Teklif yalnız açılış ekranında; senaryo başlayınca kalkıyor.',
        'Kentsel dönüşümde miras yok: orada husumetli rakip dönüşüm ihalelerini inadına kapıyor ve bedel kazanmayı kapatıyordu. Öteki on dört senaryoda mirasla da, mirassız da tavsiyeye uyan kazanıyor, el sürmeyen kaybediyor.',
      ],
      en: [
        'Carried legacy: when you have won the previous scenario of the campaign, a scenario started from the campaign offers a legacy on its opening screen. Each star is worth 5% of your starting cash (15% for three stars); the price is the hostility of the city\'s most valuable rival: it knows you and may open a price war, outbid you out of spite and lobby against you.',
        'The legacy is optional: take it with "Take the legacy", or leave it and the scenario starts as before. The offer is only on the opening screen and is gone once the scenario starts.',
        'Urban Renewal offers no legacy: there the hostile rival snatches the renewal auctions out of spite, so the price would close off the win. In the other fourteen scenarios, following the advice wins with or without the legacy, and standing still loses.',
      ],
      de: [
        'Mitgebrachtes Erbe: Hast du das vorherige Szenario der Kampagne gewonnen, bietet ein aus der Kampagne gestartetes Szenario auf dem Startbildschirm ein Erbe an. Jeder Stern bringt 5 % deiner Startkasse (15 % bei drei Sternen); der Preis ist die Feindschaft des wertvollsten Rivalen der Stadt: Er kennt dich und kann einen Preiskrieg beginnen, bei Auktionen aus Trotz überbieten und gegen dich lobbyieren.',
        'Das Erbe ist freiwillig: Mit „Erbe annehmen“ nimmst du es an, sonst beginnt das Szenario wie bisher. Das Angebot gibt es nur auf dem Startbildschirm; mit dem Start des Szenarios verfällt es.',
        'Stadterneuerung bietet kein Erbe: Dort schnappt dir der feindselige Rivale die Erneuerungsauktionen aus Trotz weg, und der Preis würde den Sieg verbauen. In den übrigen vierzehn Szenarien gewinnt, wer dem Rat folgt, mit oder ohne Erbe, und wer nichts tut, verliert.',
      ],
    },
  },
  {
    version: '1.18.0',
    date: '2026-12-18',
    notes: {
      tr: [
        'Kampanyanın hikâyesi: kampanyadan başlatılan senaryonun açılış ekranı kısa bir anlatıyla başlıyor. Bölümün ilk senaryosunda bölümün girişi, her senaryoda kendi hikâyesi; Nova Holding, Meridyen Grup ve Firuze Grup bölümden bölüme seni izliyor.',
        'Açılış ekranı önceki senaryonun sonucunu hatırlıyor: üç yıldızla mı kapattın, kazanıp yıldız mı bıraktın, yoksa henüz kazanmadın mı. Senaryoları istediğin sırayla oynayabildiğin için anlatı sonuçtan bağımsız; değişen yalnız bu cümle.',
        'Sonuç ekranında senaryonun kapanışı (kazanınca ve kaybedince ayrı) ve yeni açılan bölümün girişi; son bölüm de bitince kampanyanın son sözü. Senaryo listesinden başlatılan oyunda hikâye yok.',
      ],
      en: [
        'The campaign has a story: a scenario started from the campaign opens with a short narrative. The first scenario of a chapter opens with the chapter\'s prologue, and every scenario has its own story; Nova Holding, Meridyen Grup and Firuze Grup follow you from chapter to chapter.',
        'The opening screen remembers how the previous scenario went: closed with three stars, won with stars left behind, or not won yet. Because you can play scenarios in any order, the narrative does not depend on results; only this line changes.',
        'The result screen closes the scenario (differently for a win and a loss) and introduces a newly opened chapter; finishing the last chapter brings the campaign\'s final word. Games started from the scenario list have no story.',
      ],
      de: [
        'Die Kampagne hat eine Geschichte: Ein aus der Kampagne gestartetes Szenario beginnt mit einer kurzen Erzählung. Das erste Szenario eines Kapitels beginnt mit dem Prolog des Kapitels, und jedes Szenario hat seine eigene Geschichte; Nova Holding, Meridyen Grup und Firuze Grup begleiten dich von Kapitel zu Kapitel.',
        'Der Eröffnungsbildschirm erinnert sich an das vorige Szenario: mit drei Sternen abgeschlossen, gewonnen mit liegen gelassenen Sternen oder noch nicht gewonnen. Weil du die Szenarien in beliebiger Reihenfolge spielen kannst, hängt die Erzählung nicht von Ergebnissen ab; nur dieser Satz ändert sich.',
        'Der Ergebnisbildschirm schließt das Szenario ab (unterschiedlich bei Sieg und Niederlage) und stellt ein neu geöffnetes Kapitel vor; nach dem letzten Kapitel hat die Kampagne das letzte Wort. Aus der Szenarioliste gestartete Spiele haben keine Geschichte.',
      ],
    },
  },
  {
    version: '1.17.0',
    date: '2026-12-18',
    notes: {
      tr: [
        'Yeni oyun türü: Kampanya. On altı senaryo beş bölümde, şehirden şehre: kurtarma ve kriz, zincir ve rekabet, şehrin yapısı, ticaret ve turizm, sağlık ve holding.',
        'Bir bölümün senaryoları istediğin sırayla oynanıyor; sonraki bölüm bu bölümde toplanan yıldızla açılıyor (her senaryodan ortalama bir yıldız). Takıldığın senaryoyu atlayıp öbüründe üç yıldızla geçebilirsin.',
        'İlerleme senaryoların en iyi sonuçlarından: senaryo listesinde kazandığın yıldızlar kampanyada da sayılıyor. Sonuç ekranı açılan bölümü ve sıradaki senaryoyu gösteriyor; kampanyadan başlatılan senaryodan dönünce kampanyaya düşüyorsun.',
      ],
      en: [
        'A new way to play: Campaign. Sixteen scenarios in five chapters, from city to city: rescue and crisis, chains and rivals, building the city, trade and tourism, health and holding.',
        'Play a chapter\'s scenarios in any order; the next chapter opens with the stars collected in this one (one star per scenario on average). Stuck on a scenario? Skip it and earn three stars in another.',
        'Progress comes from your best scenario results: stars you earned in the scenario list count in the campaign too. The result screen shows a newly opened chapter and the next scenario; a scenario started from the campaign returns you to the campaign.',
      ],
      de: [
        'Eine neue Spielart: Kampagne. Sechzehn Szenarien in fünf Kapiteln, von Stadt zu Stadt: Rettung und Krise, Ketten und Rivalen, die Stadt bauen, Handel und Tourismus, Gesundheit und Holding.',
        'Die Szenarien eines Kapitels spielst du in beliebiger Reihenfolge; das nächste Kapitel öffnet sich mit den Sternen aus diesem (im Schnitt ein Stern pro Szenario). Hängst du an einem Szenario fest, überspring es und hol in einem anderen drei Sterne.',
        'Der Fortschritt kommt aus deinen besten Szenarioergebnissen: Sterne aus der Szenarioliste zählen auch in der Kampagne. Der Ergebnisbildschirm zeigt ein neu geöffnetes Kapitel und das nächste Szenario; ein aus der Kampagne gestartetes Szenario führt dich zur Kampagne zurück.',
      ],
    },
  },
  {
    version: '1.16.0',
    date: '2026-12-18',
    notes: {
      tr: [
        'Yapı menüsünün tahmini daha dürüst: yeni mağaza açılınca bölgenin boş talebi daralıyor ve fiyat düşüyor; tahmin artık açılıştan sonraki fiyatı gösteriyor. Boş bölgedeki ilk mağaza ve ilk hastane eskisi kadar parlak görünmüyor.',
        'Yeni şubenin kendi şubelerine etkisi: tahmin, yeni mağazanın önce bölgenin karşılanmayan talebini doldurduğunu, sonra aynı türdeki şubelerinden müşteri aldığını ve onların fiyatını da düşürdüğünü hesaba katıyor.',
        'Senaryolar yeni tahmine göre ayarlandı: Zincir ustası\'nda üç yıldız 80 gün (90), Konsorsiyuma karşı\'da 370 gün (380), iki yıldız 430 gün (420); Kahve yolu\'nda iki yıldız 270 gün (260); Kentsel dönüşüm 7,5 M ₺ nakitle başlıyor (7 M ₺).',
      ],
      en: [
        'The build menu\'s estimate is more honest: a new store fills part of the district\'s unmet demand, which lowers its price, and the estimate now shows the price after opening. The first store in an empty district and the first hospital no longer look as bright as before.',
        'A new branch\'s effect on your own branches: the estimate accounts for the new store filling the district\'s unmet demand first, then taking customers from your stores of the same kind and lowering their prices too.',
        'Scenarios are tuned to the new estimate: three stars in Chain Master need 80 days (90) and in Against the Consortium 370 days (380), with two stars at 430 days (420); two stars in The Coffee Road need 270 days (260); Urban Renewal starts with 7.5 M (7 M).',
      ],
      de: [
        'Die Schätzung im Baumenü ist ehrlicher: Ein neues Geschäft füllt einen Teil der offenen Nachfrage im Bezirk, dadurch sinkt sein Preis, und die Schätzung zeigt jetzt den Preis nach der Eröffnung. Das erste Geschäft in einem leeren Bezirk und das erste Krankenhaus wirken nicht mehr so glänzend wie früher.',
        'Wirkung einer neuen Filiale auf deine eigenen Filialen: Die Schätzung berücksichtigt, dass das neue Geschäft zuerst die offene Nachfrage des Bezirks deckt, dann Kunden von deinen Geschäften derselben Art abzieht und auch deren Preise senkt.',
        'Die Szenarien sind auf die neue Schätzung abgestimmt: Drei Sterne verlangen in Meister der Kette 80 Tage (90) und in Gegen das Konsortium 370 Tage (380), zwei Sterne dort 430 Tage (420); zwei Sterne in Die Kaffeestraße 270 Tage (260); Stadterneuerung beginnt mit 7,5 Mio. (7 Mio.).',
      ],
    },
  },
  {
    version: '1.15.0',
    date: '2026-12-18',
    notes: {
      tr: [
        'İki yeni senaryo, sağlıkla. Salgın kapıda: şehrin tek hastanesi senin, salgın üç hafta sonra geliyor. Mahalle klinikleri: büyük şehirde üç klinikle ağı kur. Senaryo sayısı on altı.',
        'Yeni hedef türü: bakılan hasta. Klinik ve hastanelerinin her gün muayene ve tedavi ettiği hastalar sayılıyor; hedef panelinde klinikler, hastaneler, dünkü hasta, şehrin bakımı ve salgın.',
        'İki yeni rozet ve Steam başarımı: Şifa yurdu (bir koşuda 200.000 hasta) ve Salgında ayakta (şehrin hastalarının ortalama en az %75\'ine bakılarak atlatılan salgın).',
        'Senaryo paketlerinde hasta hedefi de seçilebiliyor.',
      ],
      en: [
        'Two new health scenarios. Epidemic at the Gates: the city\'s only hospital is yours and an epidemic arrives in three weeks. Neighbourhood Clinics: build a network from three clinics in a large city. There are now sixteen scenarios.',
        'A new goal type: patients cared for. Every patient your clinics and hospitals examine and treat each day counts; the goal panel shows your clinics, hospitals, yesterday\'s patients, the city\'s care and the epidemic.',
        'Two new badges and Steam achievements: House of healing (200,000 patients in one run) and Standing through the epidemic (get through an epidemic with the city caring for at least 75% of its patients on average).',
        'Scenario packs can now use the patient goal.',
      ],
      de: [
        'Zwei neue Gesundheitsszenarien. Epidemie vor den Toren: Das einzige Krankenhaus der Stadt gehört dir, und in drei Wochen kommt eine Epidemie. Kliniken im Viertel: Bau in einer großen Stadt aus drei Kliniken ein Netz auf. Jetzt gibt es sechzehn Szenarien.',
        'Eine neue Zielart: versorgte Patienten. Es zählt jeder Patient, den deine Kliniken und Krankenhäuser täglich untersuchen und behandeln; das Zielpanel zeigt Kliniken, Krankenhäuser, die Patienten von gestern, die Versorgung der Stadt und die Epidemie.',
        'Zwei neue Abzeichen und Steam-Errungenschaften: Haus der Heilung (200.000 Patienten in einer Partie) und Durch die Epidemie (eine Epidemie überstehen, in der die Stadt im Schnitt mindestens 75\u00a0% ihrer Patienten versorgt).',
        'Szenariopakete können jetzt auch das Patientenziel verwenden.',
      ],
    },
  },
  {
    version: '1.14.0',
    date: '2026-12-18',
    notes: {
      tr: [
        'Yeni kriz: Salgın. Bir ay önceden haber veriyor; sürerken hasta sayısı %50 artıyor, yeme-içme ve perakende düşüyor. Krizlerin dörtte biri kadarı salgın; öbür krizlerin takvimi değişmedi.',
        'Şehrin sağlığı: salgında lokantaların ve mağazaların kaybı bakım görmeyen hasta payıyla derinleşiyor. Hastanesi ve kliniği olan şehir salgını daha az hissediyor; gündem salgında bakım gören hastaların payını gösteriyor.',
        'Meclisin salgın önergesi: salgın sürerken açılan oturuma sağlık için üçüncü bir önerge geliyor. Hastaların çoğu bakım görüyorsa salgın kârına %8 vergi, görmüyorsa sağlığa %6 teşvik; meclis kendiliğinden biraz lehte.',
        'Senaryo paketlerinde kriz olarak salgın da seçilebiliyor.',
        'Liman kentinde yaz\'da üç yıldız 88 gün (90 yerine).',
      ],
      en: [
        'A new crisis: Epidemic. It is announced a month ahead; while it lasts, patient numbers rise 50% and dining and retail fall. About a quarter of crises are epidemics; the timing of the other crises is unchanged.',
        'City health: during an epidemic, the losses of restaurants and shops grow with the share of patients who go untreated. A city with hospitals and clinics feels the epidemic less, and the agenda shows the share of patients being cared for.',
        'The council\'s epidemic motion: a council session that opens during an epidemic gets a third motion on health. If most patients are being treated, it proposes an 8% levy on epidemic profits; if not, a 6% subsidy for health. The council leans slightly in favour on its own.',
        'Scenario packs can now choose the epidemic as their crisis.',
        'Summer in the Port City needs 88 days for three stars (instead of 90).',
      ],
      de: [
        'Eine neue Krise: Epidemie. Sie wird einen Monat vorher angekündigt; solange sie dauert, steigen die Patientenzahlen um 50\u00a0% und Gastronomie und Einzelhandel brechen ein. Etwa jede vierte Krise ist eine Epidemie; der Zeitplan der übrigen Krisen bleibt unverändert.',
        'Die Gesundheit der Stadt: Während einer Epidemie wachsen die Verluste von Restaurants und Geschäften mit dem Anteil unversorgter Patienten. Eine Stadt mit Krankenhäusern und Kliniken spürt die Epidemie weniger, und die Agenda zeigt den Anteil versorgter Patienten.',
        'Der Epidemie-Antrag des Stadtrats: Eine Ratssitzung, die während einer Epidemie beginnt, erhält einen dritten Antrag zur Gesundheit. Werden die meisten Patienten versorgt, schlägt der Rat eine Abgabe von 8\u00a0% auf Epidemiegewinne vor, sonst eine Förderung von 6\u00a0% für die Gesundheit. Der Rat ist von sich aus leicht dafür.',
        'Szenariopakete können jetzt auch die Epidemie als Krise wählen.',
        'Sommer in der Hafenstadt verlangt für drei Sterne 88 Tage (statt 90).',
      ],
    },
  },
  {
    version: '1.13.0',
    date: '2026-12-17',
    notes: {
      tr: [
        'Sağlık yeni bir kategori: Sağlık Kliniği hizmetten sağlığa taşındı ve muayene yapıyor. Şehrin sağlık harcamasının çoğu tedavi; onu yalnız yeni Hastane yapıyor. Eski kayıtta klinikler kendiliğinden sağlığa geçiyor.',
        'Hastane 20 M ₺ şirket değerinde açılıyor (3,6 M ₺, günde 600 hasta). Muayene de tedavi de yapıyor; hastası iki bölge öteden de geliyor. Merkez, Çarşı, Lüks Konut, Orta Gelir Konut, Üniversite ve Turizm bölgelerinde kuruluyor.',
        'Zafere yeni yol: Sağlık. Kârının en az %10\'u klinik ve hastanelerinden gelen şirket sağlık yolundan kazanıyor; birkaç klinik yetmiyor, yol hastaneyle.',
        'Hizmetin talebi küçüldü (klinik artık sağlıkta). Hekim CEO\'nun kalite primi ve Sağlık Kampanyası olayı artık sağlığa da işliyor.',
        'Hastaneyi yalnız sen kuruyorsun; rakipler klinikle yarışıyor. Kliniğin otomatik fiyatı yalnız muayenenin karşılanmayan talebine bakıyor: şehirde hastane yokken tedavinin boş talebi kliniği pahalılaştırmıyor.',
        'Senaryolar yeni ekonomiye göre ayarlandı: Kurtarma\'da baskıncının payı %27 (%30 yerine), Konsorsiyuma karşı 500 gün (550), Zincir ustası\'nda iki yıldız 120 gün (150), Şehrin sponsoru 5,4 M ₺ nakitle (5 M ₺), Karanlık kış 1,5 M ₺ nakitle (1,4 M ₺) ve yıldızlar 170 ve 155 gün (155 ve 140), Kentsel dönüşüm 7 M ₺ nakitle (6 M ₺), Kahve yolu 950 B ₺ hedefle (1 M ₺) ve üç yıldız 195 gün (200), Başkentte fuar 27.000 gecelemeyle (30.000).',
      ],
      en: [
        'Health is a new category: the Health Clinic moved from services to health and does check-ups. Most of what the city spends on health is treatment, and only the new Hospital provides it. In older saves, clinics move to health automatically.',
        'The Hospital unlocks at a company value of 20 M (3.6 M, 600 patients a day). It does both check-ups and treatment, and patients come from up to two districts away. It can be built in Downtown, the Bazaar, Luxury Homes, Mid-Income Homes, the Campus and the Tourist Quarter.',
        'A new path to victory: Health. A company that makes at least 10% of its profit from clinics and hospitals wins on the health path; a few clinics are not enough, the path runs through hospitals.',
        'Demand for services is smaller (the clinic is now in health). The Physician CEO\'s quality bonus and the Health Campaign event now apply to health as well.',
        'Only you can build Hospitals; rivals compete with clinics. A clinic\'s automatic price now looks only at unmet demand for check-ups, so while the city has no hospital, untreated patients no longer push clinic prices up.',
        'Scenarios are tuned to the new economy: in Rescue the raider holds 27% (instead of 30%), Against the Consortium lasts 500 days (550), Chain Master\'s two stars need 120 days (150), City Sponsor starts with 5.4 M (5 M), Dark Winter starts with 1.5 M (1.4 M) and its stars need 170 and 155 days (155 and 140), Urban Renewal starts with 7 M (6 M), The Coffee Road\'s target is 950,000 (1 M) with three stars at 195 days (200), and Trade Fair in the Capital needs 27,000 nights (30,000).',
      ],
      de: [
        'Gesundheit ist eine neue Kategorie: Die Gesundheitsklinik ist von den Dienstleistungen zur Gesundheit gewechselt und macht Untersuchungen. Den größten Teil ihrer Gesundheitsausgaben gibt die Stadt für Behandlungen aus, und die bietet nur das neue Krankenhaus. In älteren Spielständen wechseln Kliniken von selbst zur Gesundheit.',
        'Das Krankenhaus wird ab einem Unternehmenswert von 20 Mio. freigeschaltet (3,6 Mio., 600 Patienten am Tag). Es macht Untersuchungen und Behandlungen, und Patienten kommen aus bis zu zwei Vierteln Entfernung. Es kann in der Innenstadt, im Basar, im Villenviertel, im Wohnviertel, auf dem Campus und im Touristenviertel gebaut werden.',
        'Ein neuer Weg zum Sieg: Gesundheit. Ein Unternehmen, das mindestens 10 % seines Gewinns mit Kliniken und Krankenhäusern macht, gewinnt auf dem Gesundheitsweg; ein paar Kliniken reichen nicht, der Weg führt über Krankenhäuser.',
        'Die Nachfrage nach Dienstleistungen ist kleiner (die Klinik gehört jetzt zur Gesundheit). Der Qualitätsbonus der Ärztin als CEO und das Ereignis Gesundheitskampagne gelten jetzt auch für die Gesundheit.',
        'Krankenhäuser baust nur du; die Rivalen konkurrieren mit Kliniken. Der automatische Preis einer Klinik richtet sich jetzt nur nach der ungedeckten Nachfrage nach Untersuchungen: Solange die Stadt kein Krankenhaus hat, treiben unbehandelte Patienten den Klinikpreis nicht mehr nach oben.',
        'Die Szenarien sind auf die neue Wirtschaft abgestimmt: In Rettung hält der Angreifer 27 % (statt 30 %), Gegen das Konsortium dauert 500 Tage (550), Meister der Kette verlangt für zwei Sterne 120 Tage (150), Stadtsponsor beginnt mit 5,4 Mio. (5 Mio.), Dunkler Winter beginnt mit 1,5 Mio. (1,4 Mio.) und verlangt für die Sterne 170 und 155 Tage (155 und 140), Stadterneuerung beginnt mit 7 Mio. (6 Mio.), Die Kaffeestraße hat das Ziel 950.000 (1 Mio.) und drei Sterne bei 195 Tagen (200), und Messe in der Hauptstadt verlangt 27.000 Übernachtungen (30.000).',
      ],
    },
  },
  {
    version: '1.12.0',
    date: '2026-12-17',
    notes: {
      tr: [
        'Rezidansın zengin kiracısı var: Lüks Konut, Teknopark, Merkez ve Turizm bölgelerinde kiracı rezidansa prim ödüyor. Lüks Konut\'ta bir rezidans günde 2.689 yerine 3.653 ₺ kazandırıyor ve 171 yerine 126 günde dönüyor; parsel başına apartmanın iki katından fazla. Zengin kiracının sayısı bölge başına sınırlı: aynı bölgedeki ikinci rezidans primi birincisiyle paylaşıyor. Apartmanın, konut sitesinin ve ofislerin kirası aynı.',
        'Sanayi kentinin zafer eşiği 1,1 yerine 1,06 katı: lüks kiradan pek yararlanmayan şehir öbür türlerin hızında kalıyor.',
      ],
      en: [
        'Residence Towers now have wealthy tenants: in Luxury Homes, Tech Park, Downtown and the Tourist Quarter, tenants pay a premium for them. In Luxury Homes a Residence Tower earns 3,653 a day instead of 2,689 and pays back in 126 days instead of 171, more than twice an Apartment Building per plot. Each district has only so many wealthy tenants: a second Residence Tower there shares the premium with the first. Apartment Buildings, Housing Estates and offices rent as before.',
        'The industrial city\'s victory threshold is now 1.06× instead of 1.1×, so a city with few wealthy tenants keeps pace with the other city types.',
      ],
      de: [
        'Wohntürme haben jetzt wohlhabende Mieter: Im Villenviertel, im Technologiepark, in der Innenstadt und im Touristenviertel zahlen Mieter für sie einen Aufschlag. Im Villenviertel bringt ein Wohnturm 3.653 statt 2.689 am Tag und amortisiert sich in 126 statt 171 Tagen, mehr als doppelt so viel wie ein Mehrfamilienhaus pro Grundstück. Jedes Viertel hat nur begrenzt wohlhabende Mieter: Ein zweiter Wohnturm dort teilt sich den Aufschlag mit dem ersten. Mehrfamilienhäuser, Wohnsiedlungen und Büros kosten so viel Miete wie bisher.',
        'Die Siegschwelle der Industriestadt liegt jetzt bei ×1,06 statt ×1,1: Eine Stadt mit wenigen wohlhabenden Mietern hält mit den anderen Stadttypen Schritt.',
      ],
    },
  },
  {
    version: '1.11.0',
    date: '2026-12-17',
    notes: {
      tr: [
        'Ar-Ge merkezi ve pazarlama ofisi artık dolu mağazada da kazandırıyor: müşteri geri çeviren mağaza, bölge doymuş ya da kalabalık olsa da kalitesini ve markasını fiyata çeviriyor. Dört mağazalı bir kategoride Ar-Ge merkezi 635 yerine 284 günde, pazarlama ofisi 1.179 yerine 198 günde dönüyor (sekiz mağazada 109 ve 72). Kapasitesi boş mağazanın ve Ar-Ge\'si, pazarlaması olmayan şirketin fiyatı aynı.',
        'Yapı menüsü Ar-Ge merkezini ve pazarlama ofisini de depo gibi katkısıyla sıralıyor: tahmini öbür seçenekleri geçtiği yerde "bu parsel için en iyi".',
      ],
      en: [
        'R&D Centers and Marketing Offices now pay off at full stores too: a store that turns customers away turns its quality and brand into price, even in a saturated or crowded district. With four stores in a category, an R&D Center pays back in 284 days instead of 635 and a Marketing Office in 198 instead of 1,179 (109 and 72 with eight). Stores with spare capacity, and companies without R&D or marketing, price as before.',
        'The build menu now ranks the R&D Center and the Marketing Office by their contribution, like the warehouse: where the estimate beats the other options, it is “best for this plot”.',
      ],
      de: [
        'F&E-Zentren und Marketingbüros lohnen sich jetzt auch bei vollen Läden: Ein Laden, der Kunden abweisen muss, macht seine Qualität und Marke zu Preis, auch in einem gesättigten oder vollen Viertel. Mit vier Läden in einer Kategorie amortisiert sich ein F&E-Zentrum in 284 statt 635 Tagen und ein Marketingbüro in 198 statt 1.179 (mit acht in 109 und 72). Läden mit freier Kapazität und Unternehmen ohne F&E oder Marketing verkaufen zum gleichen Preis wie bisher.',
        'Das Baumenü ordnet F&E-Zentrum und Marketingbüro jetzt wie das Lager nach ihrem Beitrag ein: Wo die Schätzung die übrigen Optionen übertrifft, sind sie „ideal für dieses Grundstück“.',
      ],
    },
  },
  {
    version: '1.10.0',
    date: '2026-12-16',
    notes: {
      tr: [
        'Ayakkabı zinciri artık kâr ediyor: deri 27 ₺ (önce 25), ayakkabının raf maliyeti 5,5 ₺ (önce 7,5). Zincir kurmayan için ayakkabının maliyeti aynı; tabakhanenin katma değeri dokuma fabrikasınınkine eşit. İki ayakkabı dükkânı olan şirkette tabakhane eskiden 323, şimdi 195 günde dönüyor.',
      ],
      en: [
        'The footwear chain now pays: leather costs 27 (was 25) and footwear’s retail cost is 5.5 (was 7.5). Footwear costs the same if you have no chain; the tannery now adds as much value as the textile mill. With two shoe shops, a tannery pays back in 195 days instead of 323.',
      ],
      de: [
        'Die Schuhkette lohnt sich jetzt: Leder kostet 27 (vorher 25), die Verkaufskosten für Schuhe 5,5 (vorher 7,5). Ohne eigene Kette kosten Schuhe gleich viel; die Gerberei schafft jetzt so viel Wert wie die Textilfabrik. Mit zwei Schuhläden amortisiert sich eine Gerberei in 195 statt 323 Tagen.',
      ],
    },
  },
  {
    version: '1.9.0',
    date: '2026-12-16',
    notes: {
      tr: [
        'Yapı menüsü depoyu da öneriyor: depo menzilindeki kendi mağazalarının dağıtım maliyetini düşürüyor ve çoğu zaman bölgenin en iyi mağazası kadar kazandırıyor. Katkısı bölgenin en iyi seçiminden büyükse "bu parsel için en iyi" depo.',
      ],
      en: [
        'The build menu now suggests the warehouse too: it cuts the distribution cost of your own stores in its range and often earns as much as the best store in the district. When its contribution beats the district’s other options, the warehouse is “best for this plot”.',
      ],
      de: [
        'Das Baumenü schlägt jetzt auch das Lager vor: Es senkt die Vertriebskosten deiner eigenen Läden in seiner Reichweite und bringt oft so viel wie der beste Laden im Viertel. Ist sein Beitrag größer als die übrigen Optionen, ist das Lager „ideal für dieses Grundstück“.',
      ],
    },
  },
  {
    version: '1.8.1',
    date: '2026-12-06',
    notes: {
      tr: [
        'Yapı menüsünün "bu parsel için en iyi" önerisi artık imara bakıyor: seçili bölgeye kurulamayan bina (ör. sanayi bölgesinde otel) önerilmiyor, kartında nedeni yazıyor ve listenin sonuna düşüyor.',
      ],
      en: [
        'The build menu’s “best for this plot” now checks zoning: a building that can’t go in the selected district (such as a hotel in an industrial district) is no longer suggested, its card says why, and it moves to the end of the list.',
      ],
      de: [
        'Der Vorschlag „ideal für dieses Grundstück“ im Baumenü beachtet jetzt die Bebauung: Ein Gebäude, das im gewählten Viertel nicht erlaubt ist (etwa ein Hotel im Industrieviertel), wird nicht mehr vorgeschlagen, seine Karte nennt den Grund und es rückt ans Ende der Liste.',
      ],
    },
  },
  {
    version: '1.8.0',
    date: '2026-12-06',
    notes: {
      tr: [
        'İki yeni senaryo, turizmle: Liman kentinde yaz (sezon bir ay sonra açılıyor, elinde bir butik otel) ve Başkentte fuar (sonbaharda uluslararası fuar, elinde şehrin büyük oteli). Senaryo sayısı on dört.',
        'Yeni hedef türü, geceleme: otellerinin her gece dolu odası. Ciro değil; ucuz oda daha çok misafir getirir. Hedef paneli otellerini, dün geceki gecelemeyi ve senaryonun içindeki festivali ya da fuarı gösteriyor.',
        'İki yeni rozet ve Steam başarımı: Otelci (bir koşuda 25.000 geceleme) ve Kapalı gişe (bir şehirdeki en az üç otelinin hepsi aynı gece tam dolu).',
        'Senaryo editöründe geceleme hedefi ve devralınan otel; bir paket en çok 16 senaryo alıyor.',
      ],
      en: [
        'Two new scenarios about tourism: Summer in the Port City (the season opens in a month, you own a boutique hotel) and Trade Fair in the Capital (an international fair in autumn, you own the city’s grand hotel). There are now fourteen scenarios.',
        'A new goal type, guest nights: every occupied room in your hotels, every night. Not revenue; cheaper rooms bring more guests. The goal panel shows your hotels, last night’s guest nights and the festival or fair within the scenario.',
        'Two new badges and Steam achievements: Hotelier (25,000 guest nights in one run) and Full house (at least three of your hotels in one city fully booked on the same night).',
        'The scenario editor has the guest-night goal and inherited hotels; a pack holds up to 16 scenarios.',
      ],
      de: [
        'Zwei neue Szenarien zum Tourismus: Sommer in der Hafenstadt (die Saison beginnt in einem Monat, dir gehört ein Boutique-Hotel) und Messe in der Hauptstadt (eine internationale Messe im Herbst, dir gehört das Grandhotel der Stadt). Jetzt gibt es vierzehn Szenarien.',
        'Ein neuer Zieltyp, Übernachtungen: jedes belegte Zimmer deiner Hotels, jede Nacht. Nicht der Umsatz; günstige Zimmer bringen mehr Gäste. Das Zielpanel zeigt deine Hotels, die Übernachtungen der letzten Nacht und das Fest oder die Messe im Szenario.',
        'Zwei neue Abzeichen und Steam-Errungenschaften: Hotelier (25.000 Übernachtungen in einer Partie) und Ausgebucht (mindestens drei deiner Hotels in einer Stadt in derselben Nacht ausgebucht).',
        'Der Szenario-Editor kennt das Übernachtungsziel und übernommene Hotels; ein Paket fasst bis zu 16 Szenarien.',
      ],
    },
  },
  {
    version: '1.7.0',
    date: '2026-12-06',
    notes: {
      tr: [
        'Turistin şehri: otelin misafirleri bulunduğu bölgede yiyor, alışveriş yapıyor. Yeme-içme, perakende ve hizmet talebi artıyor; bölgenin bütün mağazaları (rakipler de) paylaşıyor. Otelin masası dün geceki misafirleri ve harcamalarını gösteriyor.',
        'Turizmin takvimi: her yaz festival, her sonbahar fuar, bazı yazlar kayıp sezon. Şehrin türüne göre; olay başlarken haber geliyor, sürerken otelin masasında görünüyor.',
        'Rakip oteli: sen otel açınca rakipler de birer otel kuruyor ve şehrin ziyaretçisini paylaşıyor.',
        'Meclis şehirde otel varsa konaklamaya da vergi ya da teşvik önerebiliyor.',
      ],
      en: [
        "The tourist's city: hotel guests eat and shop in the hotel's district. Dining, retail and services demand rises there, shared by all the district's stores, rivals' included. The hotel's desk shows last night's guests and their spending.",
        'The tourism calendar: a festival every summer, a trade fair every autumn, a lost season in some summers. It depends on the city type; news arrives as an event starts and the hotel desk shows it while it runs.',
        'Rival hotels: once you open a hotel, rivals open one each and share the city\'s visitors.',
        'With a hotel in the city, the council can also propose a tax or a subsidy on lodging.',
      ],
      de: [
        'Die Stadt der Touristen: Hotelgäste essen und kaufen im Viertel des Hotels ein. Die Nachfrage nach Gastronomie, Einzelhandel und Dienstleistungen steigt dort und alle Läden im Viertel teilen sie sich, auch die der Rivalen. Das Hotelpult zeigt die Gäste der letzten Nacht und ihre Ausgaben.',
        'Der Tourismuskalender: jeden Sommer ein Fest, jeden Herbst eine Messe, in manchen Sommern eine verlorene Saison. Je nach Stadttyp; zu Beginn kommt eine Nachricht, solange es läuft, zeigt es das Hotelpult.',
        'Rivalisierende Hotels: Sobald du ein Hotel eröffnest, eröffnen die Rivalen je eines und teilen sich die Besucher der Stadt.',
        'Gibt es ein Hotel in der Stadt, kann der Stadtrat auch eine Steuer oder Förderung für die Beherbergung vorschlagen.',
      ],
    },
  },
  {
    version: '1.6.0',
    date: '2026-12-06',
    notes: {
      tr: [
        'Turizm ve konaklama: iki yeni bina, Butik Otel (10 M ₺ şirket değerinde açılıyor) ve Büyük Otel (25 M ₺). Merkez, turizm ve liman bölgelerine kuruluyor.',
        'Otelin doluluğu her gün ziyaretçiye bağlı: şehrin türü (liman yazın, başkent yıl boyu), mevsim, hava ve yakındaki sinema, restoran, kafe, büyük mağaza ve spor salonları. Şehre açılan her otel ziyaretçiyi paylaşır; şehir doldukça turizm büyür.',
        'Otelin masasında oda fiyatı: yazın ve açık havada pahalı, kışın ucuz oda kazandırır. Masa talebin nereden geldiğini ve her fiyatın bugünkü cirosunu gösteriyor.',
        'Şirketin yolunda yeni kaynak: turizm. Otellerin kârın %6\'sını geçerse zaferin yolu "Turizm".',
      ],
      en: [
        'Tourism and lodging: two new buildings, the Boutique Hotel (unlocks at a company value of 10 M) and the Grand Hotel (25 M). They go in the centre, tourism and port districts.',
        "A hotel's occupancy follows its visitors every day: the city's type (a port in summer, a capital all year), the season, the weather and the cinemas, restaurants, cafés, department stores and gyms nearby. Every new hotel in the city shares the visitors; as the city fills up, tourism grows.",
        "Room rates on the hotel's desk: dear rooms pay in summer and fair weather, cheap ones in winter. The desk shows where demand comes from and today's takings at each rate.",
        'A new source on your company\'s path: tourism. If your hotels bring in more than 6% of the profit, your path to victory is "Tourism".',
      ],
      de: [
        'Tourismus und Beherbergung: zwei neue Gebäude, das Boutique-Hotel (ab 10 Mio. Firmenwert) und das Grandhotel (25 Mio.). Sie stehen in Innenstadt-, Tourismus- und Hafenvierteln.',
        'Die Auslastung eines Hotels folgt jeden Tag den Besuchern: dem Typ der Stadt (Hafen im Sommer, Hauptstadt das ganze Jahr), der Jahreszeit, dem Wetter und den Kinos, Restaurants, Cafés, Kaufhäusern und Fitnessstudios in der Nähe. Jedes neue Hotel teilt sich die Besucher; je voller die Stadt, desto mehr Tourismus.',
        'Zimmerpreise am Hotelpult: teure Zimmer lohnen sich im Sommer und bei schönem Wetter, günstige im Winter. Das Pult zeigt, woher die Nachfrage kommt und was jeder Preis heute einbringt.',
        'Eine neue Quelle auf dem Weg deiner Firma: Tourismus. Bringen deine Hotels mehr als 6 % des Gewinns, heißt dein Weg zum Sieg „Tourismus“.',
      ],
    },
  },
  {
    version: '1.5.0',
    date: '2026-10-30',
    notes: {
      tr: [
        'Hat formu artık hattın kendi etkisini tahmin ediyor: seçtiğin kamyonlarla 30 gün sonra iki şehrin fiyatı, birim ve günlük kâr. Dar pazarda kâr eksiye düşüyorsa kırmızıyla söylüyor, en kârlı kamyon sayısını öneriyor.',
        'Yardımda şehirler arası hatların adımı: terminal, fiyatlar, kâr, dar pazar ve rakipler. Holding\'in adımı yeni şehrin türünü anlatıyor.',
        'Kumandada sayı kutuları sağ-solla değişiyor: hattın kamyon sayısı, hisse adedi ve ihale teklifi ekran klavyesi olmadan da ayarlanıyor.',
        'Açılış daha hafif: kurulum ekranı oyunun panellerinin metinlerini artık indirmiyor, onlar oyunla geliyor.',
      ],
      en: [
        'The line form now estimates the line\'s own effect: with the trucks you pick, both cities\' prices, the margin per unit and the daily profit in 30 days. If a thin market pushes the margin below zero, it warns in red and suggests the most profitable number of trucks.',
        'The help has a step on lines between cities: terminals, prices, profit, thin markets and rivals. The holding step explains the new city\'s type.',
        'On a gamepad, number boxes change with left and right: a line\'s trucks, the share amount and an auction bid can be set without the on-screen keyboard.',
        'A lighter start: the setup screen no longer downloads the texts of the game\'s panels; they come with the game.',
      ],
      de: [
        'Das Linienformular schätzt jetzt die eigene Wirkung der Linie: mit den gewählten Lkw die Preise beider Städte, die Spanne je Einheit und den Tagesgewinn in 30 Tagen. Drückt ein kleiner Markt die Spanne unter null, warnt es rot und schlägt die rentabelste Zahl an Lkw vor.',
        'Die Hilfe hat einen Schritt zu Linien zwischen Städten: Terminals, Preise, Gewinn, kleine Märkte und Rivalen. Der Holding-Schritt erklärt den Typ der neuen Stadt.',
        'Am Controller lassen sich Zahlenfelder mit Links und Rechts verstellen: die Lkw einer Linie, die Aktienzahl und ein Auktionsgebot, ohne Bildschirmtastatur.',
        'Ein leichterer Start: Der Startbildschirm lädt die Texte der Spielfenster nicht mehr, sie kommen mit dem Spiel.',
      ],
    },
  },
  {
    version: '1.4.0',
    date: '2026-10-30',
    notes: {
      tr: [
        'Ticaretle zafer: iki yeni senaryo. Kahve yolu limandan sanayiye, Başkentin tedarikçisi sanayiden başkente. Hedef, şehirler arası hatlarınla 1 M ₺ kâr etmek.',
        'Hedefin ölçüsü kâr: hattın bugün yüklediği mal varışın fiyatıyla değerlenir, malın bedeli ve nakliye düşülür. Zarar eden gün toplamı azaltır. Hedef panelinde iki şehrin terminali, açık hatlar ve bugünkü kâr görünür.',
        'Zarar eden hat artık gündemde: tıklayınca Şehirler paneli açılır, kamyon çekebilir ya da hattı kapatabilirsin. Hattın satırında bugünkü kârı yazıyor.',
        'Senaryo editörü şehrin türünü ve ikinci şehrin türünü seçtiriyor; ticaret hedefi ikinci şehirle geliyor.',
      ],
      en: [
        'Victory through trade: two new scenarios. The Coffee Road runs from a port to an industrial city, Supplier to the Capital from an industrial city to the capital. The goal is to earn ₺1M from your lines between cities.',
        'The goal counts profit: what a line loads today is valued at the destination price, minus the goods and the freight. A losing day lowers the total. The goal panel shows both cities\' terminals, your open lines and today\'s profit.',
        'A losing line now shows up on the agenda: click it to open the Cities panel, where you can pull trucks or close the line. The line\'s row shows today\'s profit.',
        'The scenario editor lets you pick the city type and the second city\'s type; a trade goal comes with a second city.',
      ],
      de: [
        'Sieg durch Handel: zwei neue Szenarien. Die Kaffeestraße führt vom Hafen in die Industriestadt, Lieferant der Hauptstadt von der Industriestadt in die Hauptstadt. Das Ziel: 1 Mio. ₺ Gewinn mit deinen Linien zwischen den Städten.',
        'Das Ziel zählt Gewinn: Was eine Linie heute lädt, wird zum Preis am Ziel bewertet, abzüglich Ware und Fracht. Ein Verlusttag senkt die Summe. Das Zielfenster zeigt die Terminals beider Städte, die offenen Linien und den Gewinn von heute.',
        'Eine Linie im Minus steht jetzt auf der Agenda: Ein Klick öffnet das Fenster „Städte“, wo du Lkw abziehen oder die Linie schließen kannst. Die Zeile der Linie zeigt den Gewinn von heute.',
        'Im Szenario-Editor wählst du den Stadttyp und den Typ der zweiten Stadt; ein Handelsziel bringt eine zweite Stadt mit.',
      ],
    },
  },
  {
    version: '1.3.0',
    date: '2026-10-30',
    notes: {
      tr: [
        'Ticaretin fiyatı: hat fazla yetmezse eksiğini çıkış şehrinin pazarından alabilir. Mal bir şehirde ucuz, öbüründe pahalıysa üretimsiz de kâr eder; varışta kendi tesislerine gider ya da pazara satılır.',
        'Şehirlerin fiyatları Şehirler panelinde yan yana: her malın en ucuz ve en pahalı şehri, en kârlı yönü ve birim kârı. Hat satırı alışı, satışı, nakliyeyi ve birim kârı gösteriyor.',
        'Fark daralıyor: pazardan alındıkça çıkış şehrinde fiyat yükselir, satıldıkça varışta düşer. Kârlı bir yolu rakipler de görür; bir ay sonra kopyalar, kâr sürdükçe kamyon ekler.',
        'Hattın varışta pazara sattığı mal planlı satış: üretim fazlası gibi %15 değil %5 kırılır. Bu sürümün kayıtları eski sürümde açılmıyor.',
      ],
      en: [
        'The price of trade: if the surplus falls short, a line can buy the rest on the origin city\'s market. When a good is cheap in one city and dear in the other, a line pays without any production; at the destination the goods feed your own plants or are sold on the market.',
        'Prices side by side in the Cities panel: the cheapest and dearest city for each good, the best route and its margin per unit. A line\'s row shows the buying price, the selling price, the freight and the margin per unit.',
        'The gap narrows: buying lifts the price at the origin, selling lowers it at the destination. Rivals see a profitable route too; after a month they copy it and add trucks while it still pays.',
        'Goods a line sells on the destination market are a planned sale: they lose 5% of the price, not 15% like surplus production. Saves from this version don\'t open in older versions.',
      ],
      de: [
        'Der Preis des Handels: Reicht der Überschuss nicht, kann eine Linie den Rest am Markt der Ausgangsstadt kaufen. Ist eine Ware in einer Stadt billig und in der anderen teuer, lohnt sich die Linie auch ohne Produktion; am Ziel beliefert sie deine eigenen Werke oder wird am Markt verkauft.',
        'Die Preise stehen im Fenster „Städte“ nebeneinander: die günstigste und teuerste Stadt jeder Ware, die beste Route und ihre Spanne je Einheit. Die Zeile einer Linie zeigt Einkauf, Verkauf, Fracht und Spanne je Einheit.',
        'Die Spanne schrumpft: Kaufen hebt den Preis am Start, Verkaufen senkt ihn am Ziel. Auch Rivalen sehen eine lohnende Route; nach einem Monat kopieren sie sie und stocken Lkw auf, solange sie sich lohnt.',
        'Was eine Linie am Markt der Zielstadt verkauft, ist ein geplanter Verkauf: 5 % Abschlag statt 15 % wie bei Überschussproduktion. Spielstände dieser Version lassen sich in älteren Versionen nicht öffnen.',
      ],
    },
  },
  {
    version: '1.2.0',
    date: '2026-10-30',
    notes: {
      tr: [
        'Şehirler arası hat: holding\'in iki şehrindeki nakliye terminallerini bir malla bağla. Bir şehrin fazla ürettiği mal öbür şehirdeki tesislerine ve mağazalarına gider; orada pazardan alınmaz.',
        'Hattın kapasitesi (kamyon başına günde 300 birim), yolu (iki şehir arası 3–6 gün) ve bedeli (kamyon başına, yolun her günü için) var. Kamyonlar terminalin filosundan, taşıma sözleşmeleriyle ortak.',
        'Çıkış şehri malı fazlanın pazar fiyatıyla satar; varış şehri malın bedelini ve nakliyeyi öder. Yoldaki mal varış şehrinin bilançosunda; hat kapanınca yine varır.',
        'Hatlar Şehirler panelinde: bugünkü sefer, yoldaki mal, kamyon sayısı. Bu sürümün kayıtları eski sürümde açılmıyor.',
      ],
      en: [
        'Lines between cities: connect the freight terminals of two of your holding\'s cities with one good. What one city makes too much of goes to the other city\'s plants and stores instead of being bought on the market there.',
        'A line has a capacity (300 units per truck a day), a route (3–6 days between two cities) and a cost (per truck, for every day of the route). Trucks come from the terminal\'s fleet, shared with freight contracts.',
        'The origin sells the goods at its surplus price; the destination pays for the goods and the freight. Goods on the road are on the destination\'s balance sheet, and still arrive if the line closes.',
        'Lines live in the Cities panel: today\'s shipment, goods on the road, the number of trucks. Saves from this version don\'t open in older versions.',
      ],
      de: [
        'Linien zwischen Städten: Verbinde die Frachtterminals zweier Städte deiner Holding mit einer Ware. Was eine Stadt zu viel herstellt, geht an die Werke und Läden der anderen Stadt, statt dass sie es dort am Markt kauft.',
        'Eine Linie hat eine Kapazität (300 Einheiten pro Lkw am Tag), eine Strecke (3–6 Tage zwischen zwei Städten) und Kosten (pro Lkw für jeden Tag der Strecke). Die Lkw kommen aus der Flotte des Terminals, geteilt mit den Transportverträgen.',
        'Die Ausgangsstadt verkauft die Ware zum Überschusspreis; die Zielstadt bezahlt Ware und Fracht. Ware unterwegs steht in der Bilanz der Zielstadt und kommt auch an, wenn die Linie geschlossen wird.',
        'Die Linien stehen im Fenster „Städte“: die heutige Fahrt, die Ware unterwegs, die Zahl der Lkw. Spielstände dieser Version lassen sich in älteren Versionen nicht öffnen.',
      ],
    },
  },
  {
    version: '1.1.0',
    date: '2026-10-29',
    notes: {
      tr: [
        'Şehrin türü: kurulumda liman kenti, sanayi kenti ya da başkent seç. Dengeli şehir eskisi gibi.',
        'Her türün kendi bölgeleri, hammadde fiyatları, rakipleri ve kuralı var. Limanda kahve ve pamuk ucuz, nakliye kârlı. Sanayi kentinde fabrika arazisi bol, sendika güçlü. Başkentte gelir yüksek, arsa pahalı.',
        'Holding yeni şehri istediğin türde açıyor; şehrin türü üst barda yazıyor.',
        'Tohum Ligi her zaman dengeli şehirde. Bu sürümün kayıtları eski sürümde açılmıyor.',
      ],
      en: [
        'City types: pick a port city, an industrial city or the capital at setup. The balanced city is as before.',
        'Each type has its own districts, raw-material prices, rivals and rule. In the port city coffee and cotton are cheap and freight pays. The industrial city has plenty of factory land and a strong union. The capital has high incomes and dear land.',
        'Your holding opens its new city in the type you choose; the city type shows in the top bar.',
        'The Seed League is always played in a balanced city. Saves from this version don’t open in older versions.',
      ],
      de: [
        'Stadttypen: Wähle beim Start eine Hafenstadt, eine Industriestadt oder die Hauptstadt. Die ausgewogene Stadt bleibt wie bisher.',
        'Jeder Typ hat eigene Viertel, Rohstoffpreise, Rivalen und eine Regel. In der Hafenstadt sind Kaffee und Baumwolle günstig und Fracht lohnt sich. Die Industriestadt hat viel Fabrikland und eine starke Gewerkschaft. In der Hauptstadt sind die Einkommen hoch und der Grund teuer.',
        'Deine Holding eröffnet die neue Stadt im Typ deiner Wahl; der Stadttyp steht in der oberen Leiste.',
        'Die Seed-Liga spielt immer in einer ausgewogenen Stadt. Spielstände dieser Version lassen sich in älteren Versionen nicht öffnen.',
      ],
    },
  },
  {
    version: '1.0.1',
    date: '2026-10-29',
    notes: {
      tr: [
        'Hata raporu Kayıtlar → "JSON içe aktar"la açılıyor: içindeki kayıt yükleniyor.',
        'Kayıt açılmayınca nedeni seçtiğin dilde yazıyor. Açılmayan otomatik kayıt kurulum ekranında söyleniyor.',
        "Oyunun daha yeni bir sürümünün otomatik kaydının (Steam'in beta dalı gibi) artık üstüne yazılmıyor.",
        "Yenilikler ve Hata bildir sayfalarında Escape ve kumandanın B'si bir adım geri götürüyor; hata raporunun notu silinmiyor.",
      ],
      en: [
        'Bug reports open from Saves → "Import JSON": the save inside is loaded.',
        'When a save doesn’t open, the reason is given in your language. An autosave that can’t be opened is mentioned on the setup screen.',
        'An autosave from a newer version of the game (a Steam beta branch, say) is no longer overwritten.',
        'On the What’s new and Report a bug pages, Escape and the controller’s B go back one step; the bug report’s note is kept.',
      ],
      de: [
        'Fehlerberichte lassen sich über Spielstände → „JSON importieren“ öffnen: Der Spielstand darin wird geladen.',
        'Öffnet sich ein Spielstand nicht, steht der Grund in deiner Sprache. Lässt sich die Autospeicherung nicht öffnen, steht das auf dem Startbildschirm.',
        'Eine Autospeicherung aus einer neueren Version des Spiels (etwa aus einem Steam-Beta-Zweig) wird nicht mehr überschrieben.',
        'Auf den Seiten „Neuigkeiten“ und „Fehler melden“ führen Escape und die B-Taste des Controllers einen Schritt zurück; die Notiz im Fehlerbericht bleibt erhalten.',
      ],
    },
  },
  {
    version: '1.0.0',
    date: '2026-10-29',
    notes: {
      tr: [
        'İlk tam sürüm. Bir şehrin ekonomisinde şirketini büyüt: perakende, üretim zincirleri, lojistik, enerji ve gayrimenkul.',
        "Rakip şirketler kendi CEO'larıyla: ittifak, husumet, konsorsiyum.",
        'On senaryo, yıldızlar ve en iyi skorlar. Kendi senaryonu tarayıcıda yaz, kodla paylaş.',
        'Tohum Ligi: haftalık ve günlük koşu, sunucuda doğrulanan sıralama, davetli ligler, liderin hayalet eğrisi.',
        "Kariyer rozetleri. Masaüstünde Steam başarımları, Workshop ve skor tabloları.",
        'Masaüstü sürümü (Windows, macOS, Linux): kayıt dosyada, Steam Cloud ile eşitleniyor.',
        "Oyun kumandası ve Steam Deck: bütün oyun faresiz, yazı alanında Steam'in ekran klavyesi. Yalnız klavyeyle de oynanıyor.",
        'Üç dil: Türkçe, İngilizce, Almanca. Metin boyutu, renk paletleri, azaltılmış hareket.',
        'Bu sürümde: Yenilikler sayfası ve hata bildirme (Ayarlar → Sürüm).',
      ],
      en: [
        "First full release. Grow your company in a city's economy: retail, production chains, logistics, energy and real estate.",
        'Rival companies with their own CEOs: alliances, grudges, consortiums.',
        'Ten scenarios with stars and best scores. Write your own scenario in the browser and share it with a code.',
        "Seed League: weekly and daily runs, rankings verified on the server, invite leagues, the leader's ghost curve.",
        'Career badges. On desktop, Steam achievements, Workshop and leaderboards.',
        'Desktop version (Windows, macOS, Linux): saves on disk, synced with Steam Cloud.',
        "Controllers and Steam Deck: the whole game without a mouse, Steam's on-screen keyboard for text fields. Keyboard-only play too.",
        'Three languages: Turkish, English, German. Text size, colour palettes, reduced motion.',
        'New in this version: the What’s new page and bug reports (Settings → Version).',
      ],
      de: [
        'Erste vollständige Version. Bau dein Unternehmen in der Wirtschaft einer Stadt aus: Einzelhandel, Produktionsketten, Logistik, Energie und Immobilien.',
        'Rivalisierende Firmen mit eigenen CEOs: Bündnisse, Feindschaften, Konsortien.',
        'Zehn Szenarien mit Sternen und Bestwerten. Schreib dein eigenes Szenario im Browser und teile es per Code.',
        'Seed-Liga: wöchentliche und tägliche Läufe, auf dem Server geprüfte Ranglisten, Einladungsligen, die Geisterkurve des Spitzenreiters.',
        'Karriere-Abzeichen. Auf dem Desktop Steam-Errungenschaften, Workshop und Bestenlisten.',
        'Desktop-Version (Windows, macOS, Linux): Spielstände auf der Festplatte, über Steam Cloud abgeglichen.',
        'Controller und Steam Deck: das ganze Spiel ohne Maus, Steams Bildschirmtastatur für Textfelder. Auch nur mit der Tastatur spielbar.',
        'Drei Sprachen: Türkisch, Englisch, Deutsch. Textgröße, Farbpaletten, reduzierte Bewegung.',
        'Neu in dieser Version: die Seite „Neuigkeiten“ und Fehlerberichte (Einstellungen → Version).',
      ],
    },
  },
];
