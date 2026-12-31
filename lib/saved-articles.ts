import type { ExportPage } from "@/lib/export";
import { isHttpUrl } from "@/lib/http-url";

/** 상세가 읽는 저장한 글 한 건. */
export interface SavedArticle extends ExportPage {
  id: string;
  savedAt: string;
}

/** 목록은 본문 없이 읽는다. 본문은 상세에서만 가져온다. */
export type SavedListItem = Omit<SavedArticle, "markdown">;

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 저장 요청 본문에서 저장할 필드만 골라 낸다. 형식이 맞지 않으면 null이다. */
export function parseSaveInput(body: unknown): ExportPage | null {
  if (typeof body !== "object" || body === null) return null;
  const { title, author, site, source, markdown } = body as Record<
    string,
    unknown
  >;
  if (
    typeof title !== "string" ||
    typeof author !== "string" ||
    typeof site !== "string" ||
    typeof source !== "string" ||
    typeof markdown !== "string"
  ) {
    return null;
  }
  if (!isHttpUrl(source) || !markdown.trim()) return null;
  return { title, author, site, source, markdown };
}

/** 제목이 비면 사이트명, 그것도 비면 URL을 제목 대신 쓴다. */
export function displayTitle(row: {
  title: string;
  site: string;
  source: string;
}): string {
  return row.title.trim() || row.site.trim() || row.source;
}

/** 저장한 시각을 한국 시간 기준 날짜로 보여 준다. */
export function formatSavedDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
}
