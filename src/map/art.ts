// The art styles a world can be drawn in, for both the flat 2D map and the 3D scene. No DOM and no three.js.
// Nothing here touches the generator, so kept land and journeys stay as they are when the style changes.

export type ArtStyle = 'classic' | 'parchment' | 'shadow';

export interface ArtInfo {
  id: ArtStyle;
  name: string;
  /** Short description for settings and step 2 of world creation. */
  note: string;
  /** GPU uniform index: 0 classic, 1 parchment, 2 shadow. */
  index: number;
  /** Open sea RGB for the start-page ripple backdrop. */
  sea: [number, number, number];
  /** Unopened shard / blank paper RGB for the start-page backdrop. */
  paper: [number, number, number];
  /** Unexplored paper colour for 2D orthographic exports and closed shards. */
  blank: string;
  /** Border along explored land in 2D orthographic exports. */
  rim: string;
  /** Label fill and stroke for 2D exports. */
  labelFill: string;
  labelStroke: string;
  /** Default 3D hex grid and number ink RGB (0..1 linear-ish). */
  gridInk: [number, number, number];
  /** Unexplored hex paper RGB (0..1) in 3D shaders. */
  fogPaper: [number, number, number];
}

export type DayStop = [hour: number, sun: string, power: number, sky: string, ground: string, fill: number, back: string];

export const ART_STYLES: readonly ArtInfo[] = [
  {
    id: 'classic',
    name: 'Classic',
    note: 'Sunlit painted cartography and diorama.',
    index: 0,
    sea: [127, 155, 179],
    paper: [247, 244, 235],
    blank: '#efdfb8',
    rim: '#8a744a',
    labelFill: '#f7f4eb',
    labelStroke: '#3f4330',
    gridInk: [.045, .045, .025],
    fogPaper: [.70, .62, .44],
  },
  {
    id: 'parchment',
    name: 'Parchment & Ink',
    note: 'Antique vellum, engraved coasts and sepia ink.',
    index: 1,
    sea: [236, 224, 194],
    paper: [226, 211, 176],
    blank: '#e8d9b5',
    rim: '#6b5036',
    labelFill: '#2d2014',
    labelStroke: '#f6eedb',
    gridInk: [.16, .10, .055],
    fogPaper: [.84, .76, .58],
  },
  {
    id: 'shadow',
    name: 'Shadow & Slate',
    note: 'Moonlit obsidian, cool slate and warm embers.',
    index: 2,
    sea: [24, 32, 44],
    paper: [19, 23, 31],
    blank: '#1b2029',
    rim: '#58667a',
    labelFill: '#ebe4d5',
    labelStroke: '#10131a',
    gridInk: [.72, .76, .84],
    fogPaper: [.11, .13, .17],
  },
];

const BY_ID: Record<ArtStyle, ArtInfo> = {
  classic: ART_STYLES[0],
  parchment: ART_STYLES[1],
  shadow: ART_STYLES[2],
};

/** Normalises any saved value to a known style, defaulting to Classic. */
export const artOf = (value?: unknown): ArtStyle => value === 'parchment' || value === 'shadow' ? value : 'classic';
export const artInfo = (style?: unknown): ArtInfo => BY_ID[artOf(style)];

/** Daylight curves per style: hour, sun colour, strength, sky, ground bounce, sky strength, backdrop. */
export const DAY_STOPS: Record<ArtStyle, DayStop[]> = {
  classic: [
    [0, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a'],
    [5, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#2c3850'],
    [6.5, '#ffb37a', 2.0, '#b7a9b8', '#6b5a4a', 1.25, '#8f8794'],
    [8, '#ffe8c6', 3.3, '#cfdcec', '#9b8763', 1.45, '#8ba0b3'],
    [12, '#fff3dc', 3.5, '#dbe6f2', '#a8956e', 1.6, '#93a8ba'],
    [16, '#ffe2b0', 3.3, '#d3dbe6', '#9b8763', 1.45, '#8fa1b1'],
    [18.5, '#ff9a5c', 2.3, '#c3a5a8', '#6b5a4a', 1.2, '#a08a8c'],
    [20, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#33405a'],
    [24, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a'],
  ],
  parchment: [
    [0, '#b9c2d6', .95, '#7e8394', '#4d4438', 1.55, '#4c4952'],
    [5, '#c2c4d1', .95, '#888894', '#564b3d', 1.55, '#585258'],
    [6.5, '#ffcf94', 2.15, '#e2cdb0', '#9a805d', 1.45, '#c8b496'],
    [8, '#fff0d2', 3.15, '#f0e5cd', '#bfa984', 1.65, '#dfd1b4'],
    [12, '#fff7e6', 3.35, '#f5ecd9', '#c9b48f', 1.75, '#e8dcc0'],
    [16, '#ffe9c2', 3.15, '#ede0c6', '#bca682', 1.65, '#dfd0b0'],
    [18.5, '#f2b076', 2.3, '#d9be9f', '#8e7353', 1.4, '#c4a889'],
    [20, '#b9c2d6', .95, '#7e8394', '#4d4438', 1.55, '#544e56'],
    [24, '#b9c2d6', .95, '#7e8394', '#4d4438', 1.55, '#4c4952'],
  ],
  shadow: [
    [0, '#8baee0', 1.15, '#4b5f82', '#1e2432', 1.75, '#131924'],
    [5, '#92b2df', 1.15, '#526587', '#232938', 1.75, '#171f2d'],
    [6.5, '#d98c72', 1.9, '#6c687c', '#36333d', 1.45, '#2b2c39'],
    [8, '#c5d6ec', 2.65, '#7d92b0', '#444c59', 1.65, '#253142'],
    [12, '#d4e2f4', 2.85, '#8ea3bf', '#4e5766', 1.75, '#2d3b4e'],
    [16, '#c2d0e4', 2.65, '#7a8da8', '#444b58', 1.65, '#263242'],
    [18.5, '#d67e5c', 2.0, '#6a5d6c', '#342c33', 1.4, '#2a2634'],
    [20, '#8baee0', 1.15, '#4b5f82', '#1e2432', 1.75, '#161d2b'],
    [24, '#8baee0', 1.15, '#4b5f82', '#1e2432', 1.75, '#131924'],
  ],
};
