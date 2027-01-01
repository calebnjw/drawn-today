-- A JPEG follows the first drawing through date changes. As with originals,
-- publication and cleanup protection change in the gallery transaction.
begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261229);

alter policy drawings_read on storage.objects using (
  bucket_id = 'drawn-today' and exists (
    select from public.entry_images i
    where storage.objects.name = i.id::text || '.' || i.format
       or (i.position = 0 and storage.objects.name = i.id::text || '.jpg')
  )
);
alter policy drawings_cleanup on storage.objects using (
  bucket_id = 'drawn-today' and (select drawn.is_owner()) and not exists (
    select from public.entry_images i
    where storage.objects.name = i.id::text || '.' || i.format
       or (i.position = 0 and storage.objects.name = i.id::text || '.jpg')
  )
);
commit;
