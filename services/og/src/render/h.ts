// A tiny element builder for satori, so the service needs no JSX build step.
export type Style = Record<string, string | number>
export interface El {
  type: string
  props: { style?: Style; children?: Child | Child[]; [k: string]: unknown }
}
export type Child = El | string | number | null | undefined | false

export function h(type: string, style: Style, ...children: Child[]): El {
  const kids = children.filter((c) => c !== null && c !== undefined && c !== false)
  // satori wants display:flex on any div with more than one child.
  return { type, props: { style: type === 'div' ? { display: 'flex', boxSizing: 'border-box', ...style } : style, children: kids.length === 1 ? kids[0] : kids } }
}

export const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

export function img(src: string, width: number, height: number, style: Style = {}): El {
  return { type: 'img', props: { src, width, height, style: { width, height, ...style } } }
}
