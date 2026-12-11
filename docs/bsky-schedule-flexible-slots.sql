-- Bluesky schedule: 0 to 4 posting times per kind per day (founder, 2026-12-11).
-- "since i paused on video posts in evening on tab 12. fill the 2 evening slots with bluesky posts.. so thats 4 mp posts a day"
--
-- Before: bsky_schedule_slot.slot_no was 1..2 and bsky_schedule_expand demanded EXACTLY 2 MAPS and 2 video times a day,
-- so Tab 12 could not hold 4 MAPS times. The posting functions (bsky_next_slot, bsky_slot_check, bsky_publish_budget,
-- the overview) already work from per-day counts and needed no change.
--
-- PART A (structure) is generic and idempotent. PART B (the data) is this decision: MAPS 4 a day, video 0.
-- Part A is fail-closed on the live body of bsky_schedule_expand (md5 of prosrc read 2026-12-11).
-- Rollback: docs/bsky-schedule-flexible-slots.rollback.sql.

-- ===================================================== PART A ======================================================
do $guard$
declare h text;
begin
  select md5(prosrc) into h from pg_proc where oid = 'public.bsky_schedule_expand(jsonb)'::regprocedure;
  -- either the 2026-12-11 body this file was written against, or this file's own body (a replay)
  if h <> '9703d447fdc23f2186b05d479c9adeb9'
     and (select position('needs 0 to 4 times' in prosrc) from pg_proc where oid = 'public.bsky_schedule_expand(jsonb)'::regprocedure) = 0 then
    raise exception 'bsky_schedule_expand changed since 2026-12-11 (md5 %); re-read the live body and re-author this file', h;
  end if;
end
$guard$;

alter table public.bsky_schedule_slot drop constraint if exists bsky_schedule_slot_slot_no_check;
alter table public.bsky_schedule_slot add constraint bsky_schedule_slot_slot_no_check check (slot_no >= 1 and slot_no <= 4);

create or replace function public.bsky_schedule_expand(p_slots jsonb, out slots jsonb, out problems text[])
 returns record
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  gap int := (select min_gap_minutes from public.bsky_schedule_config where id);
  dw int;
  nx int;
  src jsonb;
  k text;
  t jsonb;
  mins int[];
  all_m int[];
  first_m int[] := array_fill(null::int, array[7]);
  last_m int[] := array_fill(null::int, array[7]);
  i int; j int; n int;
begin
  slots := '{}'::jsonb;
  problems := '{}';
  if p_slots is null or jsonb_typeof(p_slots) <> 'object' then
    problems := array['settings must be an object']; return;
  end if;
  for dw in 0..6 loop
    src := coalesce(p_slots -> dw::text, case when dw in (0, 6) then p_slots -> 'weekend' else p_slots -> 'weekday' end);
    if src is null or jsonb_typeof(src) <> 'object' then
      problems := problems || format('no times for day %s', dw); continue;
    end if;
    all_m := '{}';
    foreach k in array array['maps', 'video'] loop
      t := src -> k;
      if t is null or jsonb_typeof(t) <> 'array' or jsonb_array_length(t) > 4 then
        problems := problems || format('day %s: %s needs 0 to 4 times', dw, k); continue;
      end if;
      mins := '{}';
      for i in 0..jsonb_array_length(t) - 1 loop
        if coalesce(t ->> i, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
          problems := problems || format('day %s: %s time "%s" is not HH:MM', dw, k, coalesce(t ->> i, ''));
        else
          mins := mins || (split_part(t ->> i, ':', 1)::int * 60 + split_part(t ->> i, ':', 2)::int);
        end if;
      end loop;
      all_m := all_m || mins;
    end loop;
    n := coalesce(array_length(all_m, 1), 0);
    if n = 0 then
      problems := problems || format('day %s: at least one time is needed', dw);
    else
      select array_agg(x order by x) into all_m from unnest(all_m) x;
      for i in 1..n - 1 loop
        for j in i + 1..n loop
          if all_m[j] - all_m[i] < gap then
            problems := problems || format('day %s: two times are only %s minutes apart (the minimum is %s)', dw, all_m[j] - all_m[i], gap);
          end if;
        end loop;
      end loop;
      first_m[dw + 1] := all_m[1];
      last_m[dw + 1] := all_m[n];
    end if;
    slots := slots || jsonb_build_object(dw::text, jsonb_build_object('maps', src -> 'maps', 'video', src -> 'video'));
  end loop;
  -- the last post of one day and the first of the next must also be 150 minutes apart
  for dw in 0..6 loop
    nx := (dw + 1) % 7;
    if last_m[dw + 1] is not null and first_m[nx + 1] is not null
       and first_m[nx + 1] + 1440 - last_m[dw + 1] < gap then
      problems := problems || format('the last time on day %s is less than %s minutes before the first time of the next day', dw, gap);
    end if;
  end loop;
end;
$function$;

-- With no video times, a video asks for a time and gets a readable refusal instead of a 400-day search.
create or replace function public.video_next_slot(p_tz text default 'America/Los_Angeles')
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if not exists (select 1 from public.bsky_schedule_slot where kind = 'video') then
    raise exception 'No video posting times are set in the Bluesky schedule (Tab 12), so a video cannot be scheduled.' using errcode = 'P0001';
  end if;
  return public.bsky_next_slot('video');
end;
$function$;

-- Claim Check takes the next free time of either kind; a kind with no times simply never wins.
create or replace function public.bsky_next_slot_any(p_after timestamp with time zone default null)
 returns table(kind text, slot timestamp with time zone)
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare m timestamptz; v timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('public.bsky_schedule'));
  if exists (select 1 from public.bsky_schedule_slot s where s.kind = 'maps') then
    m := public.bsky_next_slot('maps', p_after);
  end if;
  if exists (select 1 from public.bsky_schedule_slot s where s.kind = 'video') then
    v := public.bsky_next_slot('video', p_after);
  end if;
  if m is null and v is null then
    raise exception 'No Bluesky posting times are set (Tab 12).' using errcode = 'P0001';
  end if;
  if v is null or (m is not null and m <= v) then kind := 'maps'; slot := m; else kind := 'video'; slot := v; end if;
  return next;
end;
$function$;

-- ===================================================== PART B ======================================================
-- The decision of 2026-12-11. Run as the migration role (no browser session): it does what hs_bsky_schedule_save does
-- (expand, write, move the future MAPS posts, log it) with the changer named in the log.
do $data$
declare
  x record;
  old_slots jsonb := public.bsky_schedule_slots_json();
  moves jsonb;
  want jsonb := jsonb_build_object(
    'weekday', jsonb_build_object('maps', jsonb_build_array('08:30', '13:30', '18:00', '21:00'), 'video', '[]'::jsonb),
    'weekend', jsonb_build_object('maps', jsonb_build_array('10:00', '14:30', '17:30', '20:30'), 'video', '[]'::jsonb));
begin
  select * into x from public.bsky_schedule_expand(want);
  if array_length(x.problems, 1) > 0 then
    raise exception 'schedule not saved: %', array_to_string(x.problems, '; ');
  end if;
  perform public.bsky_schedule_write(x.slots);
  moves := public.bsky_reslot_future();
  update public.bsky_schedule_config set updated_at = now(), updated_by = 'claude-session (founder request 2026-12-11)' where id;
  insert into public.bsky_schedule_change_log (changed_by, old_slots, new_slots, rescheduled, moves)
    values ('claude-session (founder request 2026-12-11)', old_slots, public.bsky_schedule_slots_json(), true, moves);
  raise notice 'bsky schedule saved; % post(s) moved', jsonb_array_length(moves);
end
$data$;
