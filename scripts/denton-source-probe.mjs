import { readFileSync } from "node:fs";
import { arcgisForZip } from "../supabase/functions/get-address-report/sources/arcgis.ts";
const reg = JSON.parse(readFileSync("supabase/functions/get-address-report/jurisdiction-registry.json","utf8"));
const entries = reg.arcgis.filter(e=>e.registry_id.startsWith("hawaii-county-"));
console.log("entries", entries.map(e=>e.registry_id));
const communities = [{ state:"HI", county:"Hawaii" }];
for (const zip of ["96740"]) {
  const r = await arcgisForZip(zip, communities, entries, { fetch, zipCentroid:{lat:19.6531,lng:-155.9798} });
  console.log("RESULT", JSON.stringify(Object.keys(r)));
  const recs = r.records ?? r.sites ?? [];
  console.log("records", recs.length);
  for (const rep of (r.reports??[])) console.log("REPORT", JSON.stringify(rep).slice(0,900));
  for (const s of recs.slice(0,6)) console.log("SAMPLE", JSON.stringify(s).slice(0,500));
}
