-- Apply once after 003. Keep the cutover atomic, including grants and RPCs.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);

do $migration$
begin
  -- On reapplication leave all published and scheduled dates untouched.
  if to_regclass('public.daily_prompts') is null and to_regclass('public.entry_tools') is not null then
    return;
  end if;
  lock table public.prompts, public.daily_prompts, public.entries, public.entry_images
    in access exclusive mode;

  drop function drawn.assign_days();
  alter table public.prompts rename to prompt_pool;
  create table public.prompts (
    day date primary key,
    subject text not null check (length(btrim(subject)) between 1 and 500)
  );

  -- Assignments count as used even where the owner supplied a different subject.
  insert into public.prompts
  select a.day, coalesce(e.prompt, a.subject)
  from public.daily_prompts a left join public.entries e using (day);

  -- Use a temporary copy so even a rolled-back rehearsal leaves the legacy
  -- prompt identity sequence untouched.
  create temp table schedule_candidates on commit drop as
    select id, subject from public.prompt_pool;
  insert into schedule_candidates (id,subject)
    select (select max(id) from schedule_candidates) + n, idea
    from (values (1,'Draw a pause'),(2,'Draw a texture'),
                 (3,'Draw a connection'),(4,'Draw a turning point')) ideas(n,idea);

  if exists (select from schedule_candidates group by lower(btrim(subject)) having count(*) > 1)
    then raise exception 'Duplicate scheduled prompt'; end if;

  with gaps as (
    select d, row_number() over (order by d) as n
    from (select date '2026-12-28' + i as d
      from generate_series(0, date '2027-12-31' - date '2026-12-28') i) dates
    where not exists (select from public.prompts where day = d)
  ), unused as (
    select p.subject, row_number() over (order by p.id) as n
    from schedule_candidates p
    where not exists (select from public.daily_prompts a where a.prompt_id = p.id)
  )
  insert into public.prompts
  select d, subject from gaps join unused using (n)
  on conflict (day) do nothing;

  create table public.tools (
    id uuid primary key default gen_random_uuid(),
    name text not null check (name = btrim(name) and length(name) between 1 and 80),
    display_order integer not null check (display_order >= 0),
    active boolean not null default true,
    unique (display_order) deferrable initially deferred
  );
  create unique index tools_name_key on public.tools (lower(name));
  create table public.entry_tools (
    day date references public.entries on delete cascade,
    tool_id uuid references public.tools,
    position integer not null check (position >= 0),
    primary key (day, tool_id),
    unique (day, position)
  );
  create index entry_tools_tool_id_idx on public.entry_tools (tool_id);

  insert into public.tools (name, display_order) values
    ('Graphite Pencil',0), ('Watercolor',1), ('Pen & Ink',2),
    ('Colored Pencils',3), ('Digital',4);

  -- Keep the first spelling and the original selection order. A duplicate within
  -- a single entry fails the primary key check instead of silently losing a link.
  with first_use as (
    select distinct on (lower(btrim(t.name))) btrim(t.name) as name, e.day, t.pos
    from public.entries e, unnest(e.tools) with ordinality t(name,pos)
    where not exists (select from public.tools c where lower(c.name) = lower(btrim(t.name)))
    order by lower(btrim(t.name)), e.day, t.pos
  )
  insert into public.tools (name, display_order)
  select name, 4 + row_number() over (order by day, pos) from first_use;

  insert into public.entry_tools
  select e.day, c.id, t.pos - 1
  from public.entries e cross join lateral unnest(e.tools) with ordinality t(name,pos)
  join public.tools c on lower(c.name) = lower(btrim(t.name));

  if (select count(*) from public.prompts where day between '2026-12-28' and '2027-12-31') <> 369
      or exists (select from public.entries e left join public.prompts p using(day)
          where p.subject is distinct from e.prompt or cardinality(e.tools) <>
            (select count(*) from public.entry_tools et where et.day = e.day))
    then raise exception 'Incomplete journal migration'; end if;

  alter table public.entries drop constraint entries_day_fkey,
    add foreign key (day) references public.prompts(day),
    drop column prompt, drop column tools;
  drop table public.daily_prompts, public.prompt_pool;

  alter table public.prompts enable row level security;
  alter table public.tools enable row level security;
  alter table public.entry_tools enable row level security;
  revoke all on public.prompts, public.tools, public.entry_tools from public, anon, authenticated;
  grant select on public.prompts, public.tools, public.entry_tools to anon, authenticated;
  create policy read_prompts on public.prompts for select to anon, authenticated
    using (day <= (select drawn.today()));
  create policy read_tools on public.tools for select to anon, authenticated using (true);
  create policy read_entry_tools on public.entry_tools for select to anon, authenticated
    using (day <= (select drawn.today()));
  alter policy read_entries on public.entries using (day <= (select drawn.today()));
  alter policy read_images on public.entry_images using (day <= (select drawn.today()));
end $migration$;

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
      'images',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name) order by i.position)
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
  insert into public.entry_images (day,id,name,position)
    select d, (image->>'id')::uuid, image->>'name', n - 1
    from jsonb_array_elements(payload->'images') with ordinality as photos(image,n);
  if exists (
    select from public.entry_images i where i.day = d and not exists (
      select from storage.objects o where o.bucket_id = 'drawn-today' and o.name = i.id::text || '.webp'
    )
  ) then raise exception 'Missing image'; end if;
  return true;
end $$;

create or replace function drawn.manage_tool(tool uuid, operation text, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pos integer;
  adjacent integer;
begin
  if not drawn.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(20261229);
  select display_order into strict pos from public.tools where id = tool;
  if operation = 'rename' and new_name ~ '[^[:space:]]' then
    update public.tools set name = btrim(new_name) where id = tool;
  elsif operation in ('retire','restore') then
    update public.tools set active = (operation = 'restore') where id = tool;
  elsif operation in ('up','down') then
    adjacent := pos + case when operation = 'up' then -1 else 1 end;
    if exists (select from public.tools where display_order = adjacent) then
      update public.tools set display_order = case when id = tool then adjacent else pos end
        where display_order in (pos, adjacent);
    end if;
  else raise exception 'Invalid tool operation'; end if;
end $$;

create or replace function public.manage_tool(tool uuid, operation text, new_name text default null) returns void
language sql security invoker set search_path = '' as $$
  select drawn.manage_tool(tool, operation, new_name);
$$;
revoke execute on function drawn.manage_tool(uuid,text,text), public.manage_tool(uuid,text,text)
  from public, anon, authenticated;
grant execute on function drawn.manage_tool(uuid,text,text), public.manage_tool(uuid,text,text)
  to authenticated;
notify pgrst, 'reload schema';
commit;
