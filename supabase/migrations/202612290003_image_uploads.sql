-- Storage limits are inclusive. Preserve any stricter project configuration.
update storage.buckets
set file_size_limit = least(file_size_limit, 32 * 1024 * 1024 - 1),
    allowed_mime_types = array(
      select mime from unnest(array[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/tiff'
      ]) as mime
      where allowed_mime_types is null or 'image/*' = any(allowed_mime_types)
        or mime = any(allowed_mime_types)
    )
where id = 'drawn-today';
