-- Tab 2 evidence times read FULL-scope runs only (2026-11-30). Splices the two live functions, so nothing else in them is retyped.
-- Fails closed: each replacement must match exactly once, and the function must carry the new text afterwards.
do $$
declare d text; n int; r text;
begin
  -- 1. hs_zip_coverage_gaps(): latest evidence row
  d := pg_get_functiondef('public.hs_zip_coverage_gaps()'::regprocedure);
  r := 'from public.feed_read_outcome o order by o.attempted_at desc, o.id desc limit 1;';
  n := (length(d) - length(replace(d, r, ''))) / length(r);
  if n = 1 then
    execute replace(d, r, 'from public.feed_read_outcome o where o.scope = ''full'' order by o.attempted_at desc, o.id desc limit 1;');
  elsif position('o.scope = ''full'' order by o.attempted_at desc' in d) = 0 then
    raise exception 'hs_zip_coverage_gaps: anchor appeared % times', n;
  end if;
  -- 2. hs_feed_inventory_summary(): newest outcome time
  d := pg_get_functiondef('public.hs_feed_inventory_summary()'::regprocedure);
  r := '''latest_outcome_at'', max(last_attempt_at),';
  n := (length(d) - length(replace(d, r, ''))) / length(r);
  if n = 1 then
    execute replace(d, r, '''latest_outcome_at'', (select max(o.attempted_at) from public.feed_read_outcome o where o.scope = ''full''),');
  elsif position('where o.scope = ''full''),' in d) = 0 then
    raise exception 'hs_feed_inventory_summary: anchor appeared % times', n;
  end if;
  if position('o.scope = ''full''' in pg_get_functiondef('public.hs_zip_coverage_gaps()'::regprocedure)) = 0
     or position('o.scope = ''full''' in pg_get_functiondef('public.hs_feed_inventory_summary()'::regprocedure)) = 0 then
    raise exception 'splice did not take';
  end if;
end $$;
