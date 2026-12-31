import { notFound, redirect } from "next/navigation";

import { SavedDetail } from "@/components/saved/saved-detail";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createClient } from "@/lib/server";
import { UUID_PATTERN } from "@/lib/saved-articles";

export default async function SavedArticlePage({
  params,
}: PageProps<"/saved/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/auth/login?next=/saved/${id}`);

  // RLS 때문에 남의 글과 없는 글은 똑같이 빈 결과로 돌아온다.
  const { data, error } = await supabase
    .from("saved_articles")
    .select("id, title, author, site, source, markdown, saved_at")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">
        <Alert variant="destructive">
          <AlertTitle>저장한 글을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>잠시 후 새로 고쳐 주세요.</AlertDescription>
        </Alert>
      </main>
    );
  }
  if (!data) notFound();

  return (
    <SavedDetail
      article={{
        id: data.id,
        title: data.title,
        author: data.author,
        site: data.site,
        source: data.source,
        markdown: data.markdown,
        savedAt: data.saved_at,
      }}
    />
  );
}
