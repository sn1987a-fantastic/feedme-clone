import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter/converter";

const SHORT_PAGE = {
  title: "짧은 메모",
  author: "박도윤",
  site: "notes.example.com",
  source: "https://notes.example.com/short-note",
  markdown: "지시문은 맨 앞에 두세요.\n\n- 지시문 → 본문",
};

const RICH_PAGE = {
  title: "서식 모음",
  author: "",
  site: "docs.example.com",
  source: "https://docs.example.com/rich",
  markdown: [
    "## 소제목",
    "",
    "- 첫째",
    "- 둘째",
    "",
    "> 인용문입니다",
    "",
    "| 형식 | 글자 수 |",
    "| --- | --- |",
    "| HTML | 336,631 |",
    "",
    "```",
    "curl -s https://example.com",
    "```",
    "",
    "<script>window.__pwned = true</script>",
    "",
    "<img src=x onerror=\"window.__pwned = true\">",
    "",
    "[링크](https://example.com/out)",
  ].join("\n"),
};

const LONG_PAGE = {
  ...SHORT_PAGE,
  title: "긴 글",
  markdown: "가나다라마바사 ".repeat(300),
};

type Reply = { status: number; body: unknown };
let writeText: ReturnType<typeof vi.fn>;
let openSpy: ReturnType<typeof vi.spyOn>;
let fetchMock: ReturnType<typeof vi.fn>;

function replyWith(...replies: Reply[]) {
  fetchMock = vi.fn();
  for (const r of replies) {
    fetchMock.mockImplementationOnce(async () => ({
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => r.body,
    }));
  }
  vi.stubGlobal("fetch", fetchMock);
}

function deferredFetch() {
  let resolve!: (reply: Reply) => void;
  fetchMock = vi.fn(
    () =>
      new Promise((res) => {
        resolve = (r: Reply) =>
          res({ ok: r.status < 300, status: r.status, json: async () => r.body });
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return (r: Reply) => resolve(r);
}

const urlInput = () => screen.getByLabelText("웹 페이지 URL") as HTMLInputElement;
const submit = (value: string) => {
  fireEvent.change(urlInput(), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
};
const button = (name: string) => screen.getByRole("button", { name });
const chip = (name: string) =>
  within(screen.getByRole("group", { name: "프롬프트 선택" })).getByRole(
    "button",
    { name },
  );

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  openSpy = vi.spyOn(window, "open").mockReturnValue(null);
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("입력과 변환", () => {
  test("http(s)로 시작하지 않으면 서버 요청 없이 형식 오류를 보여 준다", () => {
    replyWith();
    render(<Converter />);

    submit("example.com/article");

    expect(screen.getByText("URL 형식이 올바르지 않습니다")).toBeInTheDocument();
    expect(urlInput()).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("유효한 URL을 제출하면 skeleton 뒤에 제목·저자·출처 헤더가 나온다", async () => {
    const respond = deferredFetch();
    render(<Converter />);

    submit("https://notes.example.com/short-note");

    expect(screen.getByTestId("converting")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/convert",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      url: "https://notes.example.com/short-note",
    });

    respond({ status: 200, body: SHORT_PAGE });

    expect(
      await screen.findByRole("heading", { level: 2, name: "짧은 메모" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("converting")).not.toBeInTheDocument();
    expect(screen.getByText("박도윤")).toBeInTheDocument();
    const source = screen.getByRole("link", { name: SHORT_PAGE.source });
    expect(source).toHaveAttribute("href", SHORT_PAGE.source);
    expect(source).toHaveAttribute("target", "_blank");
  });

  test("저자가 없으면 사이트명을 보여 준다", async () => {
    replyWith({ status: 200, body: RICH_PAGE });
    render(<Converter />);
    submit("https://docs.example.com/rich");
    await screen.findByRole("heading", { level: 2, name: "서식 모음" });
    expect(screen.getByText("docs.example.com")).toBeInTheDocument();
  });

  test("변환 중에 다시 제출해도 요청이 겹치지 않는다", async () => {
    const respond = deferredFetch();
    render(<Converter />);

    submit("https://notes.example.com/short-note");
    fireEvent.click(screen.getByRole("button", { name: "변환" }));
    fireEvent.submit(urlInput().closest("form")!);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    respond({ status: 200, body: SHORT_PAGE });
    await screen.findByRole("heading", { level: 2, name: "짧은 메모" });
  });

  test("새 변환을 시작하면 이전 결과와 오류가 사라지고 새 결과로 바뀐다", async () => {
    replyWith(
      { status: 200, body: SHORT_PAGE },
      { status: 502, body: { error: "unreachable" } },
      { status: 200, body: RICH_PAGE },
    );
    render(<Converter />);

    submit("https://notes.example.com/short-note");
    await screen.findByRole("heading", { level: 2, name: "짧은 메모" });

    submit("https://down.example/");
    await screen.findByText("페이지를 가져오지 못했습니다");
    expect(screen.queryByRole("heading", { level: 2, name: "짧은 메모" })).not.toBeInTheDocument();

    submit("https://docs.example.com/rich");
    await screen.findByRole("heading", { level: 2, name: "서식 모음" });
    expect(screen.queryByText("페이지를 가져오지 못했습니다")).not.toBeInTheDocument();
  });

  test("지우기는 입력·결과·오류를 모두 지우고 입력창에 포커스를 주며 프롬프트 선택은 유지한다", async () => {
    replyWith({ status: 200, body: SHORT_PAGE });
    render(<Converter />);
    fireEvent.click(chip("요약해줘"));
    submit("https://notes.example.com/short-note");
    await screen.findByRole("heading", { level: 2, name: "짧은 메모" });

    fireEvent.click(screen.getByRole("button", { name: "지우기" }));

    expect(urlInput()).toHaveValue("");
    expect(urlInput()).toHaveFocus();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "true");
    expect(button("복사하기")).toBeDisabled();
  });

  test("변환 중 지우면 늦게 도착한 결과는 버린다", async () => {
    const respond = deferredFetch();
    render(<Converter />);
    submit("https://notes.example.com/short-note");

    fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    await act(async () => respond({ status: 200, body: SHORT_PAGE }));

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByTestId("converting")).not.toBeInTheDocument();
  });

  test.each([
    ["unreachable", 502, "페이지를 가져오지 못했습니다"],
    ["extraction_failed", 422, "본문을 찾지 못했습니다"],
    ["invalid_url", 400, "URL 형식이 올바르지 않습니다"],
  ])("%s 오류는 안내를 보여 주고 입력값을 유지한다", async (error, status, title) => {
    replyWith({ status, body: { error } });
    render(<Converter />);

    submit("https://down.example/a");

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(urlInput()).toHaveValue("https://down.example/a");
    expect(button("복사하기")).toBeDisabled();
  });

  test("네트워크가 끊겨 요청이 실패하면 접근 불가로 안내한다", async () => {
    fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    render(<Converter />);
    submit("https://down.example/a");
    expect(await screen.findByText("페이지를 가져오지 못했습니다")).toBeInTheDocument();
  });
});

describe("결과 본문", () => {
  test("제목·목록·표·코드 블록·인용을 구조대로 렌더링한다", async () => {
    replyWith({ status: 200, body: RICH_PAGE });
    render(<Converter />);
    submit("https://docs.example.com/rich");

    await screen.findByRole("heading", { level: 2, name: "서식 모음" });
    expect(screen.getByRole("heading", { level: 2, name: "소제목" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["첫째", "둘째"]);
    expect(screen.getByText("인용문입니다").closest("blockquote")).not.toBeNull();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "형식" })).toBeInTheDocument();
    expect(screen.getByText("curl -s https://example.com").closest("pre")).not.toBeNull();
  });

  test("원본 HTML과 스크립트는 실행하지 않고 링크는 새 탭으로 연다", async () => {
    replyWith({ status: 200, body: RICH_PAGE });
    const { container } = render(<Converter />);
    submit("https://docs.example.com/rich");
    await screen.findByRole("heading", { level: 2, name: "서식 모음" });

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img[onerror]")).toBeNull();
    expect((window as unknown as { __pwned?: boolean }).__pwned).toBeUndefined();
    const link = screen.getByRole("link", { name: "링크" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});

describe("프롬프트 칩", () => {
  test("기본은 선택 없음이고 하나만 선택되며 다시 누르면 해제된다", () => {
    render(<Converter />);
    const names = ["요약해줘", "한국어로 번역해줘", "쉽게 설명해줘", "직접 입력"];
    names.forEach((n) => expect(chip(n)).toHaveAttribute("aria-pressed", "false"));

    fireEvent.click(chip("요약해줘"));
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(chip("쉽게 설명해줘"));
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "false");
    expect(chip("쉽게 설명해줘")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(chip("쉽게 설명해줘"));
    expect(chip("쉽게 설명해줘")).toHaveAttribute("aria-pressed", "false");
  });

  test("직접 입력을 고르면 입력창이 나타나고 프리셋이 해제되며, 프리셋을 고르면 입력창이 사라진다", () => {
    render(<Converter />);
    fireEvent.click(chip("요약해줘"));

    fireEvent.click(chip("직접 입력"));
    expect(screen.getByLabelText("직접 입력한 프롬프트")).toBeInTheDocument();
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "false");
    expect(chip("직접 입력")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(chip("한국어로 번역해줘"));
    expect(screen.queryByLabelText("직접 입력한 프롬프트")).not.toBeInTheDocument();
  });

  test("변환 전에도 프롬프트를 고를 수 있고, 내보내기 버튼 4개는 비활성이다", () => {
    render(<Converter />);
    fireEvent.click(chip("요약해줘"));
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "true");
    for (const name of ["복사하기", ".md 다운로드", "ChatGPT로 열기", "Claude로 열기"]) {
      expect(button(name)).toBeDisabled();
    }
  });

  test("변환 중에도 내보내기 버튼은 비활성이다", () => {
    deferredFetch();
    render(<Converter />);
    submit("https://notes.example.com/short-note");
    expect(button("복사하기")).toBeDisabled();
    expect(chip("요약해줘")).toBeEnabled();
  });

  test("프롬프트 선택과 직접 입력은 브라우저에 저장하지 않는다", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<Converter />);
    fireEvent.click(chip("직접 입력"));
    fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), {
      target: { value: "세 줄로" },
    });
    fireEvent.click(chip("요약해줘"));
    expect(setItem).not.toHaveBeenCalled();
  });

  test("변환 전에는 미리 고를 수 있다고 안내하고, 변환 뒤에는 프롬프트가 LLM으로 열 때만 붙는다고 안내한다", async () => {
    replyWith({ status: 200, body: SHORT_PAGE });
    render(<Converter />);
    expect(screen.getByText(/프롬프트를 미리 고를 수 있습니다/)).toBeInTheDocument();

    submit("https://notes.example.com/short-note");
    await screen.findByRole("heading", { level: 2, name: "짧은 메모" });
    expect(screen.getByText("프롬프트 없이 본문만 LLM으로 보냅니다.")).toBeInTheDocument();

    fireEvent.click(chip("요약해줘"));
    expect(
      screen.getByText("LLM으로 열 때 선택한 프롬프트가 본문 맨 앞에 붙습니다."),
    ).toBeInTheDocument();
  });
});

describe("내보내기", () => {
  const EXPORTED_SHORT =
    "# 짧은 메모\n\n출처: https://notes.example.com/short-note · 저자: 박도윤\n\n" +
    SHORT_PAGE.markdown;

  async function convertShort() {
    replyWith({ status: 200, body: SHORT_PAGE });
    render(<Converter />);
    submit("https://notes.example.com/short-note");
    await screen.findByRole("heading", { level: 2, name: "짧은 메모" });
  }

  test("복사하기는 프롬프트 없이 내보내는 Markdown을 복사하고 완료를 알린다", async () => {
    await convertShort();
    fireEvent.click(chip("요약해줘"));

    fireEvent.click(button("복사하기"));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(EXPORTED_SHORT));
    expect(await screen.findByText("Markdown을 복사했습니다.")).toBeInTheDocument();
  });

  test("복사가 막히면 그 사실과 대안을 안내한다", async () => {
    await convertShort();
    writeText.mockRejectedValue(new Error("denied"));

    fireEvent.click(button("복사하기"));

    expect(await screen.findByText(/클립보드에 복사하지 못했습니다/)).toBeInTheDocument();
  });

  test(".md 다운로드는 제목 기반 파일명으로 프롬프트 없이 같은 내용을 저장한다", async () => {
    await convertShort();
    fireEvent.click(chip("요약해줘"));
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), "blob:test"));
    URL.revokeObjectURL = vi.fn();
    const clicked: { download: string; href: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({ download: this.download, href: this.href });
    });

    fireEvent.click(button(".md 다운로드"));

    expect(clicked).toEqual([{ download: "짧은 메모.md", href: "blob:test" }]);
    expect(await blobs[0].text()).toBe(EXPORTED_SHORT);
    expect(screen.getByText(/짧은 메모\.md/)).toBeInTheDocument();
  });

  test("짧은 글은 프롬프트와 본문을 합쳐 입력창을 미리 채운 탭을 열고 클립보드에도 복사한다", async () => {
    await convertShort();
    fireEvent.click(chip("요약해줘"));

    fireEvent.click(button("ChatGPT로 열기"));

    const combined = "요약해줘\n\n" + EXPORTED_SHORT;
    expect(openSpy).toHaveBeenCalledWith(
      `https://chatgpt.com/?q=${encodeURIComponent(combined)}`,
      "_blank",
      expect.stringContaining("noopener"),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(combined));
    expect(
      await screen.findByText("입력창을 채웠습니다. 클립보드에도 복사해 두었습니다."),
    ).toBeInTheDocument();
  });

  test("새 탭이 포커스를 가져가기 전에 클립보드 쓰기를 먼저 시작한다", async () => {
    await convertShort();
    fireEvent.click(button("ChatGPT로 열기"));
    await waitFor(() => expect(openSpy).toHaveBeenCalled());
    expect(writeText.mock.invocationCallOrder[0]).toBeLessThan(
      openSpy.mock.invocationCallOrder[0],
    );
  });

  test("Claude로 열기는 claude.ai/new를 연다", async () => {
    await convertShort();
    fireEvent.click(button("Claude로 열기"));
    expect(openSpy).toHaveBeenCalledWith(
      `https://claude.ai/new?q=${encodeURIComponent(EXPORTED_SHORT)}`,
      "_blank",
      expect.any(String),
    );
  });

  test("프롬프트를 고르지 않았거나 직접 입력이 비어 있으면 Markdown만 보낸다", async () => {
    await convertShort();
    fireEvent.click(chip("직접 입력"));
    fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), {
      target: { value: "   " },
    });

    fireEvent.click(button("Claude로 열기"));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(EXPORTED_SHORT));
  });

  test("직접 입력한 프롬프트가 맨 앞에 붙는다", async () => {
    await convertShort();
    fireEvent.click(chip("직접 입력"));
    fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), {
      target: { value: "세 줄로 정리해줘" },
    });

    fireEvent.click(button("ChatGPT로 열기"));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("세 줄로 정리해줘\n\n" + EXPORTED_SHORT),
    );
  });

  test("긴 글은 파라미터 없이 서비스를 열고 합친 텍스트를 클립보드에 넣고 붙여넣기 안내를 강조한다", async () => {
    replyWith({ status: 200, body: LONG_PAGE });
    render(<Converter />);
    submit("https://notes.example.com/long");
    await screen.findByRole("heading", { level: 2, name: "긴 글" });
    fireEvent.click(chip("요약해줘"));

    fireEvent.click(button("Claude로 열기"));

    expect(openSpy).toHaveBeenCalledWith(
      "https://claude.ai/new",
      "_blank",
      expect.any(String),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringMatching(/^요약해줘\n\n# 긴 글\n/),
      ),
    );
    const notice = await screen.findByText(/본문은 클립보드에 있습니다/);
    expect(notice.closest("[data-emphasis]")).not.toBeNull();
    expect(screen.getByText("Ctrl")).toBeInTheDocument();
    expect(screen.getByText("V")).toBeInTheDocument();
  });

  test("긴 글에서 클립보드가 막히면 입력창이 비어 있음을 알리고 복사하기를 안내한다", async () => {
    replyWith({ status: 200, body: LONG_PAGE });
    render(<Converter />);
    submit("https://notes.example.com/long");
    await screen.findByRole("heading", { level: 2, name: "긴 글" });
    writeText.mockRejectedValue(new Error("denied"));

    fireEvent.click(button("ChatGPT로 열기"));

    expect(await screen.findByText(/클립보드에 복사하지 못했습니다/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("복사하기");
  });

  test("새 변환을 시작하면 이전 안내가 사라진다", async () => {
    await convertShort();
    fireEvent.click(button("복사하기"));
    await screen.findByText("Markdown을 복사했습니다.");

    replyWith({ status: 200, body: RICH_PAGE });
    submit("https://docs.example.com/rich");
    await screen.findByRole("heading", { level: 2, name: "서식 모음" });

    expect(screen.queryByText("Markdown을 복사했습니다.")).not.toBeInTheDocument();
  });
});
