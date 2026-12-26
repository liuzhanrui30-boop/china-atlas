// One place for every colour outside the illustrations. Each token is [light, dark].
export const tokens = {
  canvas: ['#F3F5F9', '#090B10'], paper: ['#FFFFFF', '#161A21'], raised: ['#FFFFFF', '#1F242D'],
  ink: ['#0E1420', '#F3F6FB'], soft: ['#3F4B5C', '#C6CEDA'], muted: ['#586373', '#9CA7B7'],
  line: ['#DDE3EC', '#2A313C'], separator: ['#E7EBF1', '#252B35'], control: ['#8391A5', '#75839A'],
  // Accent is for text and icons. Use onAccent over accentFill in either theme.
  onAccent: ['#FFFFFF', '#FFFFFF'],
  accent: ['#005FD6', '#66AEFF'], accentFill: ['#0063DF', '#1768E0'], accentLine: ['#A6CAFB', '#2F5C99'],
  deep: ['#103263', '#D6E5FF'], tint: ['#E6F0FF', '#142A49'], pale: ['#F0F3F8', '#20262F'],
  track: ['#E4E8EF', '#222832'], thumb: ['#FFFFFF', '#414A59'], skeleton: ['#E6EBF2', '#232A34'],
  artCaptionInk: ['#0A192E', '#0A192E'],
  artCaption: ['rgba(10, 25, 46, .84)', 'rgba(10, 25, 46, .84)'],
  photoInk: ['#08142A', '#08142A'],
  photoLoading: ['#617976', '#455856'],
  orange: ['#B14316', '#FFAB82'], orangePale: ['#FFF0E6', '#38221A'],
  success: ['#08744D', '#5BD6A7'], successPale: ['#E2F6ED', '#11301F'], successFill: ['#08744D', '#0C7A53'],
  warning: ['#9B4018', '#FFB988'], warningPale: ['#FFF0E2', '#382417'],
  info: ['#085DC9', '#76B6FF'], infoPale: ['#EBF4FF', '#13263F'],
  violetFill: ['#5B40BE', '#6D52D3'], orangeFill: ['#B14316', '#B94A1C'], violet: ['#5B40BE', '#BDADFF'], violetPale: ['#EEEBFF', '#272143'],
  teal: ['#00696A', '#63D6CE'], tealPale: ['#E0F4F1', '#10302F'],
  rose: ['#B92B4C', '#FF9FB2'], rosePale: ['#FFEAEF', '#3B1B25'],
  tealFill: ['#087975', '#0B7F7A'],
  // Budget categories.
  chart1: ['#0967D9', '#4C97FF'], chart2: ['#E68131', '#F2985A'], chart3: ['#038E88', '#3DBDB6'], chart4: ['#7354CF', '#A48BF5'],
  chart5: ['#BC7624', '#DDA04F'], chart6: ['#C44073', '#EC7DA7'], chart7: ['#7D8C9F', '#94A3B7'],
  scrim: ['rgba(10, 20, 36, .42)', 'rgba(0, 0, 0, .62)'],
  // Floating bars, search, map controls and the desktop panel cover moving content.
  bar: ['#FBFCFE', '#10141B'],
  glass: ['#FFFFFF', '#14181F'], glassSolid: ['#FFFFFF', '#1A1F27'],
  glassLine: ['rgba(255, 255, 255, .8)', 'rgba(255, 255, 255, .13)'], hairline: ['rgba(16, 32, 60, .13)', 'rgba(255, 255, 255, .12)'],
  shadeNear: ['rgba(16, 33, 55, .04)', 'rgba(0, 0, 0, .4)'], shadeFar: ['rgba(16, 33, 55, .08)', 'rgba(0, 0, 0, .34)'],
  shadeLift: ['rgba(12, 34, 66, .2)', 'rgba(0, 0, 0, .55)'], toast: ['#1B2536', '#3E485A'],
  mapSea: ['#ADD9ED', '#0E2233'], mapLand: ['#D8EAD5', '#24342F'], mapCoast: ['#94C2C0', '#3E5C5C'],
  mapEdge: ['rgba(255, 255, 255, .91)', 'rgba(190, 214, 232, .34)'], mapWater: ['#94C8E6', '#1C4460'], mapRiver: ['#80BFDF', '#28597A'],
  mapUrban: ['#F2F1EC', '#343B40'], mapRoad: ['#FFFFFF', '#56616B'], mapInk: ['#192F38', '#EAF2F8'], mapHalo: ['rgba(255, 255, 255, .98)', 'rgba(8, 18, 28, .95)'],
  mapDot: ['#315963', '#A9C6D6'], mapPick: ['rgba(0, 99, 223, .22)', 'rgba(102, 174, 255, .3)'], mapVeil: ['rgba(255, 255, 255, 0)', 'rgba(6, 13, 24, .62)'],
} as const;
export const variable = (token: string) => '--' + token.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
export const themeColor = {light: tokens.canvas[0], dark: tokens.canvas[1]};
const variables = (index: 0 | 1) => Object.entries(tokens).map(([token, pair]) => variable(token) + ':' + pair[index]).join(';');
// Regional SVG maps already supply their own web colours. The main relief
// uses this veil on native and as the fallback for its pre-rendered night layer.
const night = ';--map-veil:transparent';
export const themeCss = ':root{color-scheme:light;' + variables(0) + '}'
  + '@media(prefers-color-scheme:dark){:root:not([data-theme=light]){color-scheme:dark;' + variables(1) + night + '}}'
  + ':root[data-theme=dark]{color-scheme:dark;' + variables(1) + night + '}';

// Six text roles plus a display size for Chinese shown to another person.
export const size = { display: 44, title: 34, large: 28, heading: 22, lead: 20, card: 17, body: 16, note: 15, small: 13, tiny: 12 } as const;
export const spacing = { hair: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, huge: 40 } as const;
export const radius = { small: 10, image: 16, card: 22, round: 999 } as const;

// Same stops as PhotoShade. A background on each web card avoids a separate
// SVG viewport and a document-wide gradient reference for every cover.
export const cardShade = (strong: boolean) => 'linear-gradient(rgba(11,23,41,.16),rgba(11,23,41,.01) '
  + (strong ? '18%' : '28%') + ',rgba(9,23,41,' + (strong ? '.57' : '.43') + ') 80%,rgba(8,20,38,.82))';
