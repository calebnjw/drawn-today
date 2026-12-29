-- Verify a backup first. An older schedule may have diverged from the
-- assignment saved at publication. Never silently relink such an entry.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);
lock table public.prompts, public.entries in access exclusive mode;

do $$
declare
  mismatch date;
begin
  select e.day into mismatch
    from public.entries e left join public.prompts p on p.day = e.day
    where e.assigned_prompt is not null and e.assigned_prompt is distinct from p.subject
    order by e.day limit 1;
  if found then
    raise exception 'Missing or changed prompt for %. Reconcile the schedule before migrating.', mismatch;
  end if;
end $$;

alter table public.entries add column prompt_day date;
update public.entries set prompt_day = day where assigned_prompt is not null;

alter table public.entries
  drop constraint valid_usage,
  drop constraint valid_assigned,
  drop column assigned_prompt,
  add constraint entries_prompt_day_fkey foreign key (prompt_day)
    references public.prompts(day) on update restrict on delete restrict,
  add constraint same_prompt_day check (prompt_day = day),
  add constraint valid_usage check (
    (prompt_usage = 'followed' and prompt_day is not null and custom_subject is null) or
    (prompt_usage = 'custom' and prompt_day is not null and custom_subject is not null) or
    (prompt_usage = 'unassigned' and prompt_day is null and custom_subject is not null) or
    (prompt_usage = 'unknown' and custom_subject is not null)
  );
create index entries_prompt_day_idx on public.entries(prompt_day) where prompt_day is not null;

-- The foreign key protects the date. Protect the wording as well, including
-- when the published caption is custom and the original is only in Profile.
create function drawn.protect_prompt_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.entries where prompt_day = old.day) then
    raise exception 'Cannot change a published prompt for %', old.day;
  end if;
  return new;
end $$;

create trigger protect_prompt_subject before update of subject on public.prompts
  for each row when (old.subject is distinct from new.subject)
  execute function drawn.protect_prompt_subject();

-- A missing assignment is historical information too.
create function drawn.protect_prompt_day() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Cannot change the original prompt link for %', old.day;
end $$;

create trigger protect_prompt_day before update of prompt_day on public.entries
  for each row when (old.prompt_day is distinct from new.prompt_day)
  execute function drawn.protect_prompt_day();

revoke all on function drawn.protect_prompt_subject(), drawn.protect_prompt_day()
  from public, anon, authenticated;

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
      'images',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'format',i.format) order by i.position)
                from public.entry_images i where i.day = e.day)
    )) from public.entries e
    left join public.prompts p on p.day = e.prompt_day
    cross join lateral (
      select jsonb_agg(t.name order by et.position) as names, jsonb_agg(t.id order by et.position) as ids
      from public.entry_tools et join public.tools t on t.id = et.tool_id where et.day = e.day
    ) links where e.day <= drawn.today()), '{}')
  );
$$;


-- Both RPCs use this private transaction. The ordinary write path cannot
-- request import semantics, forge timestamps or change the assignment.
create or replace function drawn.write_entry(payload jsonb, expected uuid, legacy boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  d date := (payload->>'date')::date;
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
  select * into prior from public.entries where day = d for update;
  if prior.revision is distinct from expected then return false; end if;
  if d > drawn.today() or next_revision is not distinct from prior.revision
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
    if prior.day is null then
      -- Cover absent rows as well as changes to existing assignments.
      lock table public.prompts in share mode;
      select day, subject into linked_day, assignment from public.prompts where day = d;
      if not (payload ? 'expectedAssignment') or
         assignment is distinct from (payload->>'expectedAssignment') then return false; end if;
    else
      linked_day := prior.prompt_day;
    end if;
    if choice = 'unknown' and prior.prompt_usage is distinct from 'unknown'
      or (prior.prompt_usage = 'unknown' and linked_day is null and choice <> 'unknown')
    then raise exception 'Invalid legacy choice'; end if;
    if choice = 'followed' then caption := null; end if;
    if prior.day is null then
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


revoke all on function drawn.write_entry(jsonb,uuid,boolean) from public,anon,authenticated;

notify pgrst, 'reload schema';
commit;
