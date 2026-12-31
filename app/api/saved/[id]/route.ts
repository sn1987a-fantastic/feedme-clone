import { createClient } from "@/lib/server";
import { UUID_PATTERN } from "@/lib/saved-articles";

export const runtime = "nodejs";

const headers = { "cache-control": "no-store" };

const failure = (error: string, status: number) =>
  Response.json({ error }, { status, headers });

/** 소유자의 저장한 글을 지운다. 남의 글이나 없는 글은 404로 같게 답한다. */
export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<Response> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return failure("unauthorized", 401);

  const { id } = await ctx.params;
  if (!UUID_PATTERN.test(id)) return failure("not_found", 404);

  const { data, error } = await supabase
    .from("saved_articles")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return failure("delete_failed", 500);
  if (!data || data.length === 0) return failure("not_found", 404);
  return new Response(null, { status: 204, headers });
}
