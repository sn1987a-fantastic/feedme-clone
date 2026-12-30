import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** 원본 HTML은 렌더링하지 않는다(react-markdown 기본값). 링크는 새 탭으로 연다. */
export function MarkdownBody({ markdown }: { markdown: string }) {
  return (
    <article className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </article>
  );
}
