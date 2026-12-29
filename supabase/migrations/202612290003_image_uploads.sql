-- Storage's file size limit is inclusive. Keep uploads strictly below 32 MiB.
update storage.buckets
set file_size_limit = 32 * 1024 * 1024 - 1,
    allowed_mime_types = array['image/*']
where id = 'drawn-today';
