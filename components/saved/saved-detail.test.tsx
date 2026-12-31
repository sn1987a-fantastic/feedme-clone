import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { SavedDetail } from "@/components/saved/saved-detail";
import type { SavedArticle } from "@/lib/saved-articles";

const ARTICLE: SavedArticle = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "짧은 메모",
  author: "박도윤",
  site: "notes.example.com",
  source: "https://notes.example.com/short-note",
  markdown: "지시문은 맨 앞에 두세요.",
  savedAt: "2026-12-30T15:30:00Z",
};

let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  push.mockReset();
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("저장한 글 상세", () => {
  test("저장 당시의 제목, 저자, 원본 링크, 본문을 보여 준다", () => {
    render(<SavedDetail article={ARTICLE} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "짧은 메모" }),
    ).toBeInTheDocument();
    expect(screen.getByText("박도윤")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: ARTICLE.source })).toHaveAttribute(
      "href",
      ARTICLE.source,
    );
    expect(screen.getByText(ARTICLE.markdown)).toBeInTheDocument();
  });

  test("내보내기 버튼은 바로 쓸 수 있고 저장 버튼은 없다", () => {
    render(<SavedDetail article={ARTICLE} />);

    for (const name of ["복사하기", ".md 다운로드", "ChatGPT로 열기", "Claude로 열기"]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    expect(screen.queryByRole("button", { name: "저장" })).not.toBeInTheDocument();
  });

  test("복사하기는 변환 직후와 같은 Markdown을 복사한다", async () => {
    render(<SavedDetail article={ARTICLE} />);

    fireEvent.click(screen.getByRole("button", { name: "복사하기" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(
      [
        "# 짧은 메모",
        "",
        "출처: https://notes.example.com/short-note · 저자: 박도윤",
        "",
        ARTICLE.markdown,
      ].join("\n"),
    );
  });

  test("삭제를 확정하면 저장한 글 목록으로 돌아간다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => ({}) }),
    );
    render(<SavedDetail article={ARTICLE} />);

    fireEvent.click(screen.getByRole("button", { name: "짧은 메모 삭제" }));
    await screen.findByText("이 글을 삭제할까요?");
    fireEvent.click(screen.getByRole("button", { name: "삭제하기" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/saved"));
  });
});
