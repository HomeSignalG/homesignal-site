#!/usr/bin/env node
// mdot-stip-projects is RECOVERY, not PROVEN (docs/n5-mdot-stip-recovery-2026-12-05.sql).
//
// WHY. PROVEN serves ONE stored point per source_key and rejects a key with more than one distinct
// coordinate (geo.n5_gen_prepare_publish, MULTI_COORD_UNRESOLVED). MDOT's STIP layer is a point layer whose
// jobs often have several points, so 123 keys were rejected each generation. RECOVERY re-reads the
// publisher's geometry and keeps every feature (scripts/n5_shard.py recover_shard).
//
// WHAT THIS PINS (offline; no database): the migration is guarded and touches only this source, the
// registry entry is one the recovery fetcher can read, the source is not on the recovery exclusion list,
// and the classifier's own policy is still "ArcGIS layer with geometry -> RECOVERY" - the rule the change
// brings this source back into line with.
//
// Run: node test/n5-mdot-stip-recovery.test.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d === undefined ? '' : '  ' + JSON.stringify(d))); } };

const ID = 'mdot-stip-projects';
const SQL = read('docs/n5-mdot-stip-recovery-2026-12-05.sql');
// executable text only: comments stripped, so a comment cannot satisfy a pin
const EXEC = SQL.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');

// 1. the migration
ok(/select count\(\*\) into v_building from geo\.n5_generation where state = 'BUILDING'/.test(EXEC)
   && /if v_building > 0 then\s+raise exception 'a generation is BUILDING/.test(EXEC), '1a: refuses while a generation is BUILDING');
ok(/v_t is distinct from 'PROVEN'/.test(EXEC) && /raise exception 'mdot-stip-projects treatment is %, expected PROVEN'/.test(EXEC),
   '1b: refuses unless the row is currently PROVEN');
ok(/if v_t = 'RECOVERY' then\s+raise notice 'already applied';\s+return;/.test(EXEC), '1c: a second apply is a no-op');
const updates = EXEC.match(/update\s+geo\.n5_accepted_source[\s\S]*?;/gi) || [];
ok(updates.length === 1 && /set treatment = 'RECOVERY'/.test(updates[0])
   && /registry_id = 'mdot-stip-projects' and treatment = 'PROVEN'/.test(updates[0]), '1d: exactly one UPDATE, scoped to this registry and to PROVEN', updates);
ok(/post-check failed: treatment %/.test(EXEC), '1e: reads the row back and fails if it is not RECOVERY');
ok(/update geo\.n5_accepted_source set treatment = 'PROVEN' where registry_id = 'mdot-stip-projects'/.test(SQL.replace(/^--\s*/gm, '')),
   '1f: the rollback is written beside it');
ok(!/\b(delete|insert|drop|truncate|alter)\b/i.test(EXEC), '1g: no delete, insert, drop, truncate or alter');
ok((EXEC.match(/registry_id\s*=\s*'[^']+'/g) || []).every((s) => s.includes(ID)), '1h: no other registry id appears in executable text');

// 2. the registry entry the recovery fetcher will read
const reg = JSON.parse(read('supabase/functions/get-address-report/jurisdiction-registry.json'));
const entry = (reg.arcgis || []).find((e) => e.registry_id === ID);
ok(!!entry, '2a: the registry carries the entry as an ArcGIS source');
ok(entry && /^https:\/\/.+\/FeatureServer\/\d+$/.test(entry.service_url || ''), '2b: it has an ArcGIS layer service_url', entry && entry.service_url);
ok(entry && (entry.column_map || {}).case_number === 'JOBNET_ID', '2c: identity is the single field JOBNET_ID (fetch_features reads column_map.case_number)', entry && entry.column_map);
ok(entry && !entry.identity_fields && !entry.identity_aliases_file, '2d: no compound identity or alias file, which fetch_features does not support/guard here');

// 3. the fetcher and the classifier
const SHARD = read('scripts/n5_shard.py');
const excluded = (SHARD.match(/EXCLUDED_SOURCES = \{([\s\S]*?)\n\}/) || [, ''])[1];
ok(excluded && !excluded.includes(ID), '3a: not on the recovery EXCLUDED_SOURCES list');
ok(/Publisher feature multiplicity is preserved \(one row per source_key x OBJECTID\)/.test(SHARD), '3b: recover_shard preserves publisher feature multiplicity');
const CLS = read('scripts/n5_classify_sources.py');
ok(/if gt in GEOMETRY_TYPES:\s+return "RECOVERY"/.test(CLS) && /"esriGeometryPoint"/.test(CLS),
   '3c: the classifier policy is ArcGIS layer with geometry (point included) -> RECOVERY');

// 4. the rule that rejected the keys is still the one this change answers
const D = read('docs/n5-generation-publish-part-d.sql');
ok(/count\(distinct \(e\.lat, e\.lng\)\) filter/.test(D) && /'MULTI_COORD_UNRESOLVED'/.test(D) && /a\.treatment = 'PROVEN'/.test(D),
   '4: the proven-point rule still applies only to PROVEN sources and rejects a key with more than one coordinate');

// 5. a key PROVEN in an earlier generation must still be fetched when its source becomes RECOVERY.
// geo.n5_geom holds one provenance=proven_stored_point row (pt:1) for every such key. Publish and the key
// verdicts read only recovered_authoritative rows, so the recovery cache probe must count only those too.
// Measured 2026-12-06: 601 mdot keys, each with exactly one proven row and no recovered row, were filed
// RECOVERY_NOT_RETURNED because the probe treated the proven row as a cache hit.
const probe = SHARD.slice(SHARD.indexOf('"cache probe"') - 900, SHARD.indexOf('"cache probe"'));
ok(/from geo\.n5_geom g/.test(probe) && /g\.provenance = 'recovered_authoritative'/.test(probe),
   '5a: the recovery cache probe counts only recovered_authoritative geometry');
ok(/h\.has_geom/.test(SHARD) && /gg?\.provenance = 'recovered_authoritative'\) as has_geom/.test(SHARD),
   '5b: the key verdict also reads only recovered_authoritative geometry (the two now agree)');

// 6. a captured key whose app_projects row has since left carries no identity basis (freeze LEFT JOINs app_projects),
// so recovery treats it as recoverable and looks its id up as the registry's case-number column. Measured 2026-12-10:
// 7 txdot keys (OBJECTIDs 38008, 43345, ...) were filed RECOVERY_NOT_RETURNED because the key tail was an OBJECTID
// while the registry's identity is CONTROL_SECT_JOB; none of the 7 rows is in app_projects now. The verdict must say so.
ok(/'basis', coalesce\(f\.source_key_basis, 'UNKNOWN_ROW_LEFT_APP_PROJECTS'\)/.test(SHARD),
   '6: a key verdict for a key with no stored basis names UNKNOWN_ROW_LEFT_APP_PROJECTS instead of dropping the basis');

console.log('\n' + (n - bad) + ' passed, ' + bad + ' failed of ' + n);
process.exit(bad ? 1 : 0);
