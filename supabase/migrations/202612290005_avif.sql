-- Retain old WebPs at their existing paths. Only the exact published object
-- is public and protected from cleanup, including in mixed-format galleries.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);

alter table public.entry_images add column if not exists format text not null
  default 'webp' check (format in ('webp','avif'));

alter policy drawings_read on storage.objects using (
  bucket_id = 'drawn-today' and exists (
    select from public.entry_images i where i.id::text || '.' || i.format = storage.objects.name
  )
);
alter policy drawings_cleanup on storage.objects using (
  bucket_id = 'drawn-today' and (select drawn.is_owner()) and not exists (
    select from public.entry_images i where i.id::text || '.' || i.format = storage.objects.name
  )
);

create or replace function public.journal_snapshot() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'today', drawn.today(),
    'signedIn', drawn.is_owner(),
    'assignments', coalesce((select jsonb_object_agg(day,subject)
      from public.prompts where day <= drawn.today()), '{}'),
    'catalog', coalesce((select jsonb_agg(jsonb_build_object(
      'id',id, 'name',name, 'active',active) order by display_order) from public.tools), '[]'),
    'entries', coalesce((select jsonb_object_agg(e.day, jsonb_build_object(
      'date',e.day, 'prompt',p.subject, 'revision',e.revision,
      'tools',coalesce(links.names,'[]'), 'toolIds',coalesce(links.ids,'[]'),
      'images',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'format',i.format) order by i.position)
                from public.entry_images i where i.day = e.day)
    )) from public.entries e join public.prompts p using (day)
    cross join lateral (
      select jsonb_agg(t.name order by et.position) as names, jsonb_agg(t.id order by et.position) as ids
      from public.entry_tools et join public.tools t on t.id = et.tool_id where et.day = e.day
    ) links where e.day <= drawn.today()), '{}')
  );
$$;

-- All entry and catalog writes share the same lock. A stale edit cannot
-- replace the subject, create tools, reactivate a tool or change the gallery.
create or replace function drawn.save_entry(payload jsonb, expected uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d date := (payload->>'date')::date;
  previous uuid;
  next_revision uuid := (payload->>'revision')::uuid;
  item jsonb;
  tool uuid;
  pos integer := 0;
begin
  if not drawn.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(20261229);
  select revision into previous from public.entries where day = d;
  if previous is distinct from expected then return false; end if;
  if d > drawn.today() or next_revision is not distinct from previous
    or jsonb_typeof(payload->'images') is distinct from 'array'
    or jsonb_array_length(payload->'images') = 0
    or jsonb_typeof(payload->'tools') is distinct from 'array'
    or jsonb_typeof(payload->'prompt') is distinct from 'string'
    or (payload->>'prompt') !~ '[^[:space:]]'
  then raise exception 'Invalid entry'; end if;

  insert into public.prompts (day,subject) values (d,btrim(payload->>'prompt'))
    on conflict (day) do update set subject = excluded.subject;
  insert into public.entries (day,revision) values (d,next_revision)
    on conflict (day) do update set revision = excluded.revision;

  delete from public.entry_tools where day = d;
  for item in select value from jsonb_array_elements(payload->'tools') loop
    if jsonb_typeof(item->'id') = 'string' then
      tool := (item->>'id')::uuid;
      if item->'restore' = 'true'::jsonb then
        update public.tools set active = true where id = tool;
      end if;
    elsif jsonb_typeof(item->'name') = 'string' and (item->>'name') ~ '[^[:space:]]' then
      insert into public.tools (name,display_order)
        select btrim(item->>'name'), coalesce(max(display_order),-1) + 1 from public.tools
        on conflict (lower(name)) do update set active = true
        returning id into tool;
    else raise exception 'Invalid tool'; end if;
    insert into public.entry_tools values (d,tool,pos);
    pos := pos + 1;
  end loop;

  delete from public.entry_images where day = d;
  insert into public.entry_images (day,id,name,position,format)
    select d, (image->>'id')::uuid, image->>'name', n - 1, coalesce(image->>'format','webp')
    from jsonb_array_elements(payload->'images') with ordinality as photos(image,n);
  if exists (
    select from public.entry_images i where i.day = d and not exists (
      select from storage.objects o where o.bucket_id = 'drawn-today' and o.name = i.id::text || '.' || i.format
    )
  ) then raise exception 'Missing image'; end if;
  return true;
end $$;

notify pgrst, 'reload schema';
commit;
