import { redirect } from "next/navigation";

import { SavedList } from "@/components/saved/saved-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createClient } from "@/lib/server";
import type { SavedListItem } from "@/lib/saved-articles";

export default async function SavedPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/auth/login?next=/saved");

  // 목록은 본문 없이 읽는다. RLS가 로그인한 사용자의 행만 돌려준다.
  const { data, error } = await supabase
    .from("saved_articles")
    .select("id, title, author, site, source, saved_at")
    .order("saved_at", { ascending: false });

  const articles: SavedListItem[] = (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    author: row.author,
    site: row.site,
    source: row.source,
    savedAt: row.saved_at,
  }));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        저장한 글
      </h1>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>저장한 글을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>
            잠시 후 새로 고쳐 주세요. 저장해 둔 글은 그대로 남아 있습니다.
          </AlertDescription>
        </Alert>
      ) : (
        <SavedList articles={articles} />
      )}
    </main>
  );
}
