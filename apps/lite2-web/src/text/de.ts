/** Almanca sözlük: `tr.ts` ile aynı şekil, oyuncuya "du". Terimler: Bauplatz (arsa), Laden (dükkân), Fabrik (işleme), Meister (usta), Spezialisierung (uzmanlık). */
import {
  CHAINS,
  CITY_PLAN,
  EFFECT,
  FASHION,
  HOLDING,
  MARGIN,
  MASTER_EFFECT,
  NEWS,
  PLAN_EFFECT,
  RIVAL,
  RULE_EFFECT,
  SALE_HOURS,
  SPECS,
  SPEC_EFFECT,
  WEEK,
  WHOLESALE_LONG,
  type FamilyId,
  type HelpId,
  type NewsId,
  type Reason,
  type ShopId,
  type SpecId,
  type SpecialId,
} from '@capital/lite2-model';
import { formatOf } from './format';
import { turkish, type Text } from './tr';

const { count, money, pct, percent: add, signed, times } = formatOf('de');
const news = (id: NewsId, ready: 0 | 1): string => times(NEWS[id].times![ready]);
const NUMBER = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf'];
const word = (n: number): string => NUMBER[n] ?? String(n);
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Adlardaki \u00ad: dar kartta sözcük oradan bölünüyor. */
const building: Text['building'] = {
  wheat: { name: 'Weizen\u00adfeld', note: `Weizen für die Mühle. Auf fruchtbarem Boden ${times(EFFECT.soil)}.` },
  mill: { name: 'Mühle', note: 'Liefert Mehl an die Bäckerei nebenan.' },
  bakery: { name: 'Bäckerei', note: `Häuser nebenan bringen ${add(EFFECT.houseBakery)} Kundschaft.` },
  coffeefarm: { name: 'Kaffee\u00adgarten', note: `Bohnen für die Rösterei. Auf einem Hügel ${times(EFFECT.soil)}.` },
  roast: { name: 'Rösterei', note: 'Liefert Kaffee an das Café nebenan.' },
  cafe: { name: 'Café', note: `Jeder andere Laden nebenan: ${add(EFFECT.cafeOtherShop)}.` },
  cotton: { name: 'Baumwoll\u00adfeld', note: `Für die Weberei. Auf fruchtbarem Boden ${times(EFFECT.soil)}.` },
  textile: { name: 'Weberei', note: 'Liefert Stoff an die Boutique nebenan.' },
  boutique: { name: 'Boutique', note: `Ist ihre Farbe in Mode, verkauft sie ${times(FASHION.match)}.` },
  ranch: { name: 'Rinder\u00adfarm', note: `Häute für die Gerberei. In einem Hain ${times(EFFECT.soil)}.` },
  tannery: { name: 'Gerberei', note: 'Liefert Leder an den Schuhladen nebenan.' },
  shoe: { name: 'Schuh\u00adladen', note: 'Sammelt Ware. Beim Warten steigt der Preis.' },
  house: { name: 'Häuser', note: `${add(EFFECT.houseShop)} Kundschaft für die Läden nebenan.` },
  park: { name: 'Park', note: `Läden nebenan ${add(EFFECT.parkShop)}, Häuser ${add(EFFECT.parkHouse)}.` },
  turbine: { name: 'Windrad', note: `Jedes Gebäude nebenan ${add(EFFECT.turbine)}. Auf Hügeln doppelt.` },
  market: { name: 'Wochen\u00admarkt', note: 'Verdient an jeder Ladenart nebenan.' },
  silicon: { name: 'Silizium\u00adgrube', note: `Für die Chipfabrik. Auf einem Hügel ${times(EFFECT.soil)}.` },
  chipfab: { name: 'Chip\u00adfabrik', note: 'Liefert Chips an den Technikladen nebenan.' },
  electronics: { name: 'Technik\u00adladen', note: 'Einmal am Tag baut eine Karte zwei Stufen.' },
  solar: { name: 'Solar\u00adpark', note: `Für das Stromnetz. Auf fruchtbarem Boden ${times(EFFECT.soil)}.` },
  grid: { name: 'Strom\u00adnetz', note: `Fabriken bis 2 Plätze weit ${add(EFFECT.power)}. Stört Häuser.` },
  powershop: { name: 'Strom\u00adladen', note: 'Bekommt Strom vom Stromnetz nebenan.' },
  mine: { name: 'Bergwerk', note: `Metall für die Teilefabrik. Auf einem Hügel ${times(EFFECT.soil)}.` },
  parts: { name: 'Teile\u00adfabrik', note: 'Liefert Teile an das Autohaus nebenan.' },
  dealer: { name: 'Autohaus', note: `Verkauft abends. Jede andere Fabrikart: ${add(EFFECT.dealerKinds)}.` },
  alloy: { name: 'Legierungs\u00adwerk', note: `Für die Montagehalle. An der Hauptstraße ${times(EFFECT.soil)}.` },
  assembly: { name: 'Montage\u00adhalle', note: 'Liefert Flugzeuge an die Airline nebenan.' },
  airline: { name: 'Airline', note: `Einmal pro Stadt. Jede Ladenart: ${add(EFFECT.airlineKinds)}.` },
  depot: { name: 'Lager', note: 'Was es berührt, gilt in Ketten als benachbart.' },
  billboard: { name: 'Werbe\u00adtafel', note: `Läden in derselben Reihe und Spalte: ${add(EFFECT.billboard)}.` },
  harbor: { name: 'Hafen', note: `Nur am Ufer. Alle Läden ${add(EFFECT.harbor)}.` },
  cityhall: { name: 'Rathaus', note: 'Einmal pro Stadt. Jeden Tag ein Umzug mehr.' },
};

const land: Text['land'] = {
  water: { name: 'Ufer', note: `Hier kannst du nicht bauen. Ein Café und Häuser daneben verdienen ${add(EFFECT.shore)}.` },
  plaza: { name: 'Marktplatz', note: `Ein Laden hier verdient ${add(EFFECT.plaza)}.` },
  fertile: { name: 'Fruchtbarer Boden', note: `Weizenfeld, Baumwollfeld und Solarpark verdienen hier ${times(EFFECT.soil)}.` },
  hill: { name: 'Hügel', note: `Kaffeegarten, Bergwerk und Siliziumgrube verdienen hier ${times(EFFECT.soil)}. Ein Windrad wirkt doppelt.` },
  grove: { name: 'Hain', note: `Eine Rinderfarm verdient hier ${times(EFFECT.soil)}. Ein Park wirkt doppelt.` },
  road: { name: 'Hauptstraße', note: `Ein Laden hier verdient ${add(EFFECT.road)}, ein Legierungswerk ${times(EFFECT.soil)}.` },
};

const rule: Text['rule'] = {
  vertical: { name: 'Stadt in die Höhe', note: `Gebäude auszubauen ist ${pct(1 - RULE_EFFECT.verticalUpgrade)} billiger.` },
  green: { name: 'Grünes Rathaus', note: 'Parks wirken doppelt.' },
  guild: { name: 'Händlergilde', note: `Jede andere Ladenart in der Stadt bringt allen Läden ${add(EFFECT.guild)}.` },
  industrial: { name: 'Gewerbegebiet', note: `Gehört dir die ganze Kette eines Ladens, ist seine Marge ${pct(MARGIN.industrial)} statt ${pct(MARGIN.full)}.` },
  nightlife: { name: 'Nachtleben', note: `Die Nacht dauert ${add(RULE_EFFECT.nightlife - 1)} länger: Alle verdienen mehr.` },
  openmarket: { name: 'Offener Markt', note: 'Mehrere gleiche Läden nehmen sich nur halb so viel Kundschaft weg.' },
  housing: { name: 'Wohnungsbau', note: 'Häuser schicken doppelt so viel Kundschaft.' },
  seaside: { name: 'Uferpromenade', note: `Jeder Laden am Ufer verdient ${add(EFFECT.seaside)}.` },
  workshops: { name: 'Industrie\u00ADförderung', note: `Felder und Fabriken verdienen selbst ${times(RULE_EFFECT.workshops)}.` },
  terrace: { name: 'Einkaufsstraße', note: `Jedes deiner Gebäude neben einem Laden bringt ihm ${add(EFFECT.terrace)}.` },
  fair: { name: 'Jahrmarkt', note: `Eine Extrakarte ziehen ist ${pct(1 - RULE_EFFECT.fair)} billiger.` },
  earlynews: { name: 'Frühausgabe', note: 'Die Nachricht wartet nicht bis Mittag, sie wird schon am Morgen wahr.' },
};

const rival: Text['rival'] = {
  kemal: { name: 'Kemal Doruk', job: 'Bau\u00ADunternehmen', note: 'Schnappt sich den Marktplatz und die Bauplätze neben deinen Gebäuden.' },
  deniz: { name: 'Deniz Yalın', job: 'Marketing', note: `Baut neben deine Läden und wirbt Kundschaft ab: ${add(EFFECT.denizBoard)}.` },
  aras: { name: 'Aras Tunç', job: 'Betriebstechnik', note: 'Kopiert deinen größten Laden, deine Kundschaft teilt sich.' },
  selin: { name: 'Selin Aktaş', job: 'Lehre im Krämerladen', note: `Baut billig und viel. Gebäude nebeneinander bringen sich gegenseitig ${add(RIVAL.pair)}.` },
  ela: { name: 'Ela Berk', job: 'Finanzwesen', note: 'Baut jede zweite Nacht. An den anderen Tagen kommt ein Angebot für eines deiner Gebäude.' },
  can: { name: 'Can Oral', job: 'Start-up-Gründung', note: 'Baut zwei Nächte lang nichts, in den letzten zwei je zweimal. Die Gebäude verdienen viel.' },
};

const newsText: Text['news'] = {
  cold: { name: 'Plötzlicher Kälteeinbruch', plain: `Cafés ${news('cold', 0)}`, ready: `Cafés ${news('cold', 1)}` },
  school: { name: 'Die Schule fängt an', plain: `Schuhe sind ${news('school', 0)} wert`, ready: `Schuhe sind ${news('school', 1)} wert` },
  fashionweek: { name: 'Modewoche in der Stadt', plain: `Boutiquen ${news('fashionweek', 0)}`, ready: `Boutiquen ${news('fashionweek', 1)}` },
  flour: { name: 'Mehl wird teurer', plain: `Bäckereien mit eigenem Mehl ${news('flour', 0)}, die anderen verkaufen nichts`, ready: `Bäckereien mit eigenem Mehl ${news('flour', 1)}, die anderen trifft es nicht` },
  harvest: { name: 'Reiche Ernte', plain: `Läden, deren ganze Kette dir gehört, ${news('harvest', 0)}`, ready: `Läden, deren ganze Kette dir gehört, ${news('harvest', 1)}` },
  festival: { name: 'Fest im Park', plain: `Läden neben einem Park ${news('festival', 0)}`, ready: `Läden neben einem Park ${news('festival', 1)}` },
  tourists: { name: 'Reisebusse am Ufer', plain: `Gebäude am Wasser ${news('tourists', 0)}`, ready: `Gebäude am Wasser ${news('tourists', 1)}` },
  storm: { name: 'Ein Sturm zieht auf', plain: `Gebäude neben einem Windrad ${news('storm', 0)}`, ready: `Gebäude neben einem Windrad ${news('storm', 1)}` },
  critic: { name: 'Berühmte Kritik in der Stadt', plain: `Dein bester Laden ${news('critic', 0)}`, ready: `Dein bester Laden ${news('critic', 1)}` },
  subsidy: { name: 'Die Stadt verteilt Zuschüsse', plain: 'Karten kosten bis zum Abend nur die Hälfte', ready: `Karten sind bis zum Abend ${pct(1 - NEWS.subsidy.times![1])} billiger` },
  strike: { name: 'Lkw-Streik', plain: `Keine Lieferungen: Jeder Laden kauft auf dem Markt (Marge ${pct(MARGIN.bought)})`, ready: `Dich trifft es nicht, deine Läden bekommen ${add(NEWS.strike.times![1] - 1)}` },
  crunch: { name: 'Deinem Rivalen fehlt Geld', plain: 'Dein Rivale kann heute Nacht nicht bauen', ready: 'Dein Rivale kann heute Nacht nicht bauen, seine Gebäude kosten die Hälfte' },
  launch: { name: 'Ein neues Handy ist da', plain: `Technikläden ${news('launch', 0)}`, ready: `Technikläden ${news('launch', 1)}` },
  heatwave: { name: 'Hitzewelle, Klimaanlagen an', plain: `Stromläden ${news('heatwave', 0)}`, ready: `Stromläden ${news('heatwave', 1)}` },
  autoshow: { name: 'Die Automesse beginnt', plain: `Autohäuser verkaufen heute Abend ${news('autoshow', 0)}`, ready: `Autohäuser verkaufen heute Abend ${news('autoshow', 1)}` },
  holiday: { name: 'Ferien, alle Flüge voll', plain: `Airline ${news('holiday', 0)}`, ready: `Airline ${news('holiday', 1)}` },
  movein: { name: 'Neue Nachbarn ziehen ein', plain: `Läden neben Häusern ${news('movein', 0)}`, ready: `Läden neben Häusern ${news('movein', 1)}` },
  bazaar: { name: 'Der große Basar öffnet', plain: `Wochenmärkte ${news('bazaar', 0)}`, ready: `Wochenmärkte ${news('bazaar', 1)}` },
  stockup: { name: 'Alle kaufen Vorräte', plain: `Läden, die über ein Lager beliefert werden, ${news('stockup', 0)}`, ready: `Läden, die über ein Lager beliefert werden, ${news('stockup', 1)}` },
  campaign: { name: 'Alle reden über die Werbung', plain: `Läden im Blick einer Werbetafel ${news('campaign', 0)}`, ready: `Läden im Blick einer Werbetafel ${news('campaign', 1)}` },
  cruise: { name: 'Ein Kreuzfahrtschiff legt an', plain: `Hast du einen Hafen, alle Läden ${news('cruise', 0)}`, ready: `Hast du einen Hafen, alle Läden ${news('cruise', 1)}` },
  concert: { name: 'Konzert vor dem Rathaus', plain: `Gebäude neben dem Rathaus ${news('concert', 0)}`, ready: `Gebäude neben dem Rathaus ${news('concert', 1)}` },
  smallshops: { name: 'Tag der kleinen Läden', plain: `Läden auf Stufe 1 ${news('smallshops', 0)}`, ready: `Läden auf Stufe 1 ${news('smallshops', 1)}` },
  parade: { name: 'Festumzug', plain: `Läden am Marktplatz und an der Hauptstraße ${news('parade', 0)}`, ready: `Läden am Marktplatz und an der Hauptstraße ${news('parade', 1)}` },
};

const plan: Text['plan'] = {
  shift: { name: 'Nachtschicht', note: `Du verdienst heute Nacht ${add(PLAN_EFFECT.shift - 1)}.` },
  guard: { name: 'Platzwache', note: `Der Bauplatz mit der Flagge ist sicher. Dein Rivale baut woanders, ${pct(1 - RIVAL.displaced)} kleiner.` },
  scout: { name: 'Marktforschung', note: `Morgen hat jede Hand ${word(PLAN_EFFECT.scoutCards)} statt drei Karten.` },
  flyers: { name: 'Handzettel', note: `Morgen alle Läden ${add(EFFECT.flyers)}.` },
  wholesale: { name: 'Deal mit dem Großhandel', note: `Morgen sind Karten ${pct(1 - PLAN_EFFECT.wholesalePrice)} billiger.` },
  tip: { name: 'Draht zur Presse', note: 'In der Zeitung von morgen ist eine der falschen Schlagzeilen durchgestrichen.' },
  training: { name: 'Schulungsabend', note: 'Morgen bekommst du eine Geschenkkarte mehr: Sie baut zwei Stufen auf einmal.' },
  poach: { name: 'Kundschaft des Rivalen', note: `Du bekommst ${pct(PLAN_EFFECT.poach)} von dem, was dein Rivale heute Nacht verdient.` },
};

const spec: Text['spec'] = {
  palace: { name: 'Hofbäckerei', note: `Verdient ${times(SPEC_EFFECT.palace)}, wenn dir die ganze Kette gehört.` },
  local: { name: 'Bäcker im Viertel', note: `Bringt anderen Läden nebenan ${add(SPEC_EFFECT.local)} Kundschaft.` },
  library: { name: 'Büchercafé', note: `Bekommt von jedem anderen Laden nebenan ${add(SPEC_EFFECT.library)} mehr.` },
  takeaway: { name: 'Lieferdienst', note: `Bringt anderen Läden bis ${SPEC_EFFECT.takeawayReach} Bauplätze weit ${add(SPEC_EFFECT.takeaway)}.` },
  couture: { name: 'Maßschneiderei', note: `Ist die Farbe in Mode, ${times(SPEC_EFFECT.couture)} statt ${times(FASHION.match)}. Zählt beim Verkauf der Stadt nicht.` },
  basics: { name: 'Alltagsmode', note: `Verkauft jeden Tag ${times(SPEC_EFFECT.basics)}, egal welche Farbe. Zählt beim Verkauf der Stadt.` },
  bespoke: { name: 'Maßschuhe', note: `Die Ware wird bis zu ${WHOLESALE_LONG.length - 1} Tage lang mehr wert, höchstens ${times(WHOLESALE_LONG.at(-1)!)}.` },
  sport: { name: 'Sportschuhe', note: `Sammelt keine Ware. Verkauft jede Stunde gegen Geld und verdient ${times(SPEC_EFFECT.sport)}.` },
  lab: { name: 'Labor', note: `Gibt am Tag ${SPEC_EFFECT.lab} Geschenkkarten statt einer.` },
  online: { name: 'Onlineshop', note: `Verdient immer ${add(SPEC_EFFECT.online)}.` },
  greenpower: { name: 'Ökostrom', note: `Jeder Solarpark und jedes Windrad der Stadt bringt ${add(SPEC_EFFECT.greenpower)}.` },
  charger: { name: 'Ladestation', note: `Bringt jedem deiner Gebäude nebenan ${add(SPEC_EFFECT.charger)}.` },
  gallery: { name: 'Großer Showroom', note: `Jede andere Fabrikart bringt ${add(SPEC_EFFECT.gallery)} statt ${add(EFFECT.dealerKinds)}.` },
  fleet: { name: 'Flottenverkauf', note: `Jeder andere Laden von dir in der Stadt bringt ${add(SPEC_EFFECT.fleet)}.` },
  hub: { name: 'Drehkreuz', note: `Bringt allen anderen Läden der Stadt ${add(SPEC_EFFECT.hub)}.` },
  charter: { name: 'Charterflüge', note: `Jede andere Ladenart bringt ${add(SPEC_EFFECT.charter)} statt ${add(EFFECT.airlineKinds)}.` },
};

function reason({ code, how, value }: Reason): string {
  switch (code) {
    case 'marginBought': return `Ware vom Markt: Marge ${pct(value)}`;
    case 'marginPartial': return `Ware aus eigenem Haus: Marge ${pct(value)}`;
    case 'marginFull': return `Volle Kette: Marge ${pct(value)}`;
    case 'strike': return `Streik, Ware vom Markt: Marge ${pct(value)}`;
    case 'delivery': return `Großer Lieferant ${add(value)}`;
    case 'plaza': return `Marktplatz ${add(value)}`;
    case 'road': return `Hauptstraße ${add(value)}`;
    case 'soil': return `Lieblingsboden ${times(value)}`;
    case 'shore': return `Ufer ${add(value)}`;
    case 'house': return `Häuser ${add(value)}`;
    case 'park': return `Park ${add(value)}`;
    case 'turbine': return `Windrad ${add(value)}`;
    case 'otherShop': return `Laden nebenan ${add(value)}`;
    case 'flour': return `Mehl aus der Mühle ${add(value)}`;
    case 'goods': return `Ware der Familie nebenan ${add(value)}`;
    case 'depot': return `Ware über das Lager ${add(value)}`;
    case 'power': return `Strom aus dem Netz ${add(value)}`;
    case 'billboard': return `Werbetafel ${add(value)}`;
    case 'harbor': return `Hafen ${add(value)}`;
    case 'processKinds': return `Andere Fabriken der Stadt ${add(value)}`;
    case 'shopKinds': return `Andere Läden der Stadt ${add(value)}`;
    case 'color': return value >= 1 ? `Farbe des Tages ${times(value)}` : `Heute ist eine andere Farbe in Mode ${times(value)}`;
    case 'crowd': return `Kundschaft teilt sich ${add(value - 1)}`;
    case 'guild': return `Händlergilde ${add(value)}`;
    case 'marketKinds': return value ? `${plural(value, 'Ladenart', 'Ladenarten')} nebenan ${times(value)}` : 'Kein Laden nebenan';
    case 'denizBoard': return `Gebäude von Deniz ${add(value)}`;
    case 'master': return `Meister ${add(value)}`;
    case 'flyers': return `Handzettel ${add(value)}`;
    case 'seaside': return `Uferpromenade ${add(value)}`;
    case 'terrace': return `Einkaufsstraße ${add(value)}`;
    case 'workshops': return `Industrieförderung ${times(value)}`;
    case 'spec': return `Spezialisierung ${how === 'times' ? times(value) : add(value)}`;
    case 'specNear': return `Spezialist nebenan ${add(value)}`;
    case 'news': return value ? `Nachricht ${times(value)}` : 'Nachricht: verkauft heute nichts';
  }
}

const family: Text['family'] = { bread: 'Brot', coffee: 'Kaffee', fashion: 'Mode', leather: 'Leder', tech: 'Technik', energy: 'Energie', auto: 'Autos', aviation: 'Luftfahrt' };

const more = (who: string): string => `${who} verdienen ${pct(EFFECT.master)} mehr.`;
const master: Text['master'] = {
  baker: { name: 'Bäckermeister', note: more('Bäckereien') },
  barista: { name: 'Barista', note: more('Cafés') },
  tailor: { name: 'Schneider', note: more('Boutiquen') },
  cobbler: { name: 'Schuhmacher', note: more('Schuhläden') },
  coder: { name: 'Programmierer', note: more('Technikläden') },
  electrician: { name: 'Elektriker', note: more('Stromläden') },
  mechanic: { name: 'Automechaniker', note: more('Autohäuser') },
  pilot: { name: 'Flugkapitän', note: more('Airlines') },
  architect: { name: 'Architekt', note: `In jeder Stadt ${plural(MASTER_EFFECT.architectBuildings, 'steht schon ein Gebäude', 'Gebäude stehen schon')} für dich bereit.` },
  estate: { name: 'Makler', note: `${MASTER_EFFECT.estateMoves} Umzüge am Tag. Gebäude des Rivalen sind ${pct(1 - MASTER_EFFECT.estateBuyout)} billiger.` },
  accountant: { name: 'Buchhalter', note: `Alle Karten sind ${pct(1 - MASTER_EFFECT.accountantPrice)} billiger.` },
  journalist: { name: 'Reporter', note: 'Jeden Morgen ist eine der falschen Schlagzeilen durchgestrichen.' },
  foreman: { name: 'Bauleiter', note: `Karten für Gebäude, die Läden beliefern, sind ${pct(1 - MASTER_EFFECT.foremanPrice)} billiger.` },
  trader: { name: 'Börsenmakler', note: `Die erste Extrakarte des Tages ist ${pct(1 - MASTER_EFFECT.traderPrice)} billiger.` },
  nightowl: { name: 'Nachtmanager', note: `Nachts verdienst du ${pct(MASTER_EFFECT.nightowl - 1)} mehr. Dein Rivale nicht.` },
  lawyer: { name: 'Anwalt', note: 'Flaggen neben deinen Gebäuden gibt es nur, wenn sonst nichts frei ist.' },
};

const size: Text['size'] = {
  town: { name: 'Kleinstadt', rival: 'sanfter Rivale' },
  city: { name: 'Stadt', rival: 'harter Rivale' },
  metro: { name: 'Großstadt', rival: 'harter Rivale' },
};

const helpOf = (first: string, paper: string): Record<HelpId, string> => ({
  scout: `${first}: jede Hand hat ${word(PLAN_EFFECT.scoutCards)} Karten`,
  flyers: `${first}: alle Läden ${add(EFFECT.flyers)}`,
  wholesale: `${first}: Karten sind ${pct(1 - PLAN_EFFECT.wholesalePrice)} billiger`,
  tip: `${paper}: eine der falschen Schlagzeilen ist durchgestrichen`,
  training: `${first}: eine Geschenkkarte, die zwei Stufen auf einmal baut`,
});
const help = helpOf('Nächste Stadt, erster Tag', 'Nächste Stadt, erste Zeitung');
const helpToday = helpOf('Heute', 'Zeitung von heute');

const event: Text['event'] = {
  newspaper: { name: 'dein Freund bei der Zeitung', text: 'Die Stadtzeitung hat dir ihre Werbung für das ganze Jahr verkauft. Und jemand aus der Redaktion schuldet dir noch einen Gefallen.', take: 'Werbegeld nehmen', help: 'Gefallen einfordern' },
  wholesaler: { name: 'ein Geschenk vom Großhandel', text: 'Der Großhandel hat den besten Kunden des Jahres gewählt: dich.', take: 'Prämie nehmen', help: 'Rabatt verlangen' },
  graduates: { name: 'ausgelernt', text: 'Die Lehrlinge aus deinen Läden haben ihre Prüfung bestanden.', take: 'Kursgewinn nehmen', help: 'Jemanden einstellen' },
  printer: { name: 'zu viele Handzettel', text: 'Die Druckerei hat mehr Handzettel gedruckt, als du bestellt hast.', take: 'Handzettel verkaufen', help: 'Handzettel mitnehmen' },
  surveyor: { name: 'neue Karten', text: 'Das Vermessungsamt hat die Nachbarstädte kartiert.', take: 'Karte verkaufen', help: 'Karte behalten' },
  festival: { name: 'Fest auf dem Marktplatz', text: 'Das Fest des Jahres fand auf dem Marktplatz statt, den du gebaut hast.', take: 'Standmiete nehmen', help: 'Plakate mitnehmen' },
  harvest: { name: 'reiche Ernte', text: 'Die Felder brachten dieses Jahr doppelt so viel, die Lager sind voll.', take: 'Überschuss verkaufen', help: 'Billige Ware beiseitelegen' },
  architects: { name: 'Treffen der Architekten', text: 'Das Architekturbüro hat dir seine Entwürfe für die neue Stadt gezeigt.', take: 'Beratungshonorar nehmen', help: 'Entwürfe mitnehmen' },
};

const familyOpening = (id: FamilyId): { name: string; note: string } => ({ name: family[id], note: `${CHAINS[id].map((k) => building[k].name).join(', ')} und ihr Meister.` });
const specOpening = (id: FamilyId): { name: string; note: string } => {
  const shop = CHAINS[id][2];
  return { name: `Zwei Wege: ${building[shop].name}`, note: `Auf Stufe 3 wählst du: ${SPECS[shop as ShopId].map((one) => spec[one as SpecId].name).join(' oder ')}.` };
};
const specialOpening = (id: SpecialId): { name: string; note: string } => building[id];
const opening: Text['opening'] = {
  leather: familyOpening('leather'), tech: familyOpening('tech'), energy: familyOpening('energy'), auto: familyOpening('auto'), aviation: familyOpening('aviation'),
  market: specialOpening('market'), depot: specialOpening('depot'), billboard: specialOpening('billboard'), harbor: specialOpening('harbor'), cityhall: specialOpening('cityhall'),
  'spec-bread': specOpening('bread'), 'spec-coffee': specOpening('coffee'), 'spec-fashion': specOpening('fashion'), 'spec-leather': specOpening('leather'),
  'spec-tech': specOpening('tech'), 'spec-energy': specOpening('energy'), 'spec-auto': specOpening('auto'), 'spec-aviation': specOpening('aviation'),
  metro: { name: 'Großstadt', note: `Eine der Städte zur Wahl hat ${CITY_PLAN.metro.size}×${CITY_PLAN.metro.size} Bauplätze: ${CITY_PLAN.metro.days} Tage, zwei Regeln und viel Kapital, wenn du gewinnst.` },
  slot2: { name: 'Platz für zwei Meister', note: 'Du nimmst zwei Meister in jede Stadt mit.' },
  slot3: { name: 'Platz für drei Meister', note: 'Du nimmst drei Meister in jede Stadt mit.' },
};

export const german: Text = {
  building,
  land,
  rule,
  rival,
  news: newsText,
  plan,
  spec,
  reason,
  family,
  master,
  size,
  help,
  helpToday,
  event,
  opening,
  color: [
    { name: 'Rot', shape: 'Kreis' },
    { name: 'Blau', shape: 'Quadrat' },
    { name: 'Gelb', shape: 'Dreieck' },
  ],
  city: turkish.city,
  part: ['Morgen', 'Mittag', 'Abend'],
  night: 'Nacht',

  title: 'Bau die Stadt',
  loading: 'Die Stadt wird vorbereitet…',
  noScene: 'Dieses Gerät konnte die 3D-Grafik nicht starten. Aktualisiere deinen Browser und versuch es noch einmal.',
  lostScene: 'Das Bild ist stehen geblieben, es kommt gleich zurück…',
  trouble: {
    disk: 'Dieser Browser speichert nichts: Schließt du die Seite, ist die Stadt weg.',
    newer: 'Eine neuere Version des Spiels ist offen. Lade die Seite neu; was du in diesem Fenster spielst, wird nicht gespeichert.',
  },
  otherTab: 'Das Spiel ist in einem anderen Tab weitergegangen. Es läuft von dort weiter.',

  perHour: (x) => `${money(x)} / Std.`,
  dayOf: (city, day, days) => `${city} · Tag\u00a0${day}/${days}`,
  share: (x) => `Du ${x}\u00a0%`,
  shareLabel: (x, name) => `${x} Prozent der Stundeneinnahmen der Stadt gehen an dich, der Rest an ${name}`,
  shareEmpty: 'Wem wird die Stadt gehören?',
  fashionToday: (color) => `In Mode: ${color}`,
  fashionTomorrow: (color) => `Morgen: ${color}`,
  menu: 'Menü',
  report: { open: 'Problem melden', subject: 'CapitalForge Lite: Problem', prompt: 'Was hast du getan, was ist passiert, was hast du erwartet?', lang: 'Sprache', account: 'Konto', none: 'keins' },
  support: 'Support',
  privacy: 'Datenschutz',

  pickCard: 'Wähl eine Karte',
  tapLot: 'Tipp auf einen Bauplatz',
  chooseSpot: (name) => `${name}: wohin umziehen?`,
  chooseSpotNote: 'Tipp auf einen Bauplatz und sieh den Unterschied.',
  grows: 'Ausbau',
  fits: 'Passt',
  gift: '2 Stufen',
  giftNote: 'Geschenkkarte: zwei Stufen auf einmal zum Preis von einer.',
  free: 'heute gratis',
  fresh: 'Karten tauschen',
  pass: 'Runde auslassen',
  passNote: 'Geld sparen',
  extra: 'Noch eine Karte ziehen',
  extraNote: (cost) => `${cost} + Preis der Karte`,
  toNoon: 'Weiter zum Mittag',
  toEvening: 'Weiter zum Abend',
  toNight: 'Weiter zur Nacht',
  toMorning: 'Weiter zum Morgen',
  toSale: 'Stadt verkaufen',
  hoursGain: (hours, gain) => `${signed(gain)} in ${hours} Stunden`,
  tonight: 'Es ist Nacht. Die Stadt arbeitet weiter, während du schläfst.',

  perHourGain: (x) => `${signed(x)} / Std.`,
  todayGain: (x) => `An normalen Tagen. Heute ${signed(x)}`,
  price: (x) => `Kostet ${money(x)}`,
  level: (l) => `Stufe ${l}`,
  build: 'Hier bauen',
  grow: 'Ausbauen',
  poor: 'Zu wenig Geld',
  noLot: 'Kein Platz dafür',
  cancel: 'Abbrechen',
  close: 'Schließen',
  grabFlag: 'Der Bauplatz, den dein Rivale will',
  emptyLot: 'Freier Bauplatz',
  emptyLotNote: 'Hier kannst du bauen.',
  flagNote: (name) => `${name} will heute Nacht hier bauen.`,
  rivalBuilding: 'Gebäude deines Rivalen',
  rivalCopy: (name) => `Eine Kopie von: ${name}`,
  buyout: 'Kaufen und abreißen',
  buyoutNote: (cost) => `${cost} · Bauplatz wird frei`,
  move: 'Umziehen',
  moveHere: 'Hierher umziehen',
  moveNote: (left) => (left > 1 ? `heute ${left}-mal gratis` : left ? 'heute gratis' : 'heute schon umgezogen'),
  // Oran kısaltmayla bitiyor ("/ Std."): noktası cümleninki.
  rivalEarns: (rate) => `Verdient ${rate}`,
  stockHour: (x) => `Ware für ${money(x)} pro Stunde`,
  stock: (worth, rate) => `Schuhe im Wert von ${worth} auf Lager${rate > 1 ? ` (${times(rate)})` : ''}`,
  stockWait: (rate) => `Wartest du bis morgen: ${times(rate)}`,
  stockFull: 'Höher steigt der Preis nicht',
  sell: 'Ware verkaufen',
  evening: (worth) => `Bisher ${worth}, Verkauf am Abend`,
  silence: {
    house: 'Neben einem Stromnetz: schickt keine Kundschaft',
    grid: 'Häuser nebenan schicken keine Kundschaft',
    shop: 'Die Häuser nebenan schicken wegen des Stromnetzes keine Kundschaft',
  },
  noIncome: 'Verdient selbst kein Geld.',

  specTitle: (name) => `${name}: wie soll es weitergehen?`,
  specNote: 'Stufe drei ist erreicht. Wähl einen von zwei Wegen: gratis, aber für immer.',
  specNow: (delta) => `Jetzt ${signed(delta)} / Std.`,
  specDays: (delta, today) => `An normalen Tagen ${signed(delta)}, heute ${signed(today)} / Std.`,
  specToday: (delta) => `Heute ${signed(delta)} / Std.`,
  specLater: 'Einnahmen bleiben vorerst gleich',
  specSoon: 'Nach dem Bau wählst du eine Spezialisierung',
  specialise: 'Spezialisieren',
  specialiseNote: 'gratis',
  later: 'Später',
  specLast: 'Letzte Nacht: deine letzte Wahl, bevor die Stadt verkauft wird. Gratis, aber für immer.',
  specSkip: 'Ohne Wahl weiter',

  offer: (name, price) => `${name} bietet ${price} für dieses Gebäude. Gilt heute.`,
  offerLoss: (loss) => (loss >= 0.5 ? `Verkaufst du, gehört das Gebäude deinem Rivalen und dir fehlen ${money(loss)} pro Stunde.` : 'Verkaufst du, gehört das Gebäude deinem Rivalen.'),
  offerPaper: (name, building, price) => `${name} will dir für ${price} ein Gebäude abkaufen: ${building}. Davor steht ein Schild.`,
  accept: 'Gebäude verkaufen',
  paid: 'Von dir gekauft: Unter dem gezahlten Preis bekommst du es nicht zurück.',

  paper: (city) => `${city}-Post`,
  dayNo: (day) => `Tag ${day}`,
  paperNote: 'Nur eine der drei Schlagzeilen wird mittags wahr. Bereite dich auf eine vor: Trifft sie ein, wirkt sie stärker.',
  paperEarly: 'Nur eine der drei Schlagzeilen stimmt, und sie gilt sofort. Bereite dich auf eine vor: Trifft sie ein, wirkt sie stärker.',
  odds: ['starkes Gerücht', 'Gerücht', 'schwaches Gerücht'],
  oddsLabel: (chance, tag) => `${pct(chance)} · ${tag}`,
  oddsFalse: 'stimmt nicht',
  ifReady: 'Mit Vorbereitung:',
  ready: 'Du warst vorbereitet',
  nightResult: (gain) => `Über Nacht verdient: ${signed(gain)}`,
  rivalNight: (name, flagged, elsewhere) =>
    !flagged && !elsewhere ? `${name} konnte letzte Nacht nicht bauen.`
    : !elsewhere ? `${name} hat auf ${flagged > 1 ? 'beiden Bauplätzen mit Flagge' : 'dem Bauplatz mit Flagge'} gebaut.`
    : flagged ? `${name} hat auf einem Bauplatz mit Flagge gebaut, den anderen verpasst und woanders klein gebaut.`
    : `${name} hat ${elsewhere > 1 ? 'die Bauplätze' : 'den Bauplatz'} nicht bekommen und woanders klein gebaut.`,

  idlePlan: { guard: 'Heute Nacht nutzlos: Dein Rivale kann dort ohnehin nicht bauen.', poach: 'Heute Nacht nutzlos: Dein Rivale hat keine Gebäude.' },
  planTitle: 'Ein Plan für heute Nacht',
  planNote: 'Die Stadt arbeitet weiter, während du weg bist. Kein Plan kostet dich Geld.',

  sold: (city) => `${city} ist verkauft`,
  stars: (n) => plural(n, 'Stern', 'Sterne'),
  saleText: (stars, name) =>
    stars === 3 ? `${name} liegt weit zurück.` : stars === 2 ? `${name} liegt zurück. Für drei Sterne brauchst du den doppelten Wert.` : `${name} lag diesmal vorn. In der nächsten Stadt trefft ihr euch wieder.`,
  yourCity: 'Deine Stadt',
  saleHow: `Wert: dein Geld plus ${SALE_HOURS} Stunden Einnahmen.`,
  bestShop: (name, level) => `Am besten: ${name}, Stufe ${level}`,
  cards: (n) => `${n} Gebäude`,
  chains: (n) => plural(n, 'volle Kette', 'volle Ketten'),
  saleCapital: (hourly) => `Kapital. Bringt auf deiner Karte ${hourly} mehr pro Stunde.`,

  chooseCity: 'Wähl die nächste Stadt',
  chooseCityNote: 'Gelände, Regeln, Rivale und Karten sind in jeder Stadt anders. Bei einem harten Rivalen gibt es mehr Kapital, wenn du gewinnst.',
  cityFamilies: (list) => `Familien: ${list.join(', ')}`,
  citySpecials: (list) => `Besondere Gebäude: ${list.join(', ')}`,
  mapLabel: 'Gelände der Stadt',
  cityNo: (n) => `Stadt ${n}`,
  days: (n) => plural(n, 'Tag', 'Tage'),
  saleRange: (low, high) => `Bringt ${count(low)}–${count(high)} Kapital`,

  holding: 'Holding',
  toHolding: 'Zur Holding',
  backToCity: 'Zurück zur Stadt',
  citiesSold: (n) => plural(n, 'Stadt', 'Städte'),
  tabs: { next: 'Weiter', atlas: 'Karte', invest: 'Ausbau', masters: 'Meister', league: 'Liga' },
  capital: 'Kapital',
  collect: 'Abholen',
  collected: (n) => `+${count(n)} Kapital`,
  hourly: (n) => `${count(n)} pro Stunde`,
  meterNote: `Voll in ${HOLDING.hours} Stunden`,
  fullMeter: 'Voll, wächst nicht weiter',
  plus: (n) => `+${count(n)}`,

  atlasNote: (n) => `Verkaufte Städte verdienen weiter, auch wenn du weg bist: ${count(n)} Kapital pro Stunde.`,
  miniLabel: 'Die Stadt am Tag des Verkaufs',
  miniPlain: 'Eine verkaufte Stadt',

  investNote: 'Kapital öffnet neue Spielweisen. Jede macht die nächste etwas teurer.',
  investLater: 'Was du öffnest, gilt ab der nächsten Stadt.',
  investHint: 'Dein Kapital reicht für etwas Neues',
  groups: { family: 'Familien', special: 'Besondere Gebäude', rest: 'Großstadt und Meisterplätze', spec: 'Spezialisierungen' },
  openUp: 'Öffnen',
  openLabel: (name, price) => `${name}: für ${count(price)} Kapital öffnen`,
  opened: 'Offen',
  openedNow: (name, inCity) => `${name} ist offen${inCity ? ', ab der nächsten Stadt' : ''}`,
  missing: (n) => `${count(n)} fehlen`,
  needs: (id) => (id === 'family' ? `Zuerst: ${CITY_PLAN.metro.families} Familien` : `Zuerst: ${opening[id].name}`),
  readyLabel: (n) => `${n} davon bezahlbar`,

  mastersCount: (n, all) => `${n} von ${all} Meistern ${n === 1 ? 'ist' : 'sind'} bei dir.`,
  teamSize: (n) => `In jede Stadt ${n === 1 ? 'geht' : 'gehen'} höchstens ${word(n)} Meister.`,
  hireTitle: 'Wähl einen Meister',
  hireNote: 'Wen du wählst, bleibt für immer. In welche Stadt es geht, entscheidest du.',
  hireMore: (n) => `noch ${n} zur Wahl`,
  hired: (name) => `${name} ist jetzt bei dir`,
  team: 'Meister für diese Stadt',
  yourTeam: 'Deine Meister',
  teamCount: (n, max) => `${n} / ${max}`,
  idleMaster: 'In dieser Stadt nichts zu tun: Der passende Laden fehlt im Stapel.',
  helpTitle: 'Deine Hilfe ist bereit.',
  helpUsed: 'Deine Hilfe:',
  helpTwice: 'Das macht der Reporter schon jeden Morgen.',
  start: 'Los geht’s',
  otherCity: 'Andere Stadt wählen',

  moved: {
    title: 'Lite, ganz neu gebaut',
    text: 'Jetzt baust du die Stadt selbst: Karte wählen, auf einem Bauplatz bauen, Kette schließen, Stadt verkaufen.',
    account: 'Dein Ligakonto, deine Liga und deine privaten Ligen sind noch da.',
    stars: (n) => `Deine alte Holding steht mit ${count(n)} ${n === 1 ? 'Stern' : 'Sternen'} auf deiner Karte.`,
    city: 'Deine alte Stadt steht auf deiner Karte.',
    pays: (n) => `Zusammen mit deinen verkauften Städten bringt sie ${count(n)} Kapital pro Stunde.`,
    capital: 'Startkapital. Es öffnet neue Wege in deiner Holding.',
    first: 'Erste Stadt bauen',
    on: 'Weiter',
  },
  past: 'Erste Holding',

  welcome: 'Willkommen zurück',
  whileAway: 'Kapital ist zusammengekommen. Nach deiner Wahl gehört es dir.',
  capitalNow: 'Kommt sofort zu deinem Kapital.',
  helpTag: 'Hilfe',
  helpReplaced: 'Ersetzt die Hilfe, die auf dich wartet.',
  helpShop: 'Hilfe für die nächste Stadt',
  helpShopNote: 'Es gibt nichts mehr zu öffnen. Dein Kapital kauft jetzt Hilfe für den ersten Tag der nächsten Stadt, eine pro Stadt.',
  helpBuyLabel: (name) => `Hilfe „${name}“ für ${count(HOLDING.help)} Kapital kaufen`,
  helpBuy: 'Kaufen',
  helpBought: 'Bereit',

  league: {
    title: 'Stadt der Woche',
    locked: 'Die Liga öffnet, wenn du deine dritte Stadt verkauft hast.',
    lockedLeft: (n) => (n === 1 ? 'Noch eine Stadt.' : `Noch ${n} Städte.`),
    same: 'Alle spielen dieselbe Stadt: gleiches Gelände, gleiche Karten, gleiche Nachrichten.',
    once: 'Du hast einen Versuch am Tag. Dein bester Verkauf zählt.',
    elsewhere: 'Den Versuch von heute hast du auf einem anderen Gerät begonnen. Hier kannst du ihn von vorn spielen.',
    prize: `Jeder beendete Versuch bringt ${count(WEEK.prize)} Kapital.`,
    runs: (when) => `Dein Versuch läuft bis ${when}.`,
    sending: 'Dein Ergebnis wird gesendet…',
    unsent: (when) => `Dein Ergebnis konnte nicht gesendet werden. Es geht raus, sobald du online bist; du hast bis ${when} Zeit.`,
    done: (hours) => `Der Versuch von heute ist gespielt. Den nächsten gibt es in ${plural(hours, 'Stunde', 'Stunden')}.`,
    loading: 'Die Liga öffnet…',
    offline: 'Der Ligaserver ist nicht erreichbar. Was du gespielt hast, ist auf deinem Gerät sicher.',
    client: 'Eine neue Version des Spiels ist da. Lade die Seite neu.',
    server: 'Der Ligaserver wird aktualisiert. Was du gespielt hast, ist auf deinem Gerät sicher.',
    late: 'Der Tag ging zu Ende, bevor dein Ergebnis gesendet war. Ob es zählt, siehst du, sobald du online bist.',
    lost: {
      day: 'Der Tag ist vorbei und dieser Versuch verfallen. Dein neuer Versuch ist bereit.',
      used: 'Den Versuch von heute hast du auf einem anderen Gerät beendet. Der hier zählte nicht.',
      moves: 'Der Server konnte dieses Spiel nicht werten. Du kannst deinen Versuch noch einmal spielen.',
      account: 'Dein Konto wurde gelöscht und der Versuch von heute mit ihm. Deine Städte sind auf diesem Gerät sicher.',
    },
    fail: {
      offline: 'Der Ligaserver ist nicht erreichbar. Versuch es noch einmal, sobald du online bist.',
      client: 'Eine neue Version des Spiels ist da. Lade die Seite neu.',
      server: 'Der Ligaserver wird aktualisiert. Versuch es gleich noch einmal.',
      auth: 'Dein Konto wurde nicht gefunden. Versuch es noch einmal.',
      busy: 'Der Server ist gerade ausgelastet. Versuch es gleich noch einmal.',
      refused: {
        name: 'Nimm 3 bis 16 Zeichen: Buchstaben, Ziffern und Leerzeichen.',
        'name-blocked': 'Dieser Name geht nicht, nimm einen anderen.',
        code: 'Der Code passt nicht. Vielleicht ist er abgelaufen oder vertippt.',
        full: 'Diese Liga ist voll.',
        limit: 'Mehr private Ligen gehen nicht. Verlass erst eine.',
        used: 'Den Versuch von heute hast du schon gespielt.',
        locked: 'Die Liga öffnet, wenn du deine dritte Stadt verkauft hast.',
        unnamed: 'Gib zuerst den Namen ein, der in der Tabelle stehen soll.',
        save: 'Dein Spiel ist noch nicht beim Server. Versuch es noch einmal.',
        moves: 'Der Server konnte dieses Spiel nicht werten.',
        day: 'Der Tag ist vorbei und dieser Versuch verfallen.',
        run: 'Der Server kennt diesen Versuch nicht.',
      },
      other: 'Das hat nicht geklappt. Versuch es noch einmal.',
    },
    play: 'Versuch von heute spielen',
    resume: 'Weiterspielen',
    retry: 'Noch einmal versuchen',
    reload: 'Seite neu laden',
    back: 'Zurück zur Liga',

    masters: 'Meister der Woche',
    inside: 'Meister, Familien und besondere Gebäude',
    families: 'Familien',
    specials: 'Besondere Gebäude',

    nameLabel: 'Dein Name in der Tabelle',
    nameGo: 'Der Liga beitreten',
    nameSaved: (name) => `Dein Name in der Tabelle: ${name}`,

    division: ['Bronzeliga', 'Silberliga', 'Goldliga', 'Diamantliga'],
    weekLeft: (days) => (days <= 1 ? 'letzter Tag' : `noch ${days} Tage`),
    best: (value) => `Dein bester Verkauf dieser Woche: ${value}.`,
    noGroup: 'Mit deinem ersten Versuch in der Stadt der Woche kommst du in eine Gruppe.',
    ups: (n) => `Am Ende der Woche steigen die ersten ${n} auf.`,
    downs: (n) => `Die letzten ${n} steigen ab.`,
    up: 'steigt auf',
    down: 'steigt ab',
    all: (n) => `Alle zeigen (${n})`,
    you: 'du',
    none: 'noch kein Verkauf',

    clubs: 'Meine privaten Ligen',
    noLeagues: 'Tritt mit Freunden in einer Tabelle an: Gründe eine Liga und schick ihnen den Code.',
    create: 'Neue Liga',
    createLabel: 'Name der Liga',
    createGo: 'Gründen',
    enterLabel: 'Code von Freunden',
    enterGo: 'Beitreten',
    code: 'Code',
    copy: 'Code kopieren',
    copied: 'Code kopiert',
    leave: 'Verlassen',
    leaveSure: 'Sicher?',

    stars: 'Meiste Sterne',
    starsMine: (rank, stars) => `Du bist auf Platz ${rank} mit ${plural(stars, 'Stern', 'Sternen')}.`,

    account: 'Konto und Geräte',
    id: (id) => `Konto-ID: ${id}`,
    rename: 'Namen ändern',
    renameGo: 'Speichern',
    move: 'Spiel auf ein anderes Gerät bringen',
    moveNote: 'Hol dir einen Code und gib ihn auf dem anderen Gerät ein. Beide spielen dieselbe Holding.',
    moveGo: 'Code holen',
    moveCode: 'Gib diesen Code auf dem anderen Gerät ein. Er gilt 10 Minuten.',
    claimLabel: 'Code vom anderen Gerät',
    claimGo: 'Herholen',
    claimSure: 'Sicher? Die Holding auf diesem Gerät geht verloren, an ihre Stelle kommt die vom anderen Gerät.',
    claimYes: 'Ja, herholen',
    claimed: 'Deine Holding ist auf diesem Gerät',
    bring: 'Spiel von einem anderen Gerät holen',
    bringNote: 'Hol dir auf dem anderen Gerät im Tab „Liga“ unter „Konto und Geräte“ einen Code und gib ihn hier ein.',
    erase: 'Konto löschen',
    eraseNote: 'Deine Ligaergebnisse, privaten Ligen und alles auf dem Server werden gelöscht. Deine Holding bleibt auf diesem Gerät.',
    eraseSure: 'Sicher? Das lässt sich nicht rückgängig machen',
    erased: 'Dein Konto ist gelöscht',

    record: 'Dein bester Verkauf der Woche!',
    notRecord: (value) => `Dein bester dieser Woche ist ${value}, und der zählt.`,
    rank: (n) => `Du bist auf Platz ${n} in deiner Gruppe.`,
    earned: 'Kapital geht an deine Holding.',
    counted: 'Dein Ergebnis steht in der Tabelle.',
  },

  sound: 'Ton',
  soundLevels: ['Aus', 'Leise', 'Mittel', 'Laut'],
  language: 'Sprache',
  notice: {
    meter: 'Dein Kapitalspeicher ist voll',
    meterBody: (x) => `${count(x)} Kapital wartet auf dich. Es wächst erst weiter, wenn du es abholst.`,
    day: 'Ein Versuch wartet auf dich',
    dayBody: 'Dein Versuch in der Stadt der Woche ist bereit. Ungenutzt verfällt er.',
    week: 'Die Stadt der Woche endet bald',
    weekBody: 'Mit dem letzten Versuch kannst du in deiner Gruppe noch Plätze gutmachen.',
    setting: 'Mitteilungen',
    ask: 'Sollen wir dir sagen, wenn der Kapitalspeicher voll ist?',
    yes: 'Ja, bitte',
    no: 'Nein, danke',
    on: 'Gut, wir sagen dir Bescheid.',
    denied: 'Mitteilungen sind aus. Erlaube sie in den Einstellungen deines Telefons.',
  },
  textSize: 'Schriftgröße',
  textSizes: ['Normal', 'Groß', 'Sehr groß'],
  palette: 'Farben für Farbfehlsichtige',
  calm: 'Weniger Bewegung',
  buzz: 'Vibration',
  on: 'An',
  off: 'Aus',
  restart: 'Diese Stadt neu beginnen',
  restartSure: 'Sicher? Deine Gebäude in dieser Stadt verschwinden',
  skip: 'Erste Stadt überspringen',
  skipSure: 'Sicher? Die erste Stadt und ihre Lektionen enden',
  skipShort: 'Überspringen',
  skipAsk: 'Sicher? Die erste Stadt und ihre Lektionen enden.',
  skipYes: 'Ja, überspringen',
  back: 'Zurück zum Spiel',

  say: {
    hours: (hours, gain) => `${hours} Stunden vergangen: ${signed(gain)}`,
    night: (gain) => `Über Nacht ${signed(gain)}`,
    linked: (shop) => `${shop}: Ware kommt jetzt aus deinem eigenen Gebäude`,
    full: (shop) => `Volle Kette! ${shop}: vom Feld bis zur Theke alles deins`,
    claimed: 'Du hast dir den Bauplatz deines Rivalen geschnappt',
    bought: 'Das Gebäude deines Rivalen ist weg, der Bauplatz ist frei',
    dealt: (building, cash) => `${building} verkauft: ${signed(cash)}`,
    special: (building, spec) => `${building} ist jetzt spezialisiert: ${spec}`,
    refused: { cash: 'Zu wenig Geld', tile: 'Hier geht das nicht', shore: 'Nur am Ufer möglich', only: 'Nur einmal pro Stadt: Bau das vorhandene aus' },
    news: (name, effect) => `${name}! ${effect}`,
  },

  tile: {
    row: (row, column) => `Reihe ${row}, Bauplatz ${column}`,
    mine: (name, level, rate) => `${name}, Stufe ${level}, ${rate}`,
    rival: 'Gebäude deines Rivalen',
    flag: 'dein Rivale baut heute Nacht hier',
    offer: (price) => `dein Rivale bietet ${price}`,
    spec: (name) => `Spezialisierung ${name}`,
    empty: 'frei',
  },
  board: 'Stadtplan',
  cardLabel: (name, price, note) => `${name}, ${price}. ${note}`,

  lesson: {
    pickCard: 'Wähl eine Karte und tipp dann auf einen Bauplatz.',
    neighbour: 'Die Mühle liefert Mehl an die Bäckerei. Bau sie auf einen Bauplatz neben der Bäckerei.',
    chain: 'Gebäude nebeneinander helfen sich. Halt die Karte über einen Bauplatz und sieh, was sie bringt.',
    noon: 'Während die Stadt arbeitet, kommt Geld herein. Geh in der Zeit weiter, dann gibt es eine neue Karte.',
    paper: 'Ab heute gibt es jeden Morgen eine Zeitung. Bereite dich auf eine Schlagzeile vor: Wird sie mittags wahr, verdienst du mehr.',
    flag: 'Rote Flagge: Dein Rivale baut heute Nacht dort. Du kannst dir den Bauplatz vorher schnappen.',
    plan: 'Letzter Tag! Heute Nacht wählst du einen Plan, dann wird die Stadt verkauft.',
  },
};
