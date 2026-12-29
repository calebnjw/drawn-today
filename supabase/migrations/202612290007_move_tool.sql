begin;

-- Move to the target's slot and shift the intervening tools in one transaction.
-- The catalog's unique display_order constraint is deferred until commit.
create or replace function drawn.move_tool(tool uuid, target uuid, archive boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  source_pos integer;
  target_pos integer;
begin
  if not drawn.is_owner() then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(20261229);
  select display_order into strict source_pos from public.tools where id = tool;
  if archive then
    select max(display_order) into target_pos from public.tools;
    update public.tools set active = false where id = tool;
  else
    select display_order into strict target_pos from public.tools where id = target;
  end if;
  update public.tools
    set display_order = case
      when id = tool then target_pos
      when source_pos < target_pos then display_order - 1
      else display_order + 1
    end
    where display_order between least(source_pos, target_pos) and greatest(source_pos, target_pos);
end $$;

create or replace function public.move_tool(tool uuid, target uuid, archive boolean default false) returns void
language sql security invoker set search_path = '' as $$
  select drawn.move_tool(tool, target, archive);
$$;
revoke execute on function drawn.move_tool(uuid,uuid,boolean), public.move_tool(uuid,uuid,boolean)
  from public, anon, authenticated;
grant execute on function drawn.move_tool(uuid,uuid,boolean), public.move_tool(uuid,uuid,boolean)
  to authenticated;
notify pgrst, 'reload schema';
commit;
