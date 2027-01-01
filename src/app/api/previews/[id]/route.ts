import { readFile } from "node:fs/promises";
import { drawings } from "@/server/supabase";

export async function GET(
  _req: Request,
  { params }: RouteContext<"/api/previews/[id]">,
) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$/i.test(id))
    return new Response(null, { status: 404 });

  // Always use anonymous Storage access. Older entries without a preview
  // get the static card, never a full drawing or a request-time conversion.
  const { data } = await drawings().download(id);
  return new Response(data ?? new Uint8Array(await readFile("public/share.jpg")), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-cache",
    },
  });
}
