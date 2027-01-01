-- Replace both read paths and the shared writer before dropping legacy filenames.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);

create or replace function public.journal_snapshot() returns jsonb
language sql stable security invoker set search_path = '' set timezone = 'UTC' as $$
  select jsonb_build_object(
    'today', drawn.today(),
    'signedIn', drawn.is_owner(),
    'assignments', coalesce((select jsonb_object_agg(day,subject)
      from public.prompts where day <= drawn.today()), '{}'),
    'catalog', coalesce((select jsonb_agg(jsonb_build_object(
      'id',id, 'name',name, 'active',active) order by display_order) from public.tools), '[]'),
    'entries', coalesce((select jsonb_object_agg(e.day, jsonb_build_object(
      'date',e.day, 'prompt',coalesce(e.custom_subject,p.subject),
      'assignedPrompt',p.subject, 'customSubject',e.custom_subject,
      'promptUsage',e.prompt_usage, 'followedPrompt', e.followed_prompt,
      'createdAt',e.created_at, 'updatedAt',e.updated_at, 'revision',e.revision,
      'tools',coalesce(links.names,'[]'), 'toolIds',coalesce(links.ids,'[]'),
      'images',(select jsonb_agg(jsonb_build_object('id',i.id,'format',i.format) order by i.position)
                from public.entry_images i where i.day = e.day)
    )) from public.entries e
    left join public.prompts p on p.day = e.prompt_day
    cross join lateral (
      select jsonb_agg(t.name order by et.position) as names, jsonb_agg(t.id order by et.position) as ids
      from public.entry_tools et join public.tools t on t.id = et.tool_id where et.day = e.day
    ) links where e.day <= drawn.today()), '{}')
  );
$$;

create or replace function public.journal_view(
  view_name text, requested_page integer, selected_day date, source_day date
) returns jsonb
language plpgsql stable security invoker set search_path = '' set timezone = 'UTC' as $$
declare
  today date := drawn.today();
  owner boolean := drawn.is_owner();
  focus_day date := coalesce(selected_day, today);
  page_size constant integer := 20;
  page_number integer := 1;
  page_count integer := 1;
  summary jsonb;
  occupied jsonb := '[]';
  calendar jsonb := '{}';
  assignments jsonb := '{}';
begin
  if view_name = 'profile' and owner then
    -- Only the dates are needed to disable occupied days in the editor.
    select jsonb_build_object('total',count(*), 'eligible',count(followed_prompt),
             'followed',count(*) filter (where followed_prompt)),
           greatest(1, (count(*) + page_size - 1) / page_size),
           coalesce(jsonb_agg(day order by day desc),'[]')
      into summary, page_count, occupied
      from public.entries where day <= today;
    page_number := least(page_count, greatest(1, requested_page));
    select coalesce(jsonb_object_agg(p.day,p.subject),'{}') into assignments
      from public.prompts p where p.day <= today
        and not exists (select from public.entries e where e.day = p.day);
  elsif view_name = 'day' then
    -- Cover the desktop week and the adjacent mobile dates.
    select coalesce(jsonb_object_agg(day,subject),'{}') into assignments
      from public.prompts where day between focus_day - 6 and least(today,focus_day + 6);
    select coalesce(jsonb_object_agg(e.day,coalesce(e.custom_subject,p.subject)),'{}')
      into calendar from public.entries e left join public.prompts p on p.day=e.prompt_day
      where e.day between focus_day - 6 and least(today,focus_day + 6);
  elsif view_name = 'edit' and owner then
    select coalesce(jsonb_object_agg(day,subject),'{}') into assignments
      from public.prompts where day = focus_day and day <= today;
  end if;

  return (
    with selected as materialized (
      select * from public.entries where day <= today and (
        (view_name = 'profile' and owner) or
        (view_name = 'day' and day = focus_day) or
        (view_name = 'edit' and owner and day in (focus_day,source_day))
      )
      order by day desc limit page_size offset (page_number - 1) * page_size
    )
    select jsonb_build_object(
      'today',today, 'signedIn',owner, 'assignments',assignments,
      'calendar',calendar, 'occupied',occupied,
      'profile',summary || jsonb_build_object('page',page_number,'pages',page_count),
      'catalog',coalesce((select jsonb_agg(jsonb_build_object(
        'id',id, 'name',name, 'active',active) order by display_order)
        from public.tools where owner or (view_name='day' and focus_day=today)), '[]'),
      'entries', coalesce((select jsonb_object_agg(e.day, jsonb_build_object(
        'date',e.day, 'prompt',coalesce(e.custom_subject,p.subject),
        'assignedPrompt',p.subject, 'customSubject',e.custom_subject,
        'promptUsage',e.prompt_usage, 'followedPrompt', e.followed_prompt,
        'createdAt',e.created_at, 'updatedAt',e.updated_at, 'revision',e.revision,
        'tools',coalesce(links.names,'[]'), 'toolIds',coalesce(links.ids,'[]'),
        'images',(select jsonb_agg(jsonb_build_object('id',i.id,'format',i.format) order by i.position)
                  from public.entry_images i where i.day = e.day)
      )) from selected e
      left join public.prompts p on p.day = e.prompt_day
      cross join lateral (
        select jsonb_agg(t.name order by et.position) as names, jsonb_agg(t.id order by et.position) as ids
        from public.entry_tools et join public.tools t on t.id = et.tool_id where et.day = e.day
      ) links), '{}')
    )
  );
end $$;

create or replace function drawn.write_entry(payload jsonb, expected uuid, legacy boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  d date := (payload->>'date')::date;
  source_day date := coalesce((payload->>'sourceDate')::date, d);
  moving boolean := source_day <> d;
  prior public.entries%rowtype;
  next_revision uuid := (payload->>'revision')::uuid;
  linked_day date;
  assignment text;
  choice text := payload->>'promptUsage';
  caption text := regexp_replace(payload->>'prompt','^[[:space:]]+|[[:space:]]+$','','g');
  item jsonb;
  tool uuid;
  pos integer := 0;
begin
  if not drawn.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(20261229);
  select * into prior from public.entries where day = source_day for update;
  if moving and (legacy or expected is null or source_day > drawn.today()
    or exists (select from public.entries where day = d))
  then return false; end if;
  if prior.revision is distinct from expected then return false; end if;
  -- Only a move or the existing recovery RPC can populate an empty past day.
  if not legacy and prior.day is null and d <> drawn.today() then return false; end if;
  if d is null or not isfinite(d) or d < date '0001-01-01'
    or d > drawn.today() or next_revision is not distinct from prior.revision
    or jsonb_typeof(payload->'images') is distinct from 'array'
    or jsonb_array_length(payload->'images') = 0
    or jsonb_typeof(payload->'tools') is distinct from 'array'
  then raise exception 'Invalid entry'; end if;

  if legacy then
    -- Old files have a caption, but cannot establish checkbox intent.
    insert into public.entries(day,revision,custom_subject,prompt_usage,created_at,updated_at)
      values(d,next_revision,caption,'unknown',(payload->>'createdAt')::timestamptz,
             (payload->>'updatedAt')::timestamptz);
  else
    if prior.day is null or moving then
      -- Cover absent rows as well as changes to existing assignments.
      lock table public.prompts in share mode;
      select day, subject into linked_day, assignment from public.prompts where day = d;
      if not (payload ? 'expectedAssignment') or
         assignment is distinct from (payload->>'expectedAssignment') then return false; end if;
    else
      linked_day := prior.prompt_day;
    end if;
    if (choice = 'unknown' and (moving or prior.prompt_usage is distinct from 'unknown'))
      or (not moving and prior.prompt_usage = 'unknown' and linked_day is null and choice <> 'unknown')
    then raise exception 'Invalid legacy choice'; end if;
    if choice = 'followed' then caption := null; end if;
    if moving then
      insert into public.entries(day,revision,prompt_day,custom_subject,prompt_usage,created_at,updated_at)
        values(d,next_revision,linked_day,caption,choice,prior.created_at,
               greatest(transaction_timestamp(), prior.updated_at + interval '1 microsecond'));
      -- Cascade only the old links. The edit below rebuilds the ordered links
      -- using the same storage IDs. Any failure rolls back the entire move.
      delete from public.entries where day = source_day;
    elsif prior.day is null then
      insert into public.entries(day,revision,prompt_day,custom_subject,prompt_usage)
        values(d,next_revision,linked_day,caption,choice);
    else
      update public.entries set revision=next_revision, custom_subject=caption,
        prompt_usage=choice, updated_at=greatest(transaction_timestamp(), prior.updated_at + interval '1 microsecond')
        where day=d;
    end if;
  end if;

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
  insert into public.entry_images (day,id,position,format)
    select d, (image->>'id')::uuid, n - 1, coalesce(image->>'format','webp')
    from jsonb_array_elements(payload->'images') with ordinality as photos(image,n);
  if exists (
    select from public.entry_images i where i.day = d and not exists (
      select from storage.objects o where o.bucket_id = 'drawn-today' and o.name = i.id::text || '.' || i.format
    )
  ) then raise exception 'Missing image'; end if;
  return true;
end $$;

alter table public.entry_images drop column name;
-- AVIF remains necessary for the server's published derivatives.
update storage.buckets set allowed_mime_types =
  array_remove(array_remove(allowed_mime_types, 'image/gif'), 'image/tiff')
where id = 'drawn-today';

notify pgrst, 'reload schema';
commit;
