export interface ExportPage {
  title: string;
  author: string;
  site: string;
  source: string;
  markdown: string;
}

export type LlmService = "chatgpt" | "claude";

/** URL 인코딩한 텍스트가 이 길이 이하일 때만 입력창을 미리 채운다. */
export const PREFILL_LIMIT = 8000;

const LLM_ENDPOINT: Record<LlmService, string> = {
  chatgpt: "https://chatgpt.com/",
  claude: "https://claude.ai/new",
};

const FILE_NAME_MAX_CHARS = 100;

function domainOf(source: string): string {
  try {
    return new URL(source).hostname;
  } catch {
    return source;
  }
}

export function buildExportMarkdown(page: ExportPage): string {
  const title = page.title.trim() || domainOf(page.source);
  const byline = page.author.trim() || page.site.trim();
  const sourceLine = `출처: ${page.source}${byline ? ` · 저자: ${byline}` : ""}`;
  return [`# ${title}`, "", sourceLine, "", page.markdown].join("\n");
}

export function buildFileName(title: string, source: string): string {
  const cleaned = [...title]
    .filter((char) => char.charCodeAt(0) >= 0x20 || /\s/.test(char))
    .join("")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const base = [...cleaned]
    .slice(0, FILE_NAME_MAX_CHARS)
    .join("")
    .replace(/[. ]+$/, "");
  const name = base || domainOf(source);
  // Windows 예약 장치 이름은 파일명으로 쓸 수 없다.
  const safe = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? `${name}_` : name;
  return `${safe}.md`;
}

export function composeLlmText(markdown: string, prompt: string | null): string {
  const trimmed = prompt?.trim();
  return trimmed ? `${trimmed}\n\n${markdown}` : markdown;
}

export function buildLlmLaunch(
  service: LlmService,
  text: string,
): { url: string; prefilled: boolean } {
  const encoded = encodeURIComponent(text);
  const endpoint = LLM_ENDPOINT[service];
  if (encoded.length <= PREFILL_LIMIT) {
    return { url: `${endpoint}?q=${encoded}`, prefilled: true };
  }
  return { url: endpoint, prefilled: false };
}
