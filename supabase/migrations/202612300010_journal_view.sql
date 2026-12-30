-- Bounded reads for the app. Keep journal_snapshot() for imports and recovery.
begin;
create function public.journal_view(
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
        'images',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'format',i.format) order by i.position)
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

revoke all on function public.journal_view(text,integer,date,date) from public;
grant execute on function public.journal_view(text,integer,date,date) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
