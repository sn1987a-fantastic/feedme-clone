import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { SavedList } from "@/components/saved/saved-list";
import type { SavedArticle } from "@/lib/saved-articles";

const article = (over: Partial<SavedArticle>): SavedArticle => ({
  id: "00000000-0000-4000-8000-000000000001",
  title: "짧은 메모",
  author: "박도윤",
  site: "notes.example.com",
  source: "https://notes.example.com/short-note",
  markdown: "본문",
  savedAt: "2026-12-30T15:30:00Z",
  ...over,
});

describe("저장한 글 목록", () => {
  test("저장한 글이 없으면 빈 상태와 변환 화면으로 가는 링크를 보여 준다", () => {
    render(<SavedList articles={[]} />);

    expect(screen.getByText("저장한 글이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "글 변환하러 가기" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  test("항목마다 제목 링크, 사이트, 저장 날짜를 받은 순서대로 보여 준다", () => {
    render(
      <SavedList
        articles={[
          article({ id: "00000000-0000-4000-8000-00000000000a", title: "첫째 글" }),
          article({ id: "00000000-0000-4000-8000-00000000000b", title: "둘째 글" }),
        ]}
      />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    const first = within(items[0]);
    expect(first.getByRole("link", { name: "첫째 글" })).toHaveAttribute(
      "href",
      "/saved/00000000-0000-4000-8000-00000000000a",
    );
    expect(first.getByText(/notes\.example\.com/)).toBeInTheDocument();
    expect(first.getByText(/2026\. 12\. 31\./)).toBeInTheDocument();
    expect(within(items[1]).getByRole("link", { name: "둘째 글" })).toBeInTheDocument();
  });

  test("제목이 비면 사이트명, 둘 다 비면 URL을 제목으로 쓴다", () => {
    render(
      <SavedList
        articles={[
          article({ id: "00000000-0000-4000-8000-00000000000a", title: "", site: "사이트명" }),
          article({
            id: "00000000-0000-4000-8000-00000000000b",
            title: "",
            site: "",
            source: "https://bare.example/x",
          }),
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "사이트명" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://bare.example/x" })).toBeInTheDocument();
  });

  test("항목마다 삭제 버튼이 있다", () => {
    render(<SavedList articles={[article({})]} />);

    expect(screen.getByRole("button", { name: "짧은 메모 삭제" })).toBeInTheDocument();
  });
});
