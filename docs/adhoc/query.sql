select g.generation_id, g.state, g.opened_at,
 (select count(*) from geo.n5_generation_unresolved u where u.generation_id=g.generation_id and u.reason_code='RECOVERY_NOT_RETURNED') rnr,
 (select count(*) from geo.n5_generation_unresolved u where u.generation_id=g.generation_id) unresolved_all
from geo.n5_generation g order by g.opened_at desc limit 4;
