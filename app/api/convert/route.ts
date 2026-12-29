import { convertUrl } from "@/lib/convert-url";
import { ConvertError, type ConvertErrorKind } from "@/lib/errors";

export const runtime = "nodejs";

const STATUS: Record<ConvertErrorKind, number> = {
  invalid_url: 400,
  unreachable: 502,
  extraction_failed: 422,
};

const headers = { "cache-control": "no-store" };

function failure(kind: ConvertErrorKind, status = STATUS[kind]) {
  return Response.json({ error: kind }, { status, headers });
}

export async function POST(request: Request): Promise<Response> {
  let url: unknown;
  try {
    ({ url } = await request.json());
  } catch {
    return failure("invalid_url");
  }
  if (typeof url !== "string" || !url.trim()) return failure("invalid_url");

  try {
    return Response.json(await convertUrl(url), { headers });
  } catch (error) {
    if (error instanceof ConvertError) return failure(error.kind);
    return failure("unreachable", 500);
  }
}
