// Names, colors and web addresses. No page code here, so the website and the page builder can both use it.
import { MORE_CLUBS, TEAMS } from './shirts.js';
export { MORE_CLUBS };
export const SITE = 'Every Touch';
export const AUTHOR = 'Leo Bertolucci'; // shows in the footer of every page
// code, main color, second color, shirt pattern, and a line color that shows up on white (if the main one doesn't)
export const CLUBS = {
  Arsenal: ['ARS', '#db0007', '#ffffff', 'sleeves'],
  'Aston Villa': ['AVL', '#670e36', '#95bfe5', 'sleeves'],
  Bournemouth: ['BOU', '#b50e12', '#111111', 'stripes'],
  Chelsea: ['CHE', '#034694', '#034694', ''],
  'Crystal Palace': ['CRY', '#1b458f', '#c4122e', 'stripes'],
  Everton: ['EVE', '#003399', '#ffffff', 'collar'],
  Leicester: ['LEI', '#0053a0', '#fdbe11', 'collar'],
  Liverpool: ['LIV', '#c8102e', '#c8102e', ''],
  'Man City': ['MCI', '#6cabdd', '#ffffff', 'collar', '#2f80b5'],
  'Man United': ['MUN', '#d5261a', '#ffffff', 'collar'],
  Newcastle: ['NEW', '#241f20', '#ffffff', 'stripes'],
  Norwich: ['NOR', '#fff200', '#00834a', 'sleeves', '#00834a'],
  Southampton: ['SOU', '#d71920', '#ffffff', 'stripes'],
  Stoke: ['STK', '#d4282d', '#ffffff', 'stripes'],
  Sunderland: ['SUN', '#dd1226', '#ffffff', 'stripes'],
  Swansea: ['SWA', '#ffffff', '#111111', 'collar', '#5d6673'],
  Tottenham: ['TOT', '#132257', '#ffffff', 'body'],
  Watford: ['WAT', '#fbee23', '#111111', 'sleeves', '#8a6d00'],
  'West Brom': ['WBA', '#122f67', '#ffffff', 'stripes'],
  'West Ham': ['WHU', '#7a263a', '#8fc7e8', 'sleeves'],
  // England, other seasons
  Birmingham: ['BIR', '#1d3f94', '#ffffff', 'collar'],
  Blackburn: ['BLB', '#1c63b7', '#ffffff', 'halves'],
  Blackpool: ['BPL', '#f68712', '#ffffff', 'collar', '#c96400'],
  Bolton: ['BOL', '#ffffff', '#263c7e', 'collar', '#263c7e'],
  Brentford: ['BRE', '#e30613', '#ffffff', 'stripes'],
  Brighton: ['BHA', '#0057b8', '#ffffff', 'stripes'],
  Burnley: ['BUR', '#6c1d45', '#99d6ea', 'sleeves'],
  Cardiff: ['CAR', '#0070b5', '#ffffff', 'collar'],
  Fulham: ['FUL', '#ffffff', '#111111', 'collar', '#4d5560'],
  Huddersfield: ['HUD', '#0e63ad', '#ffffff', 'stripes'],
  Hull: ['HUL', '#f5a12d', '#111111', 'stripes', '#b06a00'],
  Ipswich: ['IPS', '#0033a0', '#ffffff', 'collar'],
  Leeds: ['LEE', '#ffffff', '#1d428a', 'collar', '#1d428a'],
  Luton: ['LUT', '#f78f1e', '#002e62', 'collar', '#c06400'],
  Middlesbrough: ['MID', '#d71a21', '#ffffff', 'collar'],
  'Nottm Forest': ['NFO', '#dd0000', '#ffffff', 'collar'],
  QPR: ['QPR', '#1d5ba4', '#ffffff', 'hoops'],
  Reading: ['REA', '#004494', '#ffffff', 'hoops'],
  'Sheffield United': ['SHU', '#dc2432', '#ffffff', 'stripes'],
  Wigan: ['WIG', '#1d59af', '#ffffff', 'stripes'],
  Wolves: ['WOL', '#fdb913', '#231f20', 'collar', '#9a6a00'],
  // Spain
  Alavés: ['ALA', '#0761af', '#ffffff', 'stripes'],
  Almería: ['ALM', '#e41018', '#ffffff', 'stripes'],
  'Athletic Club': ['ATH', '#e02120', '#ffffff', 'stripes'],
  'Atlético Madrid': ['ATM', '#cb3524', '#ffffff', 'stripes'],
  Barcelona: ['BAR', '#004d98', '#a50044', 'stripes'],
  Betis: ['BET', '#008743', '#ffffff', 'stripes'],
  Cádiz: ['CAD', '#fdd116', '#0045a7', 'collar', '#0045a7'],
  Celta: ['CEL', '#8ac3ee', '#ffffff', 'collar', '#3f82b5'],
  Córdoba: ['COR', '#00843d', '#ffffff', 'stripes'],
  'Deportivo La Coruña': ['DEP', '#1c5fae', '#ffffff', 'stripes'],
  Eibar: ['EIB', '#004a9c', '#b5121b', 'stripes'],
  Elche: ['ELC', '#ffffff', '#00843d', 'collar', '#00843d'],
  Espanyol: ['ESP', '#0079bf', '#ffffff', 'stripes'],
  Getafe: ['GET', '#005999', '#005999', ''],
  Girona: ['GIR', '#cd2534', '#ffffff', 'stripes'],
  Granada: ['GRA', '#c31632', '#ffffff', 'hoops'],
  Hércules: ['HER', '#005eb8', '#ffffff', 'stripes'],
  Huesca: ['HUE', '#a61b2b', '#003da5', 'stripes'],
  'Las Palmas': ['LPA', '#ffe400', '#0053a0', 'collar', '#0053a0'],
  Leganés: ['LEG', '#005ba6', '#ffffff', 'stripes'],
  Levante: ['LEV', '#b4053f', '#005ca5', 'stripes'],
  Málaga: ['MGA', '#2977bc', '#ffffff', 'stripes'],
  Mallorca: ['MLL', '#e20613', '#111111', 'collar'],
  Osasuna: ['OSA', '#d91a21', '#0a346f', 'collar'],
  'Racing Santander': ['RAC', '#ffffff', '#00753a', 'collar', '#4d7a5a'],
  'Rayo Vallecano': ['RAY', '#ffffff', '#e53027', 'collar', '#e53027'],
  'Real Madrid': ['RMA', '#ffffff', '#febe10', 'collar', '#4b5aa8'],
  'Real Oviedo': ['OVI', '#0046a8', '#ffffff', 'collar'],
  'Real Sociedad': ['RSO', '#0067b1', '#ffffff', 'stripes'],
  Sevilla: ['SEV', '#ffffff', '#d8121a', 'collar', '#d8121a'],
  'Sporting Gijón': ['SPG', '#e2001a', '#ffffff', 'stripes'],
  Valencia: ['VAL', '#ffffff', '#111111', 'collar', '#c4650a'],
  Valladolid: ['VLL', '#921b88', '#ffffff', 'stripes'],
  Villarreal: ['VIL', '#ffe667', '#005187', 'collar', '#a68500'],
  Zaragoza: ['ZAR', '#ffffff', '#0d4ea2', 'collar', '#0d4ea2'],
  // Italy
  Atalanta: ['ATA', '#1e71b8', '#111111', 'stripes'],
  Bari: ['BAR', '#ffffff', '#d4001a', 'collar', '#d4001a'],
  Benevento: ['BEN', '#ffc800', '#d4001a', 'stripes', '#b8001a'],
  Bologna: ['BOL', '#a21c26', '#1a2f48', 'stripes'],
  Brescia: ['BRS', '#0055a4', '#ffffff', 'collar'],
  Cagliari: ['CAG', '#b01028', '#002350', 'halves'],
  Carpi: ['CRP', '#ffffff', '#d0021b', 'collar', '#d0021b'],
  Catania: ['CTN', '#d5142b', '#5bb0e5', 'stripes'],
  Cesena: ['CES', '#ffffff', '#111111', 'collar', '#4d5560'],
  Chievo: ['CHV', '#ffe200', '#0a4da2', 'collar', '#0a4da2'],
  Como: ['COM', '#1f4fa3', '#ffffff', 'collar'],
  Cremonese: ['CRE', '#e1061b', '#9ea2a2', 'stripes'],
  Crotone: ['CRO', '#c8102e', '#0b2e83', 'stripes'],
  Empoli: ['EMP', '#00579c', '#ffffff', 'collar'],
  Fiorentina: ['FIO', '#482e92', '#ffffff', 'collar'],
  Frosinone: ['FRO', '#ffdd00', '#0055a5', 'collar', '#0055a5'],
  Genoa: ['GEN', '#a4161a', '#0b2545', 'halves'],
  'Hellas Verona': ['VER', '#003a7d', '#ffe600', 'collar'],
  Inter: ['INT', '#0068a8', '#111111', 'stripes'],
  Juventus: ['JUV', '#111111', '#ffffff', 'stripes'],
  Lazio: ['LAZ', '#87d8f7', '#ffffff', 'collar', '#3a92bd'],
  Lecce: ['LEC', '#ffe600', '#d4001a', 'stripes', '#b8001a'],
  Livorno: ['LVR', '#8a1538', '#8a1538', ''],
  Milan: ['MIL', '#e30613', '#111111', 'stripes'],
  Monza: ['MON', '#e20613', '#ffffff', 'collar'],
  Napoli: ['NAP', '#12a0d7', '#ffffff', 'collar', '#0c83b1'],
  Novara: ['NOV', '#004b9b', '#ffffff', 'collar'],
  Palermo: ['PAL', '#f3a6c6', '#111111', 'collar', '#c2527f'],
  Parma: ['PAR', '#ffffff', '#111111', 'collar', '#a07d00'],
  Pescara: ['PES', '#1fa5df', '#ffffff', 'stripes', '#0d7fb0'],
  Pisa: ['PIS', '#0f52ba', '#111111', 'stripes'],
  Roma: ['ROM', '#8e1f2f', '#f0bc42', 'collar'],
  Salernitana: ['SAL', '#7b1c2e', '#ffffff', 'collar'],
  Sampdoria: ['SAM', '#1b5497', '#ffffff', 'collar'],
  Sassuolo: ['SAS', '#00a752', '#111111', 'stripes', '#008040'],
  Siena: ['SIE', '#111111', '#ffffff', 'stripes'],
  SPAL: ['SPA', '#7cc2ea', '#ffffff', 'stripes', '#3a86b8'],
  Spezia: ['SPE', '#ffffff', '#111111', 'collar', '#4d5560'],
  Torino: ['TOR', '#8a1e03', '#ffffff', 'collar'],
  Udinese: ['UDI', '#ffffff', '#111111', 'stripes', '#3a424d'],
  Venezia: ['VEN', '#16372c', '#f37021', 'collar'],
  // Germany
  Augsburg: ['FCA', '#ffffff', '#ba3733', 'collar', '#ba3733'],
  'Bayer Leverkusen': ['B04', '#e32221', '#111111', 'stripes'],
  'Bayern Munich': ['FCB', '#dc052d', '#ffffff', 'collar'],
  Bielefeld: ['DSC', '#004e95', '#ffffff', 'collar'],
  Bochum: ['BOC', '#005ba1', '#ffffff', 'collar'],
  'Borussia Dortmund': ['BVB', '#fde100', '#111111', 'sleeves', '#a58c00'],
  Braunschweig: ['EBS', '#ffdf00', '#004b93', 'collar', '#004b93'],
  Darmstadt: ['SVD', '#004e9e', '#ffffff', 'collar'],
  Düsseldorf: ['F95', '#e2001a', '#ffffff', 'collar'],
  'Eintracht Frankfurt': ['SGE', '#111111', '#e1000f', 'stripes'],
  Freiburg: ['SCF', '#c8102e', '#111111', 'collar'],
  'Greuther Fürth': ['SGF', '#008636', '#ffffff', 'hoops'],
  'Hamburger SV': ['HSV', '#ffffff', '#0a3f86', 'collar', '#0a3f86'],
  'Hannover 96': ['H96', '#c40d1e', '#111111', 'collar'],
  Heidenheim: ['HDH', '#e2001a', '#003b79', 'collar'],
  'Hertha Berlin': ['BSC', '#005ca9', '#ffffff', 'stripes'],
  Hoffenheim: ['TSG', '#1c63b7', '#ffffff', 'collar'],
  'Holstein Kiel': ['KSV', '#005ca9', '#e2001a', 'collar'],
  Ingolstadt: ['FCI', '#c10b25', '#111111', 'collar'],
  Kaiserslautern: ['FCK', '#b8172a', '#b8172a', ''],
  Köln: ['KOE', '#e31b23', '#ffffff', 'collar'],
  Mainz: ['M05', '#c3141e', '#ffffff', 'collar'],
  Mönchengladbach: ['BMG', '#ffffff', '#111111', 'collar', '#1f7a4d'],
  Nürnberg: ['FCN', '#a6192e', '#111111', 'collar'],
  Paderborn: ['SCP', '#005ca8', '#111111', 'stripes'],
  'RB Leipzig': ['RBL', '#ffffff', '#dd0741', 'collar', '#dd0741'],
  'Schalke 04': ['S04', '#004d9d', '#ffffff', 'collar'],
  'St. Pauli': ['STP', '#624839', '#ffffff', 'collar'],
  Stuttgart: ['VFB', '#ffffff', '#e32219', 'collar', '#e32219'],
  'Union Berlin': ['FCU', '#e41822', '#ffffff', 'collar'],
  'Werder Bremen': ['SVW', '#1a844c', '#ffffff', 'collar'],
  Wolfsburg: ['WOB', '#65b32e', '#ffffff', 'collar', '#4a8a1e'],
  // France
  'AC Ajaccio': ['ACA', '#d4001a', '#ffffff', 'stripes'],
  Amiens: ['AMI', '#ffffff', '#111111', 'collar', '#4d5560'],
  Angers: ['ANG', '#111111', '#ffffff', 'stripes'],
  'Arles-Avignon': ['ARL', '#ffdf00', '#0055a4', 'collar', '#0055a4'],
  Auxerre: ['AJA', '#ffffff', '#0055a4', 'collar', '#0055a4'],
  Bastia: ['BAS', '#0055a4', '#ffffff', 'collar'],
  Bordeaux: ['BOR', '#001b50', '#ffffff', 'collar'],
  Brest: ['BRE', '#e2001a', '#ffffff', 'collar'],
  Caen: ['CAE', '#c8102e', '#003087', 'stripes'],
  Clermont: ['CLF', '#c50c46', '#003a70', 'collar'],
  Dijon: ['DIJ', '#e2001a', '#ffffff', 'sleeves'],
  Évian: ['ETG', '#f08fb4', '#ffffff', 'collar', '#c2527f'],
  'Gazélec Ajaccio': ['GFC', '#c8102e', '#003087', 'collar'],
  Guingamp: ['EAG', '#d4001a', '#111111', 'collar'],
  'Le Havre': ['HAC', '#5ea9dd', '#0b2d5c', 'sleeves', '#2f7fb8'],
  Lens: ['RCL', '#ffd100', '#e4002b', 'stripes', '#c3001f'],
  Lille: ['LIL', '#e01e13', '#20325f', 'collar'],
  Lorient: ['FCL', '#f58113', '#111111', 'stripes', '#c25f00'],
  Lyon: ['OL', '#ffffff', '#1b4fa0', 'collar', '#1b4fa0'],
  Marseille: ['OM', '#ffffff', '#2faee0', 'collar', '#2b93c4'],
  Metz: ['FCM', '#6e0f12', '#ffffff', 'collar'],
  Monaco: ['ASM', '#e51b22', '#ffffff', 'halves'],
  Montpellier: ['MTP', '#003a79', '#f26522', 'collar'],
  Nancy: ['NAN', '#d4001a', '#ffffff', 'collar'],
  Nantes: ['FCN', '#fcd405', '#00843d', 'stripes', '#00843d'],
  Nice: ['NIC', '#e2001a', '#111111', 'stripes'],
  Nîmes: ['NIM', '#c8102e', '#ffffff', 'collar'],
  'Paris FC': ['PFC', '#0b2a5b', '#7fc4e8', 'collar'],
  'Paris Saint-Germain': ['PSG', '#004170', '#da291c', 'collar'],
  Reims: ['REI', '#d4001a', '#ffffff', 'sleeves'],
  Rennes: ['REN', '#dc3025', '#111111', 'halves'],
  'Saint-Étienne': ['STE', '#00873e', '#ffffff', 'collar'],
  Sochaux: ['SOC', '#ffd200', '#003a79', 'collar', '#003a79'],
  Strasbourg: ['STR', '#009fe3', '#ffffff', 'collar', '#0080b8'],
  Toulouse: ['TOU', '#6f2c91', '#ffffff', 'collar'],
  Troyes: ['TRO', '#0057a8', '#ffffff', 'collar'],
  Valenciennes: ['VAF', '#c8102e', '#ffffff', 'collar'],
};
/** Whether a club has a page of its own. Clubs that only appear in cups do not. */
export const hasPage = (club) => !!(CLUBS[club] ?? MORE_CLUBS[club]);
/** How a club looks. Small clubs that only appear in cups get a plain gray shirt. */
const OWN = new Map(); // shirts for a match somebody brought themselves
/** Dresses the teams of such a match in the colors chosen for it. */
export const wear = (club, main) => OWN.set(club, [club.slice(0, 3).toUpperCase(), main, '#ffffff', 'collar']);
export const look = (club) =>
  OWN.get(club) ??
  CLUBS[club] ??
  MORE_CLUBS[club] ??
  TEAMS[club] ?? [club.slice(0, 3).toUpperCase(), '#dfe4e1', '#8a958f', 'collar', '#66736c'];
/** A few clubs have a page but no checked shirt colors, so they are drawn in gray. */
export const hasColors = (club) => hasPage(club) && look(club)[1] !== '#dfe4e1';
export const FULL = {
  Bournemouth: 'AFC Bournemouth',
  Leicester: 'Leicester City',
  'Man City': 'Manchester City',
  'Man United': 'Manchester United',
  Newcastle: 'Newcastle United',
  Norwich: 'Norwich City',
  Stoke: 'Stoke City',
  Swansea: 'Swansea City',
  Tottenham: 'Tottenham Hotspur',
  'West Brom': 'West Bromwich Albion',
  'West Ham': 'West Ham United',
  Birmingham: 'Birmingham City',
  Blackburn: 'Blackburn Rovers',
  Bolton: 'Bolton Wanderers',
  Brighton: 'Brighton & Hove Albion',
  Cardiff: 'Cardiff City',
  Huddersfield: 'Huddersfield Town',
  Hull: 'Hull City',
  Ipswich: 'Ipswich Town',
  Leeds: 'Leeds United',
  Luton: 'Luton Town',
  'Nottm Forest': 'Nottingham Forest',
  QPR: 'Queens Park Rangers',
  Wigan: 'Wigan Athletic',
  Wolves: 'Wolverhampton Wanderers',
  Alavés: 'Deportivo Alavés',
  Betis: 'Real Betis',
  Celta: 'Celta Vigo',
  Valladolid: 'Real Valladolid',
  Zaragoza: 'Real Zaragoza',
  Inter: 'Inter Milan',
  Milan: 'AC Milan',
  Roma: 'AS Roma',
  Bielefeld: 'Arminia Bielefeld',
  Braunschweig: 'Eintracht Braunschweig',
  Darmstadt: 'Darmstadt 98',
  Düsseldorf: 'Fortuna Düsseldorf',
  Heidenheim: '1. FC Heidenheim',
  Kaiserslautern: '1. FC Kaiserslautern',
  Köln: '1. FC Köln',
  Mainz: 'Mainz 05',
  Mönchengladbach: 'Borussia Mönchengladbach',
  Nürnberg: '1. FC Nürnberg',
  Stuttgart: 'VfB Stuttgart',
  Wolfsburg: 'VfL Wolfsburg',
  Bochum: 'VfL Bochum',
  Brest: 'Stade Brestois',
  Clermont: 'Clermont Foot',
  Évian: 'Évian Thonon Gaillard',
  Lyon: 'Olympique Lyonnais',
  Marseille: 'Olympique de Marseille',
  Monaco: 'AS Monaco',
  Nice: 'OGC Nice',
  Reims: 'Stade de Reims',
  Rennes: 'Stade Rennais',
};
export const fullName = (club) => FULL[club] ?? club;
export const INK = '#13211b';
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => {
  const [r, g, b] = rgb(hex).map((c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Dark or white text, whichever is easier to read on this color. */
/** "Barcelona’s", and "Central Coast Mariners’" for a name that ends in s. */
export const whose = (name) => `${name}${/s$/i.test(name) ? '’' : '’s'}`;
/** White or dark text, whichever is easier to read on a color. Pure black only where neither is clear enough. */
export const textOn = (hex) => {
  const white = contrast(hex, '#ffffff'),
    ink = contrast(hex, INK);
  return Math.max(white, ink) < 4.5 && contrast(hex, '#000000') > white ? '#000000' : ink > white ? INK : '#ffffff';
};
const PANEL = '#18222f';
/** A color as it is, or lightened just enough to show up on the dark panels. */
export const onDark = (hex) => {
  for (let k = 0; ; k += 0.06) {
    const mixed = `#${rgb(hex)
      .map((v) =>
        Math.round(v + (255 - v) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
    if (k >= 1 || contrast(mixed, PANEL) >= 3.2) return mixed;
  }
};
/** A club's color as a filled box. Pure white is toned down, so it does not glow. */
export const color = (club) => (look(club)[1] === '#ffffff' ? '#dfe6ec' : look(club)[1]);
/** A club's color as a line or a bar on a panel. */
export const lineColor = (club) => onDark(color(club));
/** Two colors for a match. If the clubs look alike, the away side gets a neutral one. */
export function matchColors(home, away, pick = lineColor) {
  const a = pick(home),
    b = pick(away),
    far = (x) => Math.hypot(...rgb(a).map((v, i) => v - rgb(x)[i])) > 110;
  return [a, [b, '#dfe6ec', '#8ea2b5'].find(far) ?? '#5e7083'];
}

export const plain = (s) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').replace(/đ/gi, 'd').toLowerCase();
export const slug = (s) =>
  plain(s)
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
/** Replays have their own page. Every other match shares one page, which loads its result. */
/** False in the public edition, which leaves out touch-by-touch data. The site builder rewrites this line. */
export const REPLAYS = false;
export const matchURL = (m) => {
  const pair = `${slug(m.homeShort)}-v-${slug(m.awayShort)}${m.again ? `-${m.again}` : ''}`;
  return !REPLAYS && m.league === 'champions-league'
    ? `/cups/champions-league/${m.season}/`
    : !m.id || !REPLAYS
      ? `/match/?m=${m.league}-${m.season}-${pair}`
      : m.league === 'england'
        ? `/${m.season}/${pair}/`
        : m.league === 'champions-league'
          ? `/cups/champions-league/${m.season}/${pair}/`
          : `${seasonURL(m.league, m.season)}${pair}/`;
};
export const playerURL = (p) => `/players/${p.at || slug(p.name)}/`;
export const LEAGUES = {
  england: { name: 'Premier League', slug: 'premier-league', country: 'England' },
  spain: { name: 'La Liga', slug: 'la-liga', country: 'Spain' },
  italy: { name: 'Serie A', slug: 'serie-a', country: 'Italy' },
  germany: { name: 'Bundesliga', slug: 'bundesliga', country: 'Germany' },
  france: { name: 'Ligue 1', slug: 'ligue-1', country: 'France' },
};
/** Leagues with results and tables only. `calendar`: a season is one year, not two. */
export const MORE = {
  championship: { name: 'Championship', slug: 'championship', country: 'England', tier: 2 },
  'league-one': { name: 'League One', slug: 'league-one', country: 'England', tier: 3 },
  'league-two': { name: 'League Two', slug: 'league-two', country: 'England', tier: 4 },
  'spain-2': { name: 'La Liga 2', slug: 'la-liga-2', country: 'Spain', tier: 2 },
  'italy-2': { name: 'Serie B', slug: 'serie-b', country: 'Italy', tier: 2 },
  'germany-2': { name: '2. Bundesliga', slug: '2-bundesliga', country: 'Germany', tier: 2 },
  'france-2': { name: 'Ligue 2', slug: 'ligue-2', country: 'France', tier: 2 },
  netherlands: { name: 'Eredivisie', slug: 'eredivisie', country: 'Netherlands' },
  portugal: { name: 'Primeira Liga', slug: 'primeira-liga', country: 'Portugal' },
  turkey: { name: 'Süper Lig', slug: 'super-lig', country: 'Turkey' },
  scotland: { name: 'Scottish Premiership', slug: 'scottish-premiership', country: 'Scotland' },
  switzerland: { name: 'Swiss Super League', slug: 'swiss-super-league', country: 'Switzerland' },
  usa: { name: 'MLS', slug: 'mls', country: 'United States and Canada', calendar: 1 },
  brazil: { name: 'Brasileirão', slug: 'brasileirao', country: 'Brazil', calendar: 1 },
  japan: { name: 'J1 League', slug: 'j1-league', country: 'Japan', calendar: 1 },
  saudi: { name: 'Saudi Pro League', slug: 'saudi-pro-league', country: 'Saudi Arabia' },
  australia: { name: 'A-League', slug: 'a-league', country: 'Australia and New Zealand' },
};
export const ALL_LEAGUES = { ...LEAGUES, ...MORE };
/** Every league in the order lists use: England from top to bottom, then the rest of the big five with their second tiers, then the others. */
export const LEAGUE_ORDER = [
  'england',
  'championship',
  'league-one',
  'league-two',
  'spain',
  'spain-2',
  'italy',
  'italy-2',
  'germany',
  'germany-2',
  'france',
  'france-2',
  'netherlands',
  'portugal',
  'turkey',
  'scotland',
  'switzerland',
  'usa',
  'brazil',
  'japan',
  'saudi',
  'australia',
];
/** The name of the season that starts in this year: "2015-16", or "2015" where seasons follow the calendar. */
/** The leagues with a table for the season being played, and which season that is. */
export const NOW_LEAGUES = [
    'england',
    'championship',
    'league-one',
    'league-two',
    'spain',
    'italy',
    'germany',
    'france',
  ],
  THIS_SEASON = '2026-27';
export const seasonOf = (league, year) =>
  MORE[league]?.calendar ? String(year) : `${year}-${String(year + 1).slice(2)}`;
/** How a league is named inside a sentence. */
export const inWords = (league) =>
  /^(Bundesliga|Premier League|Championship|2\. Bundesliga|Eredivisie|Primeira Liga|Süper Lig|Scottish Premiership|Swiss Super League|Brasileirão|J1 League|Saudi Pro League|A-League)$/.test(
    leagueName(league),
  )
    ? `the ${leagueName(league)}`
    : leagueName(league);
/** Competitions with replays anyone may watch, newest first. */
export const REPLAY_COMPS = {
  'a-league': 'A-League',
  germany: 'Bundesliga',
  'germany-2': '2. Bundesliga',
  'world-cup': 'World Cup',
  euro: 'Euro',
  england: 'Premier League',
  spain: 'La Liga',
  italy: 'Serie A',
  france: 'Ligue 1',
};
export const replayURL = (id) => `/replay/?game=${id}`;
export const leagueName = (league) => ALL_LEAGUES[league]?.name ?? 'Champions League';
export const leagueURL = (league) => `/${ALL_LEAGUES[league].slug}/`,
  seasonURL = (league, season) => `/${ALL_LEAGUES[league].slug}/${season}/`;
/** "2015-16" as people write it, and a file name such as "england-2015-16" back into its parts. */
export const years = (season) => season.replace('-', '/'),
  splitKey = (key) => {
    const [, league, season] = key.match(/^(.+?)-(\d{4}(?:-\d\d)?)$/);
    return { league, season };
  },
  keyName = (key) => {
    const { league, season } = splitKey(key);
    return `${leagueName(league)} ${years(season)}`;
  };
/** One league's matches in every season, from its short file. */
export const unpackLeague = (d) =>
  d.matches.map(([s, date, h, a, homeScore, awayScore, id, awarded, again]) => ({
    league: d.league,
    season: d.seasons[s],
    date: date || null,
    homeShort: d.clubs[h],
    awayShort: d.clubs[a],
    homeScore,
    awayScore,
    ...(id ? { id } : {}),
    ...(awarded ? { awarded: d.clubs[awarded - 1] } : {}),
    ...(again ? { again } : {}),
  }));
/** A club has one page for all its seasons, and one for each season it played. */
export const clubURL = (name) => `/clubs/${slug(name)}/`,
  teamURL = (name, season) => `/team/?club=${encodeURIComponent(name)}&amp;season=${season}`;

/** A small club shirt. Stands in for the crest, which belongs to the club. */
export function shirtSVG(club, size = 20) {
  const [, main, second, pattern] = look(club),
    body = pattern === 'body' ? second : main,
    sleeve = pattern === 'sleeves' ? second : body,
    trim = pattern === 'collar' ? second : pattern === 'body' ? main : sleeve;
  return `<span class="shirt" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24"><path fill="${sleeve}" d="M8 3 3 5.4.8 11l4.2 1.6V21h14v-8.4l4.2-1.6L21 5.4 16 3z"/><path fill="${body}" d="M6 4.2V21h12V4.2L16 3H8z"/>${pattern === 'halves' ? `<path fill="${second}" d="M12 3.6 16 3l2 1.2V21h-6z"/>` : pattern === 'hoops' ? `<path fill="${second}" d="M6 7.2h12v2.9H6zM6 13h12v2.9H6zM6 18.8h12V21H6z"/>` : ''}${pattern === 'stripes' ? `<path fill="${second}" d="M8 3h1.9v18H8zM14.1 3H16v18h-1.9zM11.1 4.6h1.8V21h-1.8z"/>` : ''}<path fill="none" stroke="${trim}" stroke-width="1.6" d="M8.4 3.2c1 2.6 6.2 2.6 7.2 0"/><path fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width=".9" stroke-linejoin="round" d="M8 3 3 5.4.8 11l4.2 1.6V21h14v-8.4l4.2-1.6L21 5.4 16 3c-1 2.4-7 2.4-8 0z"/></svg></span>`;
}
const TIGHT = {
  'Paris Saint-Germain': 'Paris SG',
  'Borussia Dortmund': 'Dortmund',
  'Bayer Leverkusen': 'Leverkusen',
  'Borussia Mönchengladbach': 'M’gladbach',
  'Eintracht Frankfurt': 'Frankfurt',
  'Shakhtar Donetsk': 'Shakhtar',
  'Deportivo La Coruña': 'Deportivo',
  'Union Saint-Gilloise': 'Union SG',
  'Atlético Madrid': 'Atlético',
  'Bayern Munich': 'Bayern',
};
/** The name fans use, for places too narrow for the full one. */
export const tight = (club) => TIGHT[club] ?? club;
