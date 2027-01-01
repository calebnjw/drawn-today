-- Hosted Supabase only. Replace PROJECT_REF with this project's reference.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table drawn.cleanup_ticket (
  singleton boolean primary key default true check (singleton),
  token uuid not null,
  expires_at timestamptz not null
);
alter table drawn.cleanup_ticket enable row level security;
revoke all on drawn.cleanup_ticket from public, anon, authenticated;

create function public.claim_expired_uploads(ticket uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from drawn.cleanup_ticket where token = ticket and expires_at > now();
  if not found then return null; end if;
  return coalesce((
    select jsonb_agg(name) from storage.objects
    where bucket_id = 'drawn-today'
      and name ~ '^staging/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      and created_at < now() - interval '24 hours'
      and coalesce(updated_at, created_at) < now() - interval '24 hours'
  ), '[]'::jsonb);
end $$;
revoke all on function public.claim_expired_uploads(uuid) from public, anon, authenticated;
grant execute on function public.claim_expired_uploads(uuid) to service_role;

create function drawn.request_cleanup() returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  ticket uuid := gen_random_uuid();
begin
  insert into drawn.cleanup_ticket (token, expires_at) values (ticket, now() + interval '5 minutes')
    on conflict (singleton) do update set token = excluded.token, expires_at = excluded.expires_at;
  return net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/clean-staging',
    headers := jsonb_build_object('x-cleanup-ticket', ticket),
    body := '{}'::jsonb, timeout_milliseconds := 30000
  );
end $$;
revoke all on function drawn.request_cleanup() from public, anon, authenticated;
select cron.schedule('drawn-today-cleanup', '17 18 * * *', 'select drawn.request_cleanup()');
notify pgrst, 'reload schema';
commit;
