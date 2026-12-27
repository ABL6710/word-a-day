// Prints the PINS line for loader.js: the SHA-256 of every code file as it is now.
// With it in the loader, the phone only accepts these exact code files; words.json and
// config.json still update by themselves.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const CODE = ['src/core.js', 'src/widget.js', 'index.html', 'style.css', 'app.js'];
const pins = {};
for (const file of CODE) {
  pins[file] = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', file))).digest('hex');
}
console.log('const PINS = ' + JSON.stringify(pins) + ';');
