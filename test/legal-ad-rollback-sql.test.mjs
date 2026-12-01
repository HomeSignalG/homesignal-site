import fs from 'node:fs';
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + m); if (!c) bad++; };
for (const f of ['legal-ad-tile-tags-rollback.sql', 'legal-ad-topic-gate-rollback.sql']) {
  const s = fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
  const code = s.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  ok(!/098f6335|6b82d581|5e7d696f|0e5887c7|b0d1bdb5/.test(code), f + ': restores no old md5 (removes only its own fragments from the live body)');
  ok(/pg_get_functiondef\(p\.oid\) into d from pg_proc/.test(code), f + ': reads the CURRENT live body');
  ok(/raise exception '[^']*times in the live body; refusing/.test(code), f + ': fails closed when a fragment is not found exactly once');
  ok(/insert into public\.app_refresh_zip_def_archive/.test(code), f + ': archives the live body before changing it');
}
process.exit(bad ? 1 : 0);
