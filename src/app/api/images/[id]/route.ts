import { photoResponse } from "@/server/journal";

export async function GET(
  _req: Request,
  { params }: RouteContext<"/api/images/[id]">,
) {
  const { id } = await params;
  return photoResponse(id);
}
