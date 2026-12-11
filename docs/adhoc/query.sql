select u.source_key, u.zip, left(u.detail::text,260) d from geo.n5_generation_unresolved u
where u.generation_id='n5-national-2026-12-10' and u.reason_code='RECOVERY_NOT_RETURNED' order by 1;
