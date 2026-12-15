// satori lays the picture out as SVG; resvg turns it into a PNG.
import { Resvg } from '@resvg/resvg-js'
import satori from 'satori'
import type { View } from '../views.ts'
import { loadFonts } from './fonts.ts'
import { layout, SIZES, type Size } from './layouts.ts'

export async function renderSvg(v: View, size: Size): Promise<string> {
  const { width, height } = SIZES[size]
  // satori's types want a ReactNode; our plain element objects are what JSX makes.
  return satori(layout(v, size) as unknown as Parameters<typeof satori>[0], { width, height, fonts: loadFonts() })
}

export async function renderPng(v: View, size: Size): Promise<Buffer> {
  const svg = await renderSvg(v, size)
  return new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } }).render().asPng()
}
