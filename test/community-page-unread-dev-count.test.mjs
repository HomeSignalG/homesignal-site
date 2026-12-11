// A ZIP page whose development read is not complete (no Census area, or a failed read) must not
// print the stored development count in the tile or the section heading: it would sit beside the
// sentence saying development records cannot be shown for the ZIP (98009: "31 records").
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'lib/community-page.js'), 'utf8');
const f = [];
if (!/statTile\(devReadComplete \? devTotal : '\\u2014', 'Development projects'/.test(src)) f.push('tile does not dash an unread count');
if (!/Development &amp; growth' \+ \(devReadComplete \? ' <span class="gc">— '/.test(src)) f.push('heading prints the count without a complete read');
if (/Development &amp; growth <span class="gc">— ' \+ devTotal/.test(src)) f.push('old unconditional heading count is back');
if (f.length) { console.error(f.join('\n')); process.exit(1); }
console.log('ok');
