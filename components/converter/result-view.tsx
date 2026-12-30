import { MarkdownBody } from "@/components/converter/markdown-body";
import type { ExportPage } from "@/lib/export";

export function ResultView({ page }: { page: ExportPage }) {
  const byline = page.author.trim() || page.site.trim();
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h2 className="font-heading text-2xl leading-snug font-semibold tracking-tight text-balance break-keep">
          {page.title || page.site || page.source}
        </h2>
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
