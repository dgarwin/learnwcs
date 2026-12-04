// Copies the single-file build to the two places GitHub Pages can serve it from:
// dist/index.html (Actions deploy) and ./index.html (deploy from the branch root).
import { copyFileSync } from 'node:fs'

copyFileSync('dist/app.html', 'dist/index.html')
copyFileSync('dist/app.html', 'index.html')
console.log('Wrote dist/index.html and ./index.html')
