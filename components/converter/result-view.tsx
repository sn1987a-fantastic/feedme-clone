import { MarkdownBody } from "@/components/converter/markdown-body";
import type { ExportPage } from "@/lib/export";

export function ResultView({
  page,
  as: Heading = "h2",
}: {
  page: ExportPage;
  /** 화면에서 이 제목이 맡는 단계. 변환 화면은 h2, 저장한 글 상세는 h1이다. */
  as?: "h1" | "h2";
}) {
  const byline = page.author.trim() || page.site.trim();
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Heading className="font-heading text-2xl leading-snug font-semibold tracking-tight text-balance break-keep">
          {page.title || page.site || page.source}
        </Heading>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {byline ? (
            <span className="font-medium text-foreground">{byline}</span>
          ) : null}
          <a
            href={page.source}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all underline underline-offset-4"
          >
            {page.source}
          </a>
        </div>
      </header>
      <MarkdownBody markdown={page.markdown} />
    </section>
  );
}
