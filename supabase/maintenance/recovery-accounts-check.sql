-- Read-only. Every account still on a retired recovery code, and what deleting
-- it would take along. `others_affected` counts other people with a visit,
-- pass or keepsake on that account's places; those rows go too.
select
  p.handle,
  u.created_at::date  as created,
  u.last_sign_in_at::date as last_sign_in,
  (select count(*) from public.haunts h where h.finder_id = u.id) as places,
  (select count(*) from public.friendships f
    where u.id in (f.requester_id, f.addressee_id)) as friendships,
  (select count(distinct x.who) from public.haunts h
     cross join lateral (
       select v.visitor_id as who from public.visits v where v.haunt_id = h.id
       union select k.owner_id from public.keepsakes k where k.haunt_id = h.id
       union select s.from_id from public.passes s where s.haunt_id = h.id
       union select s.to_id from public.passes s where s.haunt_id = h.id
     ) x
    where h.finder_id = u.id and x.who <> u.id) as others_affected,
  u.id
from auth.users u
left join public.profiles p on p.id = u.id
where u.email like '%@haunt.invalid'
order by u.last_sign_in_at desc nulls last;
