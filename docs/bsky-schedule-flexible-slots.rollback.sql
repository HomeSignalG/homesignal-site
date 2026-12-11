-- Rollback of docs/bsky-schedule-flexible-slots.sql: back to exactly 2 MAPS + 2 video times a day.
-- The bodies below are the live ones read on 2026-12-11 before the change.
-- Order: put the schedule back first (the old 2-slot constraint refuses 3 or 4 times), then the functions.

do $data$
declare
  x record;
  old_slots jsonb := public.bsky_schedule_slots_json();
  moves jsonb;
  want jsonb := jsonb_build_object(
    'weekday', jsonb_build_object('maps', jsonb_build_array('08:30', '13:30'), 'video', jsonb_build_array('18:00', '21:00')),
    'weekend', jsonb_build_object('maps', jsonb_build_array('10:00', '14:30'), 'video', jsonb_build_array('17:30', '20:30')));
begin
  select * into x from public.bsky_schedule_expand(want);
  if array_length(x.problems, 1) > 0 then raise exception 'rollback refused: %', array_to_string(x.problems, '; '); end if;
  perform public.bsky_schedule_write(x.slots);
  moves := public.bsky_reslot_future();
  update public.bsky_schedule_config set updated_at = now(), updated_by = 'claude-session (rollback of 2026-12-11)' where id;
  insert into public.bsky_schedule_change_log (changed_by, old_slots, new_slots, rescheduled, moves)
    values ('claude-session (rollback of 2026-12-11)', old_slots, public.bsky_schedule_slots_json(), true, moves);
end
$data$;

alter table public.bsky_schedule_slot drop constraint if exists bsky_schedule_slot_slot_no_check;
alter table public.bsky_schedule_slot add constraint bsky_schedule_slot_slot_no_check check (slot_no >= 1 and slot_no <= 2);

create or replace function public.bsky_schedule_expand(p_slots jsonb, out slots jsonb, out problems text[])
 returns record
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  gap int := (select min_gap_minutes from public.bsky_schedule_config where id);
  dw int;
  src jsonb;
  k text;
  t jsonb;
  mins int[];
  all_m int[];
  prev_last int;
  first_m int[] := '{}';
  last_m int[] := '{}';
  i int; j int;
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
      if t is null or jsonb_typeof(t) <> 'array' or jsonb_array_length(t) <> 2 then
        problems := problems || format('day %s: %s needs exactly 2 times', dw, k); continue;
      end if;
      mins := '{}';
      for i in 0..1 loop
        if coalesce(t ->> i, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
          problems := problems || format('day %s: %s time "%s" is not HH:MM', dw, k, coalesce(t ->> i, ''));
        else
          mins := mins || (split_part(t ->> i, ':', 1)::int * 60 + split_part(t ->> i, ':', 2)::int);
        end if;
      end loop;
      all_m := all_m || mins;
    end loop;
    if array_length(all_m, 1) = 4 then
      select array_agg(x order by x) into all_m from unnest(all_m) x;
      for i in 1..3 loop
        for j in i + 1..4 loop
          if all_m[j] - all_m[i] < gap then
            problems := problems || format('day %s: two times are only %s minutes apart (the minimum is %s)', dw, all_m[j] - all_m[i], gap);
          end if;
        end loop;
      end loop;
      first_m := first_m || all_m[1];
      last_m := last_m || all_m[4];
    end if;
    slots := slots || jsonb_build_object(dw::text, jsonb_build_object('maps', src -> 'maps', 'video', src -> 'video'));
  end loop;
  if array_length(first_m, 1) = 7 then
    for dw in 1..7 loop
      if first_m[(dw % 7) + 1] + 1440 - last_m[dw] < gap then
        problems := problems || format('the last time on day %s is less than %s minutes before the first time of the next day', dw - 1, gap);
      end if;
    end loop;
  end if;
end;
$function$;

create or replace function public.video_next_slot(p_tz text default 'America/Los_Angeles')
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  return public.bsky_next_slot('video');
end;
$function$;

create or replace function public.bsky_next_slot_any(p_after timestamp with time zone default null)
 returns table(kind text, slot timestamp with time zone)
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare m timestamptz; v timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('public.bsky_schedule'));
  m := public.bsky_next_slot('maps', p_after);
  v := public.bsky_next_slot('video', p_after);
  if m <= v then kind := 'maps'; slot := m; else kind := 'video'; slot := v; end if;
  return next;
end;
$function$;
