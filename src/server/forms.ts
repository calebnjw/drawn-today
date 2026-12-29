import { NextRequest, NextResponse } from "next/server";

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const error = (message: string, status = 400) =>
  json({ error: message }, status);

export function validOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  return (
    origin &&
    URL.canParse(origin) &&
    new URL(origin).host === req.headers.get("host") &&
    req.headers.get("x-journal") === "1"
  );
}

// Also bound streamed requests where Content-Length is absent.
export async function readForm(
  req: NextRequest,
  limit: number,
  tooLarge: () => Response,
) {
  if (!req.body) return error("Missing form data.");
  if (Number(req.headers.get("content-length")) > limit) return tooLarge();
  let received = 0;
  const bounded = req.body.pipeThrough(
    new TransformStream({
      transform(chunk: Uint8Array, controller) {
        received += chunk.byteLength;
        if (received > limit) controller.error(new Error("Request too large"));
        else controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(bounded, { headers: req.headers }).formData();
  } catch {
    return received > limit ? tooLarge() : error("Invalid form data.");
  }
}
