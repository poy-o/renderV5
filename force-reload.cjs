const fs = require('fs'); // stupid hack to force vite to reload
const path = 'index.html';// this is needed for hot reload wasm to work
let html = fs.readFileSync(path, 'utf8');
if (html.trimEnd().endsWith('<!---->')) {
  html = html.trimEnd().replace(/<!---->\s*$/, '');
} else {
  html = html.trimEnd() + '\n<!---->';
}
fs.writeFileSync(path, html);
