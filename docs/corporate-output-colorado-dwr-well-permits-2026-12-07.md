# Colorado DWR well permits: terms applicability (2026-12-07)

Dataset: Colorado Division of Water Resources, "Well Permits" on data.colorado.gov (Socrata `wumm-7awb`). Registry id `colorado-dwr-well-permits`.

- **License field on the dataset:** empty (read 2026-12-07).
- **State of Colorado data-site terms, as read:** "Applications using data supplied by this site must include the following disclaimers on their sites: 'The data made available here has been modified for use from its original source, which is the State of Colorado.'" No commercial-use bar was found.
- **Credit line:** that sentence, word for word, in `supabase/functions/_shared/source-attribution.json`. Pages print it through `lib/generated/source-notes.js` (Map 1 popup and list card, ZIP page development card); the Development Activity Report prints it as the record's attribution.
- **Evidence label:** the registry entry's `evidence_label` ("Proxy: a state well permit, not a building or land-use filing") is printed beside the record wherever the credit is. A well permit is a stand-in for activity (gravel pit, dewatering, general-purpose use), never a filing for a project.
- **Chip mapping (unchanged):** Gravel Pit and Dewatering Well = Industrial; General Purpose = Other project.
- **Status: CLEARED WITH ATTRIBUTION.** Dataset `wumm-7awb`.
- Under the national source policy (2026-11-01) no per-source approval is needed; the credit is the state's own disclaimer requirement.
