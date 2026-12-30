-- A move is an explicit edit of an existing revision. Ordinary edits retain
-- the original prompt link, even if a prompt has since been added.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);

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
