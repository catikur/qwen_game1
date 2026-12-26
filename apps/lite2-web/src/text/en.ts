/** İngilizce sözlük: `tr.ts` ile aynı şekil. Terimler: plot (arsa), shop (dükkân), factory (işleme), master (usta), specialty (uzmanlık). */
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

const { count, money, pct, percent: add, signed, times } = formatOf('en');
const news = (id: NewsId, ready: 0 | 1): string => times(NEWS[id].times![ready]);
const NUMBER = ['', 'one', 'two', 'three', 'four', 'five'];
const word = (n: number): string => NUMBER[n] ?? String(n);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

const building: Text['building'] = {
  wheat: { name: 'Wheat Field', note: `Wheat for the Mill. ${times(EFFECT.soil)} on fertile soil.` },
  mill: { name: 'Mill', note: 'Gives flour to the Bakery next to it.' },
  bakery: { name: 'Bakery', note: `Homes next to it bring ${add(EFFECT.houseBakery)} customers.` },
  coffeefarm: { name: 'Coffee Garden', note: `Beans for the Roastery. ${times(EFFECT.soil)} on a hill.` },
  roast: { name: 'Roastery', note: 'Gives coffee to the Café next to it.' },
  cafe: { name: 'Café', note: `Each different shop next to it: ${add(EFFECT.cafeOtherShop)}.` },
  cotton: { name: 'Cotton Field', note: `For the Textile Mill. ${times(EFFECT.soil)} on fertile soil.` },
  textile: { name: 'Textile Mill', note: 'Gives fabric to the Boutique next to it.' },
  boutique: { name: 'Boutique', note: `Sells ${times(FASHION.match)} when its color is in fashion.` },
  ranch: { name: 'Cattle Ranch', note: `Hides for the Tannery. ${times(EFFECT.soil)} in a grove.` },
  tannery: { name: 'Tannery', note: 'Gives leather to the Shoe Shop next to it.' },
  shoe: { name: 'Shoe Shop', note: 'Stocks up. The price rises while you wait.' },
  house: { name: 'Homes', note: `${add(EFFECT.houseShop)} customers for the shops next to them.` },
  park: { name: 'Park', note: `Shops next to it ${add(EFFECT.parkShop)}, Homes ${add(EFFECT.parkHouse)}.` },
  turbine: { name: 'Wind Turbine', note: `Every building next to it ${add(EFFECT.turbine)}. Hills: double.` },
  market: { name: 'Street Market', note: 'Earns from each kind of shop next to it.' },
  silicon: { name: 'Silicon Quarry', note: `For the Chip Factory. ${times(EFFECT.soil)} on a hill.` },
  chipfab: { name: 'Chip Factory', note: 'Gives chips to the Tech Shop next to it.' },
  electronics: { name: 'Tech Shop', note: 'Once a day, one card builds two levels.' },
  solar: { name: 'Solar Farm', note: `For the Power Grid. ${times(EFFECT.soil)} on fertile soil.` },
  grid: { name: 'Power Grid', note: `Factories within 2 plots ${add(EFFECT.power)}. Homes hate it.` },
  powershop: { name: 'Energy Shop', note: 'Gets power from the Power Grid next to it.' },
  mine: { name: 'Mine', note: `Metal for the Parts Factory. ${times(EFFECT.soil)} on a hill.` },
  parts: { name: 'Parts Factory', note: 'Gives parts to the Car Dealer next to it.' },
  dealer: { name: 'Car Dealer', note: `Sells in the evening. Other factories: ${add(EFFECT.dealerKinds)}.` },
  alloy: { name: 'Alloy Plant', note: `For the Assembly Line. ${times(EFFECT.soil)} on a main road.` },
  assembly: { name: 'Assembly Line', note: 'Gives planes to the Airline next to it.' },
  airline: { name: 'Airline', note: `One per city. Each kind of shop: ${add(EFFECT.airlineKinds)}.` },
  depot: { name: 'Warehouse', note: 'Buildings touching it are linked in chains.' },
  billboard: { name: 'Billboard', note: `Shops in its row and column: ${add(EFFECT.billboard)}.` },
  harbor: { name: 'Harbor', note: `Shore only. Every shop ${add(EFFECT.harbor)}.` },
  cityhall: { name: 'City Hall', note: 'One per city. One more move every day.' },
};

const land: Text['land'] = {
  water: { name: 'Shore', note: `You can’t build here. A Café or Homes next to it earn ${add(EFFECT.shore)}.` },
  plaza: { name: 'Town square', note: `A shop built here earns ${add(EFFECT.plaza)}.` },
  fertile: { name: 'Fertile soil', note: `Wheat Fields, Cotton Fields and Solar Farms earn ${times(EFFECT.soil)} here.` },
  hill: { name: 'Hill', note: `Coffee Gardens, Mines and Silicon Quarries earn ${times(EFFECT.soil)} here. A Wind Turbine counts double.` },
  grove: { name: 'Grove', note: `Cattle Ranches earn ${times(EFFECT.soil)} here. A Park counts double.` },
  road: { name: 'Main road', note: `A shop built here earns ${add(EFFECT.road)}, an Alloy Plant ${times(EFFECT.soil)}.` },
};

const rule: Text['rule'] = {
  vertical: { name: 'Vertical city', note: `Upgrading buildings costs ${pct(1 - RULE_EFFECT.verticalUpgrade)} less.` },
  green: { name: 'Green council', note: 'Parks count double.' },
  guild: { name: 'Shopkeepers’ guild', note: `Every different kind of shop in the city gives all shops ${add(EFFECT.guild)}.` },
  industrial: { name: 'Industrial zone', note: `A shop with its whole chain in your hands has a margin of ${pct(MARGIN.industrial)} instead of ${pct(MARGIN.full)}.` },
  nightlife: { name: 'Nightlife', note: `Nights last ${add(RULE_EFFECT.nightlife - 1)} longer: everyone earns more.` },
  openmarket: { name: 'Open market', note: 'Building many of the same shop splits customers only half as much.' },
  housing: { name: 'Housing drive', note: 'Homes send twice as many customers.' },
  seaside: { name: 'Waterfront plan', note: `Every shop on the shore earns ${add(EFFECT.seaside)}.` },
  workshops: { name: 'Industry grant', note: `Fields and factories earn ${times(RULE_EFFECT.workshops)} themselves.` },
  terrace: { name: 'Shopping street', note: `Every building of yours next to a shop gives it ${add(EFFECT.terrace)}.` },
  fair: { name: 'Fair', note: `Drawing an extra card costs ${pct(1 - RULE_EFFECT.fair)} less.` },
  earlynews: { name: 'Early edition', note: 'The paper’s story doesn’t wait for noon: it comes true in the morning.' },
};

const rival: Text['rival'] = {
  kemal: { name: 'Kemal Doruk', job: 'contractor', note: 'Grabs the town square and the plots next to your buildings.' },
  deniz: { name: 'Deniz Yalın', job: 'marketer', note: `Builds next to your shops and steals customers: ${add(EFFECT.denizBoard)}.` },
  aras: { name: 'Aras Tunç', job: 'operations engineer', note: 'Copies your biggest shop, so your customers split.' },
  selin: { name: 'Selin Aktaş', job: 'grocer’s apprentice', note: `Builds cheap and often. Buildings side by side give each other ${add(RIVAL.pair)}.` },
  ela: { name: 'Ela Berk', job: 'financier', note: 'Builds every other night. On the other days, wants to buy one of your buildings.' },
  can: { name: 'Can Oral', job: 'startup founder', note: 'Builds nothing for two nights, then two at a time on the last two. The buildings earn a lot.' },
};

const newsText: Text['news'] = {
  cold: { name: 'Sudden cold snap', plain: `Cafés ${news('cold', 0)}`, ready: `Cafés ${news('cold', 1)}` },
  school: { name: 'Back to school', plain: `Shoes are worth ${news('school', 0)}`, ready: `Shoes are worth ${news('school', 1)}` },
  fashionweek: { name: 'Fashion week is in town', plain: `Boutiques ${news('fashionweek', 0)}`, ready: `Boutiques ${news('fashionweek', 1)}` },
  flour: { name: 'Flour prices jump', plain: `Bakeries with their own flour ${news('flour', 0)}, the others can’t sell`, ready: `Bakeries with their own flour ${news('flour', 1)}, the others aren’t affected` },
  harvest: { name: 'Bumper harvest', plain: `Shops with their whole chain in your hands ${news('harvest', 0)}`, ready: `Shops with their whole chain in your hands ${news('harvest', 1)}` },
  festival: { name: 'Festival in the park', plain: `Shops next to a Park ${news('festival', 0)}`, ready: `Shops next to a Park ${news('festival', 1)}` },
  tourists: { name: 'Tour buses at the shore', plain: `Buildings by the water ${news('tourists', 0)}`, ready: `Buildings by the water ${news('tourists', 1)}` },
  storm: { name: 'A storm is coming', plain: `Buildings next to a Wind Turbine ${news('storm', 0)}`, ready: `Buildings next to a Wind Turbine ${news('storm', 1)}` },
  critic: { name: 'A famous critic is in town', plain: `Your top-earning shop ${news('critic', 0)}`, ready: `Your top-earning shop ${news('critic', 1)}` },
  subsidy: { name: 'The city hands out grants', plain: 'Cards are half price until the end of the day', ready: `Cards cost ${pct(1 - NEWS.subsidy.times![1])} less until the end of the day` },
  strike: { name: 'Truckers on strike', plain: `No deliveries: every shop buys on the market (margin ${pct(MARGIN.bought)})`, ready: `You aren’t affected, and your shops get ${add(NEWS.strike.times![1] - 1)}` },
  crunch: { name: 'Your rival is short of cash', plain: 'Your rival can’t build tonight', ready: 'Your rival can’t build tonight, and their buildings are half price' },
  launch: { name: 'A new phone is out', plain: `Tech Shops ${news('launch', 0)}`, ready: `Tech Shops ${news('launch', 1)}` },
  heatwave: { name: 'Heat wave, AC on full', plain: `Energy Shops ${news('heatwave', 0)}`, ready: `Energy Shops ${news('heatwave', 1)}` },
  autoshow: { name: 'The auto show opens', plain: `Car Dealers sell ${news('autoshow', 0)} this evening`, ready: `Car Dealers sell ${news('autoshow', 1)} this evening` },
  holiday: { name: 'Holiday rush, planes are full', plain: `Airline ${news('holiday', 0)}`, ready: `Airline ${news('holiday', 1)}` },
  movein: { name: 'New neighbors move in', plain: `Shops next to Homes ${news('movein', 0)}`, ready: `Shops next to Homes ${news('movein', 1)}` },
  bazaar: { name: 'The great bazaar is on', plain: `Street Markets ${news('bazaar', 0)}`, ready: `Street Markets ${news('bazaar', 1)}` },
  stockup: { name: 'Everyone is stocking up', plain: `Shops supplied through a Warehouse ${news('stockup', 0)}`, ready: `Shops supplied through a Warehouse ${news('stockup', 1)}` },
  campaign: { name: 'Everyone talks about the ads', plain: `Shops a Billboard can see ${news('campaign', 0)}`, ready: `Shops a Billboard can see ${news('campaign', 1)}` },
  cruise: { name: 'A cruise ship is docking', plain: `If you have a Harbor, all shops ${news('cruise', 0)}`, ready: `If you have a Harbor, all shops ${news('cruise', 1)}` },
  concert: { name: 'Concert at City Hall', plain: `Buildings next to City Hall ${news('concert', 0)}`, ready: `Buildings next to City Hall ${news('concert', 1)}` },
  smallshops: { name: 'Small Business Day', plain: `Level 1 shops ${news('smallshops', 0)}`, ready: `Level 1 shops ${news('smallshops', 1)}` },
  parade: { name: 'Holiday parade', plain: `Shops on the town square and main roads ${news('parade', 0)}`, ready: `Shops on the town square and main roads ${news('parade', 1)}` },
};

const plan: Text['plan'] = {
  shift: { name: 'Night shift', note: `You earn ${add(PLAN_EFFECT.shift - 1)} tonight.` },
  guard: { name: 'Plot guard', note: `The flagged plot is safe. Your rival builds elsewhere, ${pct(1 - RIVAL.displaced)} smaller.` },
  scout: { name: 'Market research', note: `Every hand tomorrow has ${word(PLAN_EFFECT.scoutCards)} cards instead of three.` },
  flyers: { name: 'Flyers', note: `All shops ${add(EFFECT.flyers)} tomorrow.` },
  wholesale: { name: 'Wholesale deal', note: `Cards cost ${pct(1 - PLAN_EFFECT.wholesalePrice)} less tomorrow.` },
  tip: { name: 'Friendly reporter', note: 'Tomorrow’s paper comes with one of the false headlines crossed out.' },
  training: { name: 'Training night', note: 'You get an extra gift card tomorrow: it builds two levels at once.' },
  poach: { name: 'Your rival’s customers', note: `You take ${pct(PLAN_EFFECT.poach)} of what your rival earns tonight.` },
};

const spec: Text['spec'] = {
  palace: { name: 'Royal bakery', note: `Earns ${times(SPEC_EFFECT.palace)} if its whole chain is yours.` },
  local: { name: 'Corner bakery', note: `Brings ${add(SPEC_EFFECT.local)} customers to other shops next to it.` },
  library: { name: 'Book café', note: `Gets ${add(SPEC_EFFECT.library)} more from every different shop next to it.` },
  takeaway: { name: 'Takeaway', note: `Gives other shops up to ${SPEC_EFFECT.takeawayReach} plots away ${add(SPEC_EFFECT.takeaway)}.` },
  couture: { name: 'Couture', note: `In fashion, it sells ${times(SPEC_EFFECT.couture)} instead of ${times(FASHION.match)}. Doesn’t count when the city is sold.` },
  basics: { name: 'Everyday wear', note: `Ignores fashion and sells ${times(SPEC_EFFECT.basics)} every day. Counts when the city is sold.` },
  bespoke: { name: 'Made to measure', note: `Its stock gains value for up to ${WHOLESALE_LONG.length - 1} days, ${times(WHOLESALE_LONG.at(-1)!)} at most.` },
  sport: { name: 'Sneakers', note: `Keeps no stock. Sells for cash every hour and earns ${times(SPEC_EFFECT.sport)}.` },
  lab: { name: 'Lab', note: `Gives ${SPEC_EFFECT.lab} gift cards a day instead of one.` },
  online: { name: 'Online store', note: `Always earns ${add(SPEC_EFFECT.online)}.` },
  greenpower: { name: 'Green power', note: `Every Solar Farm and Wind Turbine in the city gives it ${add(SPEC_EFFECT.greenpower)}.` },
  charger: { name: 'Charging station', note: `Gives every building of yours next to it ${add(SPEC_EFFECT.charger)}.` },
  gallery: { name: 'Showroom', note: `Every other kind of factory gives it ${add(SPEC_EFFECT.gallery)} instead of ${add(EFFECT.dealerKinds)}.` },
  fleet: { name: 'Fleet sales', note: `Every other shop of yours in the city gives it ${add(SPEC_EFFECT.fleet)}.` },
  hub: { name: 'Transfer hub', note: `Gives all other shops in the city ${add(SPEC_EFFECT.hub)}.` },
  charter: { name: 'Charter flights', note: `Every other kind of shop gives it ${add(SPEC_EFFECT.charter)} instead of ${add(EFFECT.airlineKinds)}.` },
};

function reason({ code, how, value }: Reason): string {
  switch (code) {
    case 'marginBought': return `Goods from the market: margin ${pct(value)}`;
    case 'marginPartial': return `Goods from your own building: margin ${pct(value)}`;
    case 'marginFull': return `Full chain: margin ${pct(value)}`;
    case 'strike': return `Strike, goods from the market: margin ${pct(value)}`;
    case 'delivery': return `Big supplier ${add(value)}`;
    case 'plaza': return `Town square ${add(value)}`;
    case 'road': return `Main road ${add(value)}`;
    case 'soil': return `Favorite soil ${times(value)}`;
    case 'shore': return `Shore ${add(value)}`;
    case 'house': return `Homes ${add(value)}`;
    case 'park': return `Park ${add(value)}`;
    case 'turbine': return `Wind Turbine ${add(value)}`;
    case 'otherShop': return `Shop next door ${add(value)}`;
    case 'flour': return `Flour from the Mill ${add(value)}`;
    case 'goods': return `Goods from the family next door ${add(value)}`;
    case 'depot': return `Goods through the Warehouse ${add(value)}`;
    case 'power': return `Electricity from the Grid ${add(value)}`;
    case 'billboard': return `Billboard ${add(value)}`;
    case 'harbor': return `Harbor ${add(value)}`;
    case 'processKinds': return `Other factories in the city ${add(value)}`;
    case 'shopKinds': return `Other shops in the city ${add(value)}`;
    case 'color': return value >= 1 ? `Color of the day ${times(value)}` : `Another color is in fashion ${times(value)}`;
    case 'crowd': return `Customers split ${add(value - 1)}`;
    case 'guild': return `Shopkeepers’ guild ${add(value)}`;
    case 'marketKinds': return value ? `${plural(value, 'kind')} of shop next to it ${times(value)}` : 'No shop next to it';
    case 'denizBoard': return `Deniz’s building ${add(value)}`;
    case 'master': return `Master ${add(value)}`;
    case 'flyers': return `Flyers ${add(value)}`;
    case 'seaside': return `Waterfront plan ${add(value)}`;
    case 'terrace': return `Shopping street ${add(value)}`;
    case 'workshops': return `Industry grant ${times(value)}`;
    case 'spec': return `Its specialty ${how === 'times' ? times(value) : add(value)}`;
    case 'specNear': return `Specialist next door ${add(value)}`;
    case 'news': return value ? `News ${times(value)}` : 'News: can’t sell today';
  }
}

const family: Text['family'] = { bread: 'Bread', coffee: 'Coffee', fashion: 'Fashion', leather: 'Leather', tech: 'Technology', energy: 'Energy', auto: 'Cars', aviation: 'Aviation' };

const more = (who: string): string => `${who} earn ${pct(EFFECT.master)} more.`;
const master: Text['master'] = {
  baker: { name: 'Master baker', note: more('Bakeries') },
  barista: { name: 'Barista', note: more('Cafés') },
  tailor: { name: 'Tailor', note: more('Boutiques') },
  cobbler: { name: 'Cobbler', note: more('Shoe Shops') },
  coder: { name: 'Programmer', note: more('Tech Shops') },
  electrician: { name: 'Electrician', note: more('Energy Shops') },
  mechanic: { name: 'Mechanic', note: more('Car Dealers') },
  pilot: { name: 'Captain', note: more('Airlines') },
  architect: { name: 'Architect', note: `You start each city with ${plural(MASTER_EFFECT.architectBuildings, 'building')} in place.` },
  estate: { name: 'Real estate agent', note: `Move ${MASTER_EFFECT.estateMoves} buildings a day. Rival buildings cost ${pct(1 - MASTER_EFFECT.estateBuyout)} less.` },
  accountant: { name: 'Accountant', note: `All cards cost ${pct(1 - MASTER_EFFECT.accountantPrice)} less.` },
  journalist: { name: 'Reporter', note: 'Every morning, one of the false headlines comes crossed out.' },
  foreman: { name: 'Foreman', note: `Cards for buildings that supply shops cost ${pct(1 - MASTER_EFFECT.foremanPrice)} less.` },
  trader: { name: 'Broker', note: `The first extra card you draw each day costs ${pct(1 - MASTER_EFFECT.traderPrice)} less.` },
  nightowl: { name: 'Night manager', note: `You earn ${pct(MASTER_EFFECT.nightowl - 1)} more at night. Your rival doesn’t.` },
  lawyer: { name: 'Lawyer', note: 'Your rival can’t flag plots next to your buildings while others are free.' },
};

const size: Text['size'] = {
  town: { name: 'Town', rival: 'easygoing rival' },
  city: { name: 'City', rival: 'tough rival' },
  metro: { name: 'Metropolis', rival: 'tough rival' },
};

const helpOf = (first: string, paper: string): Record<HelpId, string> => ({
  scout: `${first}: every hand has ${word(PLAN_EFFECT.scoutCards)} cards`,
  flyers: `${first}: all shops ${add(EFFECT.flyers)}`,
  wholesale: `${first}: cards cost ${pct(1 - PLAN_EFFECT.wholesalePrice)} less`,
  tip: `${paper}: one of the false headlines is crossed out`,
  training: `${first}: a gift card that builds two levels at once`,
});
const help = helpOf('Next city, first day', 'Next city, first paper');
const helpToday = helpOf('Today', 'Today’s paper');

const event: Text['event'] = {
  newspaper: { name: 'your friend at the paper', text: 'The city’s newspaper sold you its ad space for the year. The reporter owes you a favor, too.', take: 'Take the ad money', help: 'Ask for the favor' },
  wholesaler: { name: 'a gift from the wholesaler', text: 'The wholesaler picked this year’s best customer: you.', take: 'Take the bonus', help: 'Ask for a discount' },
  graduates: { name: 'apprentices no more', text: 'The apprentices trained in your shops have earned their certificates.', take: 'Take the course profits', help: 'Hire one of them' },
  printer: { name: 'too many flyers', text: 'The printer ran off more flyers than you ordered.', take: 'Sell the flyers', help: 'Take the flyers along' },
  surveyor: { name: 'new maps', text: 'The surveyor has mapped the neighboring cities.', take: 'Sell the map', help: 'Keep the map' },
  festival: { name: 'festival on the square', text: 'This year’s festival was held on the square you built.', take: 'Collect the stall rent', help: 'Take the posters along' },
  harvest: { name: 'a rich harvest', text: 'The fields gave twice as much this year and the warehouses are full.', take: 'Sell the surplus', help: 'Set aside cheap goods' },
  architects: { name: 'the architects’ meeting', text: 'The architects showed you what they have drawn for the new city.', take: 'Take the consulting fee', help: 'Take the drawings' },
};

const familyOpening = (id: FamilyId): { name: string; note: string } => ({ name: family[id], note: `${CHAINS[id].map((k) => building[k].name).join(', ')} and their master.` });
const specOpening = (id: FamilyId): { name: string; note: string } => {
  const shop = CHAINS[id][2];
  return { name: `${building[shop].name} specialties`, note: `Pick one at level 3: ${SPECS[shop as ShopId].map((one) => spec[one as SpecId].name).join(' or ')}.` };
};
const specialOpening = (id: SpecialId): { name: string; note: string } => building[id];
const opening: Text['opening'] = {
  leather: familyOpening('leather'), tech: familyOpening('tech'), energy: familyOpening('energy'), auto: familyOpening('auto'), aviation: familyOpening('aviation'),
  market: specialOpening('market'), depot: specialOpening('depot'), billboard: specialOpening('billboard'), harbor: specialOpening('harbor'), cityhall: specialOpening('cityhall'),
  'spec-bread': specOpening('bread'), 'spec-coffee': specOpening('coffee'), 'spec-fashion': specOpening('fashion'), 'spec-leather': specOpening('leather'),
  'spec-tech': specOpening('tech'), 'spec-energy': specOpening('energy'), 'spec-auto': specOpening('auto'), 'spec-aviation': specOpening('aviation'),
  metro: { name: 'Metropolis', note: `One of the cities on offer has ${CITY_PLAN.metro.size}×${CITY_PLAN.metro.size} plots: ${CITY_PLAN.metro.days} days, two rules and a lot of capital if you win.` },
  slot2: { name: 'Second master slot', note: 'You take two masters to each city.' },
  slot3: { name: 'Third master slot', note: 'You take three masters to each city.' },
};

export const english: Text = {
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
    { name: 'red', shape: 'circle' },
    { name: 'blue', shape: 'square' },
    { name: 'yellow', shape: 'triangle' },
  ],
  city: turkish.city,
  part: ['Morning', 'Noon', 'Evening'],
  night: 'Night',

  title: 'Build the city',
  loading: 'Getting the city ready…',
  noScene: 'This device couldn’t start 3D graphics. Update your browser and try again.',
  lostScene: 'The picture froze, it’s coming back…',
  trouble: {
    disk: 'This browser doesn’t keep saved games: the city is gone when you close the page.',
    newer: 'A newer version of the game is open. Reload the page; what you play in this window isn’t saved.',
  },
  otherTab: 'The game moved on in another tab. It continues from there.',

  perHour: (x) => `${money(x)} an hour`,
  dayOf: (city, day, days) => `${city} · day\u00a0${day}/${days}`,
  share: (x) => `You ${x}%`,
  shareLabel: (x, name) => `You make ${x} percent of the city’s hourly income, your rival ${name} makes the rest`,
  shareEmpty: 'Whose city will it be?',
  fashionToday: (color) => `In fashion: ${color}`,
  fashionTomorrow: (color) => `Tomorrow: ${color}`,
  menu: 'Menu',
  report: { open: 'Report a problem', subject: 'CapitalForge Lite: problem', prompt: 'What did you do, what happened, what did you expect?', lang: 'Language', account: 'Account', none: 'none' },
  support: 'Support',
  privacy: 'Privacy',

  pickCard: 'Pick a card',
  tapLot: 'Tap a plot',
  chooseSpot: (name) => `Move the ${name} where?`,
  chooseSpotNote: 'Tap a plot to see the difference.',
  grows: 'Upgrade',
  fits: 'Fits',
  gift: '2 levels',
  giftNote: 'Gift card: two levels at once for the price of one.',
  free: 'free today',
  fresh: 'Swap cards',
  pass: 'Skip this round',
  passNote: 'save your cash',
  extra: 'Draw another card',
  extraNote: (cost) => `${cost} + the card’s price`,
  toNoon: 'On to noon',
  toEvening: 'On to evening',
  toNight: 'On to night',
  toMorning: 'On to morning',
  toSale: 'Sell the city',
  hoursGain: (hours, gain) => `${signed(gain)} in ${hours} hours`,
  tonight: 'Night has come. The city keeps working while you sleep.',

  perHourGain: (x) => `${signed(x)} / hour`,
  todayGain: (x) => `On a normal day. Today ${signed(x)}`,
  price: (x) => `Costs ${money(x)}`,
  level: (l) => `level ${l}`,
  build: 'Build here',
  grow: 'Upgrade',
  poor: 'Not enough cash',
  noLot: 'No room for it',
  cancel: 'Cancel',
  close: 'Close',
  grabFlag: 'The plot your rival wants',
  emptyLot: 'Empty plot',
  emptyLotNote: 'You can build here.',
  flagNote: (name) => `${name} wants to build here tonight.`,
  rivalBuilding: 'Your rival’s building',
  rivalCopy: (name) => `A copy of your ${name}`,
  buyout: 'Buy and tear down',
  buyoutNote: (cost) => `${cost} · frees the plot`,
  move: 'Move',
  moveHere: 'Move here',
  moveNote: (left) => (left > 1 ? `${left} free moves today` : left ? 'free today' : 'already moved today'),
  rivalEarns: (rate) => `Earns ${rate}.`,
  stockHour: (x) => `${money(x)} of goods an hour`,
  stock: (worth, rate) => `Shoes worth ${worth} in stock${rate > 1 ? ` (${times(rate)})` : ''}`,
  stockWait: (rate) => `Wait until tomorrow: ${times(rate)}`,
  stockFull: 'The price is at its peak',
  sell: 'Sell the stock',
  evening: (worth) => `${worth} so far, sold in the evening`,
  silence: {
    house: 'Next to a Power Grid: sends no customers',
    grid: 'Homes next to it send no customers',
    shop: 'The Homes next to it send no customers because of the Power Grid',
  },
  noIncome: 'Earns nothing by itself.',

  specTitle: (name) => `${name}: which way should it grow?`,
  specNote: 'It reached level three. Pick one of two paths: free, but for good.',
  specNow: (delta) => `Now ${signed(delta)} / hour`,
  specDays: (delta, today) => `${signed(delta)} on a normal day, ${signed(today)} / hour today`,
  specToday: (delta) => `Today ${signed(delta)} / hour`,
  specLater: 'Income stays the same for now',
  specSoon: 'Build it, then pick a specialty',
  specialise: 'Specialize',
  specialiseNote: 'free',
  later: 'Later',
  specLast: 'Last night: your last chance to choose before the city is sold. Free, but for good.',
  specSkip: 'Go on without one',

  offer: (name, price) => `${name} offers ${price} for this building. Good for today.`,
  offerLoss: (loss) => (loss >= 0.5 ? `If you sell, the building is theirs and you lose ${money(loss)} an hour.` : 'If you sell, the building is theirs.'),
  offerPaper: (name, building, price) => `${name} wants to buy your ${building} for ${price}. There’s a sign in front of the building.`,
  accept: 'Sell the building',
  paid: 'Bought from you: your rival won’t give it back for less than they paid.',

  paper: (city) => `The ${city} Post`,
  dayNo: (day) => `Day ${day}`,
  paperNote: 'Only one of the three headlines comes true at noon. Prepare for one: if it’s the one, it hits harder.',
  paperEarly: 'Only one of the three headlines is true, and it comes true right away. Prepare for one: if it’s the one, it hits harder.',
  odds: ['strong rumor', 'rumor', 'weak rumor'],
  oddsLabel: (chance, tag) => `${Math.round(chance * 100)}% · ${tag}`,
  oddsFalse: 'not true',
  ifReady: 'If you prepare:',
  ready: 'You were ready',
  nightResult: (gain) => `You made ${signed(gain)} overnight`,
  rivalNight: (name, flagged, elsewhere) =>
    !flagged && !elsewhere ? `${name} couldn’t build last night.`
    : !elsewhere ? `${name} built on ${flagged > 1 ? 'both flagged plots' : 'the flagged plot'}.`
    : flagged ? `${name} built on one flagged plot, lost the other and built small elsewhere.`
    : `${name} didn’t get the ${elsewhere > 1 ? 'plots' : 'plot'} and built small elsewhere.`,

  idlePlan: { guard: 'No use tonight: your rival can’t build on the flagged plot anyway.', poach: 'No use tonight: your rival has no buildings.' },
  planTitle: 'A plan for tonight',
  planNote: 'The city keeps working while you’re away. No plan ever loses money.',

  sold: (city) => `${city} is sold`,
  stars: (n) => plural(n, 'star'),
  saleText: (stars, name) =>
    stars === 3 ? `${name} was left far behind.` : stars === 2 ? `${name} was left behind. Three stars take twice your rival’s value.` : `${name} came out ahead this time. You’ll meet again in the next city.`,
  yourCity: 'Your city',
  saleHow: `Value: your cash plus ${SALE_HOURS} hours of income.`,
  bestShop: (name, level) => `Best: ${name}, level ${level}`,
  cards: (n) => plural(n, 'building'),
  chains: (n) => plural(n, 'full chain'),
  saleCapital: (hourly) => `capital. Earns ${hourly} more an hour on your map.`,

  chooseCity: 'Pick the next city',
  chooseCityNote: 'Land, rules, rival and cards differ in every city. A tough rival’s city pays more capital if you win.',
  cityFamilies: (list) => `Families: ${list.join(', ')}`,
  citySpecials: (list) => `Special buildings: ${list.join(', ')}`,
  mapLabel: 'The city’s land',
  cityNo: (n) => `City ${n}`,
  days: (n) => plural(n, 'day'),
  saleRange: (low, high) => `Sells for ${count(low)}–${count(high)} capital`,

  holding: 'Holding',
  toHolding: 'Go to the holding',
  backToCity: 'Back to the city',
  citiesSold: (n) => (n === 1 ? '1 city' : `${n} cities`),
  tabs: { next: 'Next', atlas: 'Map', invest: 'Invest', masters: 'Masters', league: 'League' },
  capital: 'Capital',
  collect: 'Collect',
  collected: (n) => `+${count(n)} capital`,
  hourly: (n) => `${count(n)} an hour`,
  meterNote: `Full in ${HOLDING.hours} hours`,
  fullMeter: 'Full, no longer growing',
  plus: (n) => `+${count(n)}`,

  atlasNote: (n) => `The cities you sold keep earning while you’re away: ${count(n)} capital an hour.`,
  miniLabel: 'The city on the day it was sold',
  miniPlain: 'A city you sold',

  investNote: 'Capital opens new ways to play. Each one makes the next a little more expensive.',
  investLater: 'What you open counts from the next city on.',
  investHint: 'You have enough capital to open something new',
  groups: { family: 'Families', special: 'Special buildings', rest: 'Metropolis and master slots', spec: 'Specialties' },
  openUp: 'Open',
  openLabel: (name, price) => `Open ${name} for ${count(price)} capital`,
  opened: 'Opened',
  openedNow: (name, inCity) => `${name} opened${inCity ? ', from the next city on' : ''}`,
  missing: (n) => `${count(n)} short`,
  needs: (id) => (id === 'family' ? `First: ${CITY_PLAN.metro.families} families` : `First: ${opening[id].name}`),
  readyLabel: (n) => `${n} you can afford`,

  mastersCount: (n, all) => `${n} of ${all} masters ${n === 1 ? 'is' : 'are'} with you.`,
  teamSize: (n) => `At most ${word(n)} ${n === 1 ? 'master goes' : 'masters go'} to each city.`,
  hireTitle: 'Pick a master',
  hireNote: 'The master you pick stays for good. You decide which city they go to.',
  hireMore: (n) => (n === 1 ? '1 pick left' : `${n} picks left`),
  hired: (name) => `${name} is with you now`,
  team: 'Masters to take along',
  yourTeam: 'Your masters',
  teamCount: (n, max) => `${n} / ${max}`,
  idleMaster: 'No work in this city: their shop isn’t in the deck.',
  helpTitle: 'Your help is ready.',
  helpUsed: 'Your help:',
  helpTwice: 'The Reporter already does that every morning.',
  start: 'Start',
  otherCity: 'Pick another city',

  moved: {
    title: 'Lite, rebuilt from scratch',
    text: 'Now you build the city yourself: pick a card, build on a plot, complete the chain, sell the city.',
    account: 'Your league account, division and private leagues are all here.',
    stars: (n) => `Your old holding is on your map with its ${count(n)} ${n === 1 ? 'star' : 'stars'}.`,
    city: 'Your old city is on your map.',
    pays: (n) => `Together with the cities you sell, it earns ${count(n)} capital an hour.`,
    capital: 'starting capital. It opens new paths in your holding.',
    first: 'Build your first city',
    on: 'Continue',
  },
  past: 'First holding',

  welcome: 'Welcome back',
  whileAway: 'capital came in. It’s yours once you choose.',
  capitalNow: 'Added to your capital right away.',
  helpTag: 'help',
  helpReplaced: 'Replaces the help you have waiting.',
  helpShop: 'Help for the next city',
  helpShopNote: 'Nothing left to open. Your capital now buys help for the first day of the next city, one per city.',
  helpBuyLabel: (name) => `Buy the help “${name}” for ${count(HOLDING.help)} capital`,
  helpBuy: 'Buy',
  helpBought: 'Ready',

  league: {
    title: 'City of the week',
    locked: 'The league opens once you’ve sold your third city.',
    lockedLeft: (n) => (n === 1 ? 'One city to go.' : `${n} cities to go.`),
    same: 'Everyone plays the same city: same land, same cards, same news.',
    once: 'You get one run a day. Your best sale counts.',
    elsewhere: 'You started today’s run on another device. You can play it from the start here.',
    prize: `Every run you finish brings ${count(WEEK.prize)} capital.`,
    runs: (when) => `Your run lasts until ${when}.`,
    sending: 'Sending your result…',
    unsent: (when) => `Your result couldn’t be sent. It goes out once you’re online; you have until ${when}.`,
    done: (hours) => `You’ve used today’s run. The next one is in ${plural(hours, 'hour')}.`,
    loading: 'Opening the league…',
    offline: 'Can’t reach the league server. What you’ve played is safe on your device.',
    client: 'A new version of the game is ready. Reload the page.',
    server: 'The league server is being updated. What you’ve played is safe on your device.',
    late: 'The day ended before your result was sent. You’ll see whether it counted once you’re online.',
    lost: {
      day: 'The day is over and this run is lost. Your new run is ready.',
      used: 'You finished today’s run on another device. The one here didn’t count.',
      moves: 'The server couldn’t count this game. You can play your run again.',
      account: 'Your account was deleted and today’s run went with it. Your cities are safe on this device.',
    },
    fail: {
      offline: 'Can’t reach the league server. Try again once you’re online.',
      client: 'A new version of the game is ready. Reload the page.',
      server: 'The league server is being updated. Try again in a little while.',
      auth: 'Your account wasn’t found. Try again.',
      busy: 'The server is busy right now. Try again in a little while.',
      refused: {
        name: 'Use 3 to 16 characters: letters, digits and spaces.',
        'name-blocked': 'That name isn’t allowed, pick another one.',
        code: 'That code didn’t work. It may have expired or have a typo.',
        full: 'This league is full.',
        limit: 'You can’t join more private leagues. Leave one first.',
        used: 'You’ve already used today’s run.',
        locked: 'The league opens once you’ve sold your third city.',
        unnamed: 'First enter the name to show in the table.',
        save: 'Your game hasn’t reached the server yet. Try again.',
        moves: 'The server couldn’t count this game.',
        day: 'The day is over and this run is lost.',
        run: 'The server doesn’t know this run.',
      },
      other: 'That didn’t work. Try again.',
    },
    play: 'Play today’s run',
    resume: 'Continue',
    retry: 'Try again',
    reload: 'Reload the page',
    back: 'Back to the league',

    masters: 'Masters of the week',
    inside: 'Masters, families and special buildings',
    families: 'Families',
    specials: 'Special buildings',

    nameLabel: 'Your name in the table',
    nameGo: 'Join the league',
    nameSaved: (name) => `Your name in the table: ${name}`,

    division: ['Bronze League', 'Silver League', 'Gold League', 'Diamond League'],
    weekLeft: (days) => (days <= 1 ? 'last day' : `${days} days left`),
    best: (value) => `Your best sale this week is ${value}.`,
    noGroup: 'You join a group when you start the city of the week.',
    ups: (n) => `At the end of the week, the top ${n} move up a league.`,
    downs: (n) => `The last ${n} move down a league.`,
    up: 'moving up',
    down: 'moving down',
    all: (n) => `Show all (${n})`,
    you: 'you',
    none: 'no sale yet',

    clubs: 'My private leagues',
    noLeagues: 'Race your friends in one table: start a league and send them the code.',
    create: 'New league',
    createLabel: 'Name of the league',
    createGo: 'Create',
    enterLabel: 'Your friend’s code',
    enterGo: 'Join',
    code: 'Code',
    copy: 'Copy the code',
    copied: 'Code copied',
    leave: 'Leave',
    leaveSure: 'Are you sure?',

    stars: 'Most stars',
    starsMine: (rank, stars) => `You’re number ${rank} with ${plural(stars, 'star')}.`,

    account: 'Account and devices',
    id: (id) => `Account ID: ${id}`,
    rename: 'Change your name',
    renameGo: 'Save',
    move: 'Take your game to another device',
    moveNote: 'Get a code and enter it on the other device. Both devices play the same holding.',
    moveGo: 'Get a code',
    moveCode: 'Enter this code on the other device. It works for 10 minutes.',
    claimLabel: 'The code from your other device',
    claimGo: 'Bring it',
    claimSure: 'Are you sure? The holding on this device goes away and the other device’s takes its place.',
    claimYes: 'Yes, bring it',
    claimed: 'Your holding is on this device',
    bring: 'Bring your game from another device',
    bringNote: 'On the other device, get a code under “Account and devices” in the League tab and enter it here.',
    erase: 'Delete your account',
    eraseNote: 'Your league results, private leagues and everything on the server are deleted. Your holding stays on this device.',
    eraseSure: 'Are you sure? This can’t be undone',
    erased: 'Your account is deleted',

    record: 'Your best sale of the week!',
    notRecord: (value) => `Your best this week is ${value}, and that one counts.`,
    rank: (n) => `You’re number ${n} in your group.`,
    earned: 'capital went to your holding.',
    counted: 'Your result is in the table.',
  },

  sound: 'Sound',
  soundLevels: ['Off', 'Low', 'Medium', 'High'],
  language: 'Language',
  notice: {
    meter: 'Your capital meter is full',
    meterBody: (x) => `${count(x)} capital is waiting. It won’t grow until you collect it.`,
    day: 'You have a run waiting',
    dayBody: 'Your run in the city of the week is ready. Use it or lose it.',
    week: 'The city of the week is ending',
    weekBody: 'Your last run can still move you up in your group.',
    setting: 'Notifications',
    ask: 'Want to know when your capital meter is full?',
    yes: 'Notify me',
    no: 'No, thanks',
    on: 'Okay, we’ll let you know.',
    denied: 'Notifications are off. Allow them in your phone’s settings.',
  },
  textSize: 'Text size',
  textSizes: ['Normal', 'Large', 'Largest'],
  palette: 'Color-blind friendly colors',
  calm: 'Reduce motion',
  buzz: 'Vibration',
  on: 'On',
  off: 'Off',
  restart: 'Restart this city',
  restartSure: 'Are you sure? Your buildings in this city go away',
  skip: 'Skip the first city',
  skipSure: 'Are you sure? The first city and its lessons end',
  skipShort: 'Skip',
  skipAsk: 'Are you sure? The first city and its lessons end.',
  skipYes: 'Yes, skip',
  back: 'Back to the game',

  say: {
    hours: (hours, gain) => `${hours} hours went by: ${signed(gain)}`,
    night: (gain) => `${signed(gain)} overnight`,
    linked: (shop) => `The ${shop} now gets its goods from your own building`,
    full: (shop) => `Full chain! The ${shop} is yours from field to counter`,
    claimed: 'You took the plot your rival wanted',
    bought: 'Your rival’s building is gone, the plot is free',
    dealt: (building, cash) => `${building} sold: ${signed(cash)}`,
    special: (building, spec) => `The ${building} now has a specialty: ${spec}`,
    refused: { cash: 'Not enough cash', tile: 'Can’t build here', shore: 'Goes on the shore only', only: 'Only one per city: upgrade the one you have' },
    news: (name, effect) => `${name}! ${effect}`,
  },

  tile: {
    row: (row, column) => `row ${row}, plot ${column}`,
    mine: (name, level, rate) => `${name}, level ${level}, ${rate}`,
    rival: 'your rival’s building',
    flag: 'your rival builds here tonight',
    offer: (price) => `your rival offers ${price}`,
    spec: (name) => `specialty ${name}`,
    empty: 'empty',
  },
  board: 'City board',
  cardLabel: (name, price, note) => `${name}, ${price}. ${note}`,

  lesson: {
    pickCard: 'Pick a card, then tap a plot.',
    neighbour: 'The Mill gives flour to the Bakery. Build it on a plot next to the Bakery.',
    chain: 'Buildings side by side feed each other. Hold the card over a plot to see what it earns.',
    noon: 'Cash comes in while the city works. Move time forward to get a new card.',
    paper: 'From today on there’s a paper every morning. Prepare for one headline: if it comes true at noon, you earn more.',
    flag: 'Red flag: your rival builds there tonight. You can grab that plot first.',
    plan: 'Last day! Tonight you pick a plan, then the city is sold.',
  },
};
