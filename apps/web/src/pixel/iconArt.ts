// Pixel icons from the canvas mockups. Each icon is a small grid and one or
// more layers; a layer without a fill uses `currentColor` (or the `color` prop).
// Content-type icons (video, song, playlist, note, drill, book) keep their own colours.

export interface IconLayer {
  d: string
  fill?: string
  evenOdd?: boolean
}
export interface IconArt {
  grid: [w: number, h: number]
  layers: IconLayer[]
}

const mono = (grid: [number, number], d: string, evenOdd = false): IconArt => ({ grid, layers: [{ d, evenOdd }] })

export const PIXEL_ICONS = {
  // tab bar (TabBar.dc.html)
  home: mono([16, 16], 'M7 1h2v1H7zM5 2h6v2H5zM3 4h10v2H3zM4 6h3v8H4zM9 6h3v8H9zM7 6h2v3H7z'),
  map: mono([16, 16], 'M1 3h4v11H1zM6 2h4v11H6zM11 3h4v11h-4z'),
  train: mono([16, 16], 'M1 6h2v4H1zM3 4h2v8H3zM5 7h6v2H5zM11 4h2v8h-2zM13 6h2v4h-2z'),
  ranks: mono([16, 16], 'M6 2h4v12H6zM1 6h4v8H1zM11 9h4v5h-4z'),
  settings: mono([16, 16], 'M4 4h8v8H4zM6 6h4v4H6zM7 1h2v3H7zM7 12h2v3H7zM1 7h3v2H1zM12 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2z', true),
  // home choices (Home.dc.html)
  people: mono([16, 16], 'M3 2h3v3H3zM2 6h5v6H2zM10 2h3v3h-3zM9 6h5v6H9zM3 12h1v3H3zM5 12h1v3H5zM10 12h1v3h-1zM12 12h1v3h-1z'),
  // Starred: listed first. Drawn in the color given (gold on, grey off).
  star: mono([16, 16], 'M7 0h2v3H7zM6 3h4v2H6zM0 5h16v2H0zM1 7h14v1H1zM2 8h12v1H2zM3 9h10v2H3zM3 11h4v1H3zM9 11h4v1H9zM2 12h4v2H2zM10 12h4v2h-4zM2 14h2v1H2zM12 14h2v1h-2z'),
  // How it feels (the feedback question): three faces.
  faceSad: mono([16, 16], 'M5 1h6v1H5zM3 2h2v1H3zM11 2h2v1h-2zM2 3h1v2H2zM13 3h1v2h-1zM1 5h1v6H1zM14 5h1v6h-1zM2 11h1v2H2zM13 11h1v2h-1zM3 13h2v1H3zM11 13h2v1h-2zM5 14h6v1H5zM5 5h2v2H5zM9 5h2v2H9zM6 9h4v1H6zM5 10h1v1H5zM10 10h1v1h-1zM4 11h1v1H4zM11 11h1v1h-1z'),
  faceNeutral: mono([16, 16], 'M5 1h6v1H5zM3 2h2v1H3zM11 2h2v1h-2zM2 3h1v2H2zM13 3h1v2h-1zM1 5h1v6H1zM14 5h1v6h-1zM2 11h1v2H2zM13 11h1v2h-1zM3 13h2v1H3zM11 13h2v1h-2zM5 14h6v1H5zM5 5h2v2H5zM9 5h2v2H9zM5 10h6v1H5z'),
  faceHappy: mono([16, 16], 'M5 1h6v1H5zM3 2h2v1H3zM11 2h2v1h-2zM2 3h1v2H2zM13 3h1v2h-1zM1 5h1v6H1zM14 5h1v6h-1zM2 11h1v2H2zM13 11h1v2h-1zM3 13h2v1H3zM11 13h2v1h-2zM5 14h6v1H5zM5 5h2v2H5zM9 5h2v2H9zM4 9h1v1H4zM11 9h1v1h-1zM5 10h1v1H5zM10 10h1v1h-1zM6 11h4v1H6z'),
  // Give feedback (main menu): a speech bubble with three dots.
  chat: mono([16, 16], 'M2 2h12v1H2zM1 3h14v7H1zM2 10h12v1H2zM4 11h3v2H4zM4 13h1v1H4zM4 6h2v2H4zM7 6h2v2H7zM10 6h2v2h-2z', true),
  // A note on how a drill went (Session done, beside How did it feel?).
  pencil: mono([16, 16], 'M11 1h4v1h-4zM10 2h4v1h-4zM9 3h1v1h-1zM12 3h1v1h-1zM8 4h4v1h-4zM7 5h4v1h-4zM6 6h4v1h-4zM5 7h4v1h-4zM4 8h4v1h-4zM3 9h4v1h-4zM2 10h4v1h-4zM1 11h4v1h-4zM1 12h3v1H1zM1 13h2v1H1zM1 14h1v1H1z'),
  sparkle: mono([16, 16], 'M7 1h2v4H7zM7 11h2v4H7zM1 7h4v2H1zM11 7h4v2h-4zM6 6h4v4H6z'),
  // library (Library.dc.html)
  list: mono([16, 16], 'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'),
  // headers: back chevron, close, search (many screens, WorldMap.dc.html)
  back: mono([10, 12], 'M6 1h2v2H6zM4 3h2v2H4zM2 5h2v2H2zM4 7h2v2H4zM6 9h2v2H6z'),
  close: mono([9, 9], 'M0 0h2v2H0zM2 2h2v2H2zM4 4h1v1H4zM5 5h2v2H5zM7 7h2v2H7zM7 0h2v2H7zM5 2h2v2H5zM2 5h2v2H2zM0 7h2v2H0z'),
  search: mono([10, 10], 'M2 0h4v1H2zM1 1h1v1H1zM6 1h1v1H6zM0 2h1v4H0zM7 2h1v4H7zM1 6h1v1H1zM6 6h1v1H6zM2 7h4v1H2zM7 7h1v1H7zM8 8h1v1H8zM9 9h1v1H9z'),
  // scan · my card (Home.dc.html): three finder squares with holes, and a corner
  scan: mono([9, 9], 'M0 0h4v4H0zM1 1v2h2V1zM5 0h4v4H5zM6 1v2h2V1zM0 5h4v4H0zM1 6v2h2V6zM5 5h2v2H5zM7 7h2v2H7z', true),
  qr: mono([16, 16], 'M0 0h7v7H0zM9 0h7v7H9zM0 9h7v7H0zM9 9h3v3H9zM13 13h3v3h-3z'),
  // share: an arrow up out of a tray (no mockup icon; drawn on the same 16 grid)
  share: mono([16, 16], 'M7 1h2v1H7zM6 2h4v1H6zM5 3h6v1H5zM7 4h2v7H7zM2 7h3v2H2zM11 7h3v2h-3zM2 9h2v4H2zM12 9h2v4h-2zM2 13h12v2H2z'),
  play: mono([12, 12], 'M3 1h2v10H3zM5 2h2v8H5zM7 3h2v6H7zM9 5h1v2H9z'),
  // content types (Library.dc.html, ContentView.dc.html)
  video: {
    grid: [24, 24],
    layers: [
      { d: 'M2 4h20v14H2z', fill: '#3fd6c4' },
      { d: 'M4 6h16v10H4z', fill: '#0b0b0d' },
      { d: 'M10 8h2v6h-2zM12 9h2v4h-2zM14 10h2v2h-2zM9 19h6v2H9z', fill: '#f5f0e6' },
    ],
  },
  song: { grid: [24, 24], layers: [{ d: 'M14 3h2v13h-2zM16 3h5v3h-5zM8 14h8v6H8z', fill: '#ffc94a' }] },
  playlist: {
    grid: [24, 24],
    layers: [
      { d: 'M2 4h14v2H2zM2 9h14v2H2zM2 14h9v2H2z', fill: '#f5f0e6' },
      { d: 'M18 9h2v10h-2zM14 16h6v4h-6z', fill: '#ff7a66' },
    ],
  },
  note: {
    grid: [24, 24],
    layers: [
      { d: 'M4 2h16v20H4z', fill: '#f5f0e6' },
      { d: 'M4 2h3v20H4z', fill: '#ff7a66' },
      { d: 'M9 7h8v2H9zM9 11h8v2H9zM9 15h5v2H9z', fill: '#0b0b0d' },
    ],
  },
  // A drill is a power drill: gold body, grey chuck, cream bit, coral grip, grey battery.
  drill: {
    grid: [24, 24],
    layers: [
      { d: 'M3 5h14v7H3z', fill: '#ffc94a' },
      { d: 'M5 7h1v3H5zM8 7h1v3H8z', fill: '#a87a1e' },
      { d: 'M17 6h2v5h-2z', fill: '#b2b2bd' },
      { d: 'M19 8h4v1h-4z', fill: '#f5f0e6' },
      { d: 'M7 12h5v7H7z', fill: '#ff7a66' },
      { d: 'M12 12h1v3h-1z', fill: '#f5f0e6' },
      { d: 'M5 19h9v3H5z', fill: '#b2b2bd' },
    ],
  },
  // A collection is a book: teal cover, darker spine, cream pages and title lines.
  book: {
    grid: [24, 24],
    layers: [
      { d: 'M4 2h16v19H4z', fill: '#3fd6c4' },
      { d: 'M4 2h3v19H4z', fill: '#1f6f68' },
      { d: 'M9 6h8v2H9zM9 10h6v1H9z', fill: '#0b0b0d' },
      { d: 'M6 21h14v1H6z', fill: '#f5f0e6' },
    ],
  },
  // Quick practice: a gold lightning bolt.
  bolt: {
    grid: [24, 24],
    layers: [
      { d: 'M12 1h6v3h-6zM10 4h6v3h-6zM8 7h6v3H8zM6 10h12v3H6zM11 13h5v3h-5zM9 16h5v3H9zM7 19h5v4H7z', fill: '#ffc94a' },
      { d: 'M12 1h2v3h-2zM10 4h2v3h-2zM8 7h2v3H8zM6 10h2v3H6z', fill: '#fff0b8' },
    ],
  },
  // Smart collection: a pink brain, two halves with folds.
  brain: {
    grid: [24, 24],
    layers: [
      { d: 'M6 3h5v2H6zM13 3h5v2h-5zM4 5h7v2H4zM13 5h7v2h-7zM3 7h8v9H3zM13 7h8v9h-8zM4 16h7v2H4zM13 16h7v2h-7zM6 18h5v2H6zM13 18h5v2h-5z', fill: '#ff8fb1' },
      { d: 'M5 9h4v1H5zM8 10h1v2H8zM5 13h4v1H5zM15 9h4v1h-4zM15 10h1v2h-1zM15 13h4v1h-4z', fill: '#b8456c' },
      { d: 'M11 19h2v3h-2z', fill: '#b8456c' },
    ],
  },
} satisfies Record<string, IconArt>

export type IconName = keyof typeof PIXEL_ICONS
export const ICON_NAMES = Object.keys(PIXEL_ICONS) as IconName[]

