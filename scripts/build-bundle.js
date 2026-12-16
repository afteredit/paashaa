'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const files = fs.readdirSync(root)
  .filter((name) => name.endsWith('.gs'))
  .sort();
const bundle = files
  .map((name) => fs.readFileSync(path.join(root, name), 'utf8'))
  .join('\n\n');

fs.writeFileSync(path.join(root, 'code.js'), bundle);
console.log(`Built code.js from ${files.length} Apps Script source files.`);
