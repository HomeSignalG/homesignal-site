// 2026-12-07: the county overwrote PERMIT_NO and TMK1 with 1 on every row of Special_Permits layer 25
// (1,232 of 1,234; the other 2 null), so the old window PERMIT_NO >= 2025000000 matched 0 rows.
// The window now reads the year folder in LINK2 (21 rows for 2025-2026 on the live layer), the record is
// identified by its own LINK2, and the case number (now the constant 1) is no longer displayed.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, n, d) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + n + (!c && d ? '\n     ' + d : '')); if (!c) fails++; };
const REG = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const e = REG.arcgis.find((x) => x.registry_id === 'hawaii-county-special-permits');
ok(!!e, 'entry exists');
ok(!/PERMIT_NO/.test(e.extra_where), 'window no longer reads PERMIT_NO', e.extra_where);
for (const y of ['2025', '2026']) ok(e.extra_where.includes(`'%/year${y}/%'`), `window includes the ${y} folder`);
ok(JSON.stringify(e.identity_fields) === '["LINK2"]', 'record identity is its own LINK2');
ok(!('case_number' in e.column_map), 'constant PERMIT_NO is not shown as the case number');
ok(e.column_map.record_url === 'LINK2', 'record link is LINK2');
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
