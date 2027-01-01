// Supabase Edge Function. Cron sends a one-time ticket, never a service key.
// The database returns the eligible names. Request bodies cannot select paths.
export async function cleanup(request, url, key, send = fetch) {
  const ticket = request.headers.get("x-cleanup-ticket");
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  if (request.method !== "POST" || !uuid.test(ticket))
    return new Response(null, { status: 401 });
  const headers = {
    apikey: key,
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  const claim = await send(url + "/rest/v1/rpc/claim_expired_uploads", {
    method: "POST",
    headers,
    body: JSON.stringify({ ticket }),
  });
  if (!claim.ok) return new Response(null, { status: 502 });
  const paths = await claim.json();
  if (!paths) return new Response(null, { status: 403 });
  if (
    !Array.isArray(paths) ||
    !paths.every((p) => p.startsWith("staging/") && uuid.test(p.slice(8)))
  )
    return new Response(null, { status: 500 });
  for (let i = 0; i < paths.length; i += 100) {
    const result = await send(url + "/storage/v1/object/drawn-today", {
      method: "DELETE",
      headers,
      body: JSON.stringify({ prefixes: paths.slice(i, i + 100) }),
    });
    if (!result.ok) return new Response(null, { status: 502 });
    await result.body?.cancel();
  }
  return Response.json({ requested: paths.length });
}

if (typeof Deno !== "undefined") {
  Deno.serve((request) =>
    cleanup(
      request,
      Deno.env.get("SUPABASE_URL"),
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    ),
  );
}
