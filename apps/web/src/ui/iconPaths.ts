// Pixel icon paths from the canvas mockups (16×16 grid).
export const ICONS = {
  home: 'M7 1h2v1H7zM5 2h6v2H5zM3 4h10v2H3zM4 6h3v8H4zM9 6h3v8H9zM7 6h2v3H7z',
  map: 'M1 3h4v11H1zM6 2h4v11H6zM11 3h4v11h-4z',
  train: 'M1 6h2v4H1zM3 4h2v8H3zM5 7h6v2H5zM11 4h2v8h-2zM13 6h2v4h-2z',
  ranks: 'M6 2h4v12H6zM1 6h4v8H1zM11 9h4v5h-4z',
  people: 'M3 2h3v3H3zM2 6h5v6H2zM10 2h3v3h-3zM9 6h5v6H9zM3 12h1v3H3zM5 12h1v3H5zM10 12h1v3h-1zM12 12h1v3h-1z',
  sparkle: 'M7 1h2v4H7zM7 11h2v4H7zM1 7h4v2H1zM11 7h4v2h-4zM6 6h4v4H6z',
  back: 'M9 2h2v2H9zM7 4h2v2H7zM5 6h2v4H5zM7 10h2v2H7zM9 12h2v2H9z',
  qr: 'M0 0h7v7H0zM9 0h7v7H9zM0 9h7v7H0zM9 9h3v3H9zM13 13h3v3h-3z',
} as const

export type IconName = keyof typeof ICONS
