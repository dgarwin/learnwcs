// Renders a canvas component (*.dc.html) to a standalone HTML fragment by running
// its own logic: the <script type="text/x-dc"> class is evaluated with a minimal
// DCLogic stand-in, renderVals() is called with the given props, and the
// {{name}} holes in the <x-dc> template are filled in. No screenshots involved.
//
//   node docs/pixel/render-mockup.mjs <Component.dc.html> '<props json>' > out.html
import { readFileSync } from 'node:fs'

const [file, propsJson = '{}'] = process.argv.slice(2)
const src = readFileSync(file, 'utf8')
const template = src.match(/<x-dc>([\s\S]*?)<\/x-dc>/)[1].replace(/<helmet>[\s\S]*?<\/helmet>/, '').trim()
const script = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1]

class DCLogic {
  constructor(props) {
    this.props = props
  }
}
const Component = new Function('DCLogic', `${script}\nreturn Component`)(DCLogic)
const vals = new Component(JSON.parse(propsJson)).renderVals()
const html = template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => {
  const v = k.split('.').reduce((o, p) => o?.[p], vals)
  if (v === undefined) throw new Error(`no value for {{${k}}}`)
  return String(v)
})
process.stdout.write(html.replace(/<svg /g, '<svg xmlns="http://www.w3.org/2000/svg" ') + '\n')
