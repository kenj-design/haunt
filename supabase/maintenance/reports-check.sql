-- Read-only. Reports nobody has dealt with yet, oldest first. The app stores
-- expect an answer within a day, so look here daily while testers use the app.
--
-- To act on one, run whichever of these fits, with the id from the list:
--   take a place down   update public.haunts set retired = true where id = '<haunt_id>';
--   remove the person   delete from auth.users where id = '<subject_id>';   -- PERMANENT
--   mark it done        update public.reports set handled_at = now() where id = '<id>';
-- The place stays off the reporter's own map until its report is deleted.
select
  r.created_at,
  r.reason,
  r.details,
  r.seen,
  about.handle as about,
  who.handle   as reported_by,
  (select count(*) from public.reports other where other.subject_id = r.subject_id) as reports_about_them,
  r.id, r.haunt_id, r.subject_id
from public.reports r
join public.profiles about on about.id = r.subject_id
left join public.profiles who on who.id = r.reporter_id
where r.handled_at is null
order by r.created_at;
