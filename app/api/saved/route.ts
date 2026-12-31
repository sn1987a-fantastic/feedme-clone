import { createClient } from "@/lib/server";
import { parseSaveInput } from "@/lib/saved-articles";

export const runtime = "nodejs";

const headers = { "cache-control": "no-store" };

const failure = (error: string, status: number) =>
  Response.json({ error }, { status, headers });

/** 로그인한 사용자가 누른 `저장`만 받는다. 같은 URL이면 기존 항목을 최신 본문으로 갱신한다. */
export async function POST(request: Request): Promise<Response> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return failure("unauthorized", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure("invalid_payload", 400);
  }
  const page = parseSaveInput(body);
  if (!page) return failure("invalid_payload", 400);

  const { title, author, site, source, markdown } = page;
  const fields = { title, author, site, markdown };

  // user_id는 데이터베이스가 로그인한 사용자로 채우고, RLS가 소유자 행만 보이게 한다.
  const updated = await supabase
    .from("saved_articles")
    .update(fields)
    .eq("source", source)
    .select("id");
  if (updated.error) return failure("save_failed", 500);
  if (updated.data && updated.data.length > 0) {
    return Response.json({ id: updated.data[0].id, updated: true }, { headers });
  }

  const inserted = await supabase
    .from("saved_articles")
    .insert({ source, ...fields })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) return failure("save_failed", 500);
  return Response.json(
    { id: inserted.data.id, updated: false },
    { status: 201, headers },
  );
}
