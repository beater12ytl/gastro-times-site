-- One transaction per review or restaurant submission. No public object URL
-- is created, even temporarily. Keep the existing RPC for Android 1.4.
begin;
set local lock_timeout = '4s';

create table gt_private.venue_photos (
  id uuid primary key default gen_random_uuid(),
  venue text not null references gt_private.guide_venues(venue),
  account text not null references gt_private.profiles(account) on delete cascade,
  review uuid references gt_private.reviews(id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  created timestamptz not null default now(),
  published timestamptz,
  contact text,
  jpeg bytea not null check(octet_length(jpeg) between 128 and 196608),
  digest bytea not null,
  check ((review is null and contact is not null) or
         (review is not null and published is not null and contact is null))
);
alter table gt_private.venue_photos enable row level security;
revoke all on gt_private.venue_photos from public, anon, authenticated, service_role;
create index gt_photos_album on gt_private.venue_photos(venue,published desc,position,id) where published is not null;
create index gt_photos_pending on gt_private.venue_photos(created,position,id) where published is null;
create index gt_photos_author on gt_private.venue_photos(account,created);
create unique index gt_photos_review on gt_private.venue_photos(review,digest) where review is not null;
create unique index gt_photos_submission on gt_private.venue_photos(venue,account,digest) where review is null;

-- Only canvas-encoded, bounded JPEGs. Reject EXIF/IPTC, comments, unknown
-- header segments, unbounded dimensions and bytes appended after EOI.
create function gt_private.photo_jpeg(b bytea) returns boolean language plpgsql
immutable strict set search_path = '' as $$
declare
  i int:=2; n int:=octet_length(b); marker int; size int; w int; h int;
begin
  if n not between 128 and 196608 or substring(b from 1 for 2)<>decode('ffd8','hex')
     or substring(b from n-1)<>decode('ffd9','hex') then return false; end if;
  for j in 1..48 loop
    if i+4>=n or get_byte(b,i)<>255 then return false; end if;
    marker:=get_byte(b,i+1);
    size:=get_byte(b,i+2)*256+get_byte(b,i+3);
    if size<2 or i+size+2>=n then return false; end if;
    if marker in (192,194) then
      if size<8 or w is not null then return false; end if;
      h:=get_byte(b,i+5)*256+get_byte(b,i+6);
      w:=get_byte(b,i+7)*256+get_byte(b,i+8);
      if least(w,h)<32 or greatest(w,h)>1600 then return false; end if;
    elsif marker=218 then
      return w is not null and size>=6 and position(decode('ffd9','hex') in substring(b from i+size+3))=n-i-size-3;
    elsif marker=224 then
      if substring(b from i+5 for 5)<>decode('4a46494600','hex') then return false; end if;
    elsif marker=226 then
      if substring(b from i+5 for 11)<>convert_to('ICC_PROFILE','UTF8') then return false; end if;
    elsif marker not in (196,219,221,238) then return false;
    end if;
    i:=i+size+2;
  end loop;
  return false;
end $$;
revoke all on function gt_private.photo_jpeg(bytea) from public,anon,authenticated,service_role;

create function gt_private.photo_api(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  op text:=p->>'op'; v text:=p->>'venue'; actor text; is_owner boolean:=false;
  invalid constant jsonb:='{"error":"photoInvalid"}';
  gone constant jsonb:='{"error":"photoGone"}';
  denied constant jsonb:='{"error":"forbidden"}';
  limited constant jsonb:='{"error":"photoLimit"}';
  id_pattern constant text:='^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
  result jsonb; entries jsonb; attached jsonb; photo_id uuid; review_id uuid;
  file_data bytea; n int:=0; quota int; pos int:=0; kept uuid[]:='{}';
  files bytea[]:='{}'; item text; contact_email text; skip_n int:=0;
begin
  if op is null or jsonb_typeof(p)<>'object' or pg_column_size(p)>810000 then return invalid; end if;
  -- Old clients can edit review text without inadvertently clearing photos.
  if op in ('delete','report') or (op='save' and not (p ? 'photos')) then
    return gt_private.review_api(p);
  end if;
  if op not in ('save','list','mine','photoSubmit','photoQueue','photoStatus',
                'photoApprove','photoRemove','photoRead','photoAlbum') then return invalid; end if;
  if op not in ('save','photoSubmit') and octet_length(p::text)>9000 then return invalid; end if;
  if p->>'token' ~ '^[0-9a-f]{64}$' then
    select s.account into actor from gt_private.sessions s where
      s.fingerprint=extensions.digest(p->>'token','sha256') and s.expires_at>now() for share;
  end if;
  if actor is null and op not in ('list','photoAlbum','photoRead') then return '{"error":"expired"}'; end if;
  if actor is not null and op in ('photoStatus','photoQueue','photoApprove','photoRemove','photoRead') then
    is_owner:=coalesce((gt_private.paper_api(jsonb_build_object('op','status','token',p->>'token'))->>'owner')::boolean,false);
  end if;
  if op in ('photoApprove','photoRemove','photoRead') then
    if coalesce(p->>'id','') !~ id_pattern then return invalid; end if;
    photo_id:=(p->>'id')::uuid;
    if op='photoRead' then
      select f.jpeg into file_data from gt_private.venue_photos f
        left join gt_private.reviews r on r.id=f.review
        where f.id=photo_id and (f.review is null or not r.hidden)
          and (f.published is not null or is_owner);
      if not found then return gone; end if;
      return jsonb_build_object('jpeg',replace(encode(file_data,'base64'),E'\n',''));
    end if;
    if not is_owner then return denied; end if;
    if op='photoApprove' then
      update gt_private.venue_photos set published=clock_timestamp()
        where id=photo_id and review is null and published is null;
    else
      -- A stale rejection must never accidentally remove an approved submission.
      delete from gt_private.venue_photos where id=photo_id and
        ((published is null and p->>'state'='pending') or (published is not null and p->>'state'='live'));
    end if;
    if not found then return gone; end if;
    return '{"ok":true}';
  end if;
  if op in ('photoStatus','photoQueue') then
    if not is_owner then
      if op='photoStatus' then return '{"owner":false}'; end if;
      return denied;
    end if;
    select count(*) into n from gt_private.venue_photos where published is null;
    if op='photoStatus' then return jsonb_build_object('owner',true,'pending',n); end if;
    select coalesce(jsonb_agg(q),'[]') into entries from (
      select id,venue,contact,created from gt_private.venue_photos where published is null
      order by created,position,id limit 9
    ) q;
    return jsonb_build_object('items',entries,'pending',n);
  end if;
  if op<>'mine' and not exists(select from gt_private.guide_venues where venue=v) then return invalid; end if;
  if op in ('list','mine','photoAlbum') then
    result:='{}';
    if op<>'photoAlbum' then
      result:=gt_private.review_api(p);
      if result ? 'error' then return result; end if;
      -- Only the public IDs belonging to the current review page.
      select coalesce(jsonb_object_agg(a.review,a.ids),'{}') into attached from (
        select f.review,jsonb_agg(f.id order by f.position) ids
        from gt_private.venue_photos f join gt_private.reviews r on r.id=f.review
        where not r.hidden and f.review in (
          select (e->>'id')::uuid from jsonb_array_elements(result->'items') e
          union all select (result->'own'->>'id')::uuid
        ) group by f.review
      ) a;
      result:=result||jsonb_build_object('attachments',attached);
    end if;
    if op='mine' then return result; end if;
    if op='photoAlbum' and p->>'offset' ~ '^[0-9]{1,6}$' then skip_n:=(p->>'offset')::int; end if;
    select coalesce(jsonb_agg(q),'[]') into entries from (
      select f.id, r.signature as author from gt_private.venue_photos f
        left join gt_private.reviews r on r.id=f.review
        where f.venue=v and f.published is not null and (f.review is null or not r.hidden)
        order by f.published desc,f.position,f.id limit 13 offset skip_n
    ) q;
    return result||jsonb_build_object('gallery',entries-12,'morePhotos',jsonb_array_length(entries)>12);
  end if;

  if jsonb_typeof(p->'photos') is distinct from 'array' then return invalid; end if;
  n:=jsonb_array_length(p->'photos');
  if n>3 then return invalid; end if;
  if op='photoSubmit' then
    contact_email:=btrim(p->>'contact');
    if n=0 or length(contact_email)>200 or coalesce(contact_email,'') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
       or p->'rights' is distinct from 'true'::jsonb then return invalid; end if;
  end if;
  -- Serialize writes per account. All photos, the review and the visit receipt
  -- are validated in the same transaction. Invalid attachments roll it back.
  perform 1 from gt_private.profiles a where a.account=actor for update;
  if op='save' then
    result:=gt_private.review_api(p-'photos'-'rights');
    if result ? 'error' then return result; end if;
    select id into strict review_id from gt_private.reviews where venue=v and account=actor and not hidden for update;
  else
    if (select count(*) from gt_private.venue_photos f where f.account=actor and f.published is null)+n>12 then return limited; end if;
  end if;
  for item in select jsonb_array_elements_text(p->'photos') loop
    pos:=pos+1;
    if item ~ id_pattern then
      photo_id:=item::uuid;
      if photo_id=any(kept) then raise exception using errcode='GT001'; end if;
      update gt_private.venue_photos f set position=pos where f.id=photo_id and f.review=review_id
        and f.venue=v and f.account=actor;
      if not found then raise exception using errcode='GT002'; end if;
      kept:=array_append(kept,photo_id);
    else
      if item is null or length(item)>262144 or left(item,4)<>'/9j/' or p->'rights' is distinct from 'true'::jsonb then
        raise exception using errcode='GT001';
      end if;
      file_data:=decode(item,'base64');
      if not gt_private.photo_jpeg(file_data) then raise exception using errcode='GT001'; end if;
      files[pos]:=file_data;
    end if;
  end loop;
  if cardinality(kept)<n then
    insert into gt_private.attempts as a(fingerprint,until_time,n)
      values(extensions.digest('photos:'||actor,'sha256'),now()+interval '1 hour',n-cardinality(kept))
      on conflict (fingerprint) do update set n=case when a.until_time<=now() then excluded.n else a.n+excluded.n end,
      until_time=case when a.until_time<=now() then excluded.until_time else a.until_time end returning a.n into quota;
    if quota>18 or pg_total_relation_size('gt_private.venue_photos')>314572800 then
      raise exception using errcode='GT003';
    end if;
  end if;
  delete from gt_private.venue_photos f where f.review=review_id and not(f.id=any(kept));
  for i in 1..n loop
    if files[i] is not null then
      insert into gt_private.venue_photos(venue,account,review,position,published,contact,jpeg,digest)
      values(v,actor,review_id,i,case when review_id is not null then now() end,contact_email,files[i],extensions.digest(files[i],'sha256'));
    end if;
  end loop;
  return '{"ok":true}';
exception
  when sqlstate 'GT001' or invalid_parameter_value or invalid_text_representation then return invalid;
  when sqlstate 'GT002' then return gone;
  when sqlstate 'GT003' then return limited;
  when unique_violation then return '{"error":"photoDuplicate"}';
end $$;

create or replace function public.gt_reviews(p jsonb) returns jsonb
language sql volatile security invoker set search_path = '' as $$ select gt_private.photo_api(p); $$;
revoke all on function gt_private.photo_api(jsonb),public.gt_reviews(jsonb) from public,anon,authenticated,service_role;
grant execute on function gt_private.photo_api(jsonb),public.gt_reviews(jsonb) to anon;
notify pgrst,'reload schema';
commit;
