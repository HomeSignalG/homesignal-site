-- Adds the skip reason 'need_more_info' ("Need more information on type of permit and/or size of project").
-- Additive: widens the allowed list only; existing rows are unchanged. Apply BEFORE the Tab 12 page ships.
alter table public.social_post_skip_reasons drop constraint if exists social_post_skip_reasons_codes;
alter table public.social_post_skip_reasons add constraint social_post_skip_reasons_codes check (
  reasons <@ array['not_neighborhood_change','too_minor','wrong_project_type','duplicate',
                   'bad_name_or_address','poor_map','already_covered','wrong_place','need_more_info','other']
);
