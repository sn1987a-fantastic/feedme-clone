import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter/converter";

const PAGE = {
  title: "짧은 메모",
  author: "박도윤",
  site: "notes.example.com",
  source: "https://notes.example.com/short-note",
  markdown: "지시문은 맨 앞에 두세요.",
};

type Reply = { status: number; body?: unknown };
let fetchMock: ReturnType<typeof vi.fn>;

const answer = (r: Reply) => ({
  ok: r.status >= 200 && r.status < 300,
  status: r.status,
  json: async () => r.body ?? null,
});

function replyWith(...replies: Reply[]) {
  fetchMock = vi.fn();
  for (const r of replies) fetchMock.mockImplementationOnce(async () => answer(r));
  vi.stubGlobal("fetch", fetchMock);
}

async function convert(signedIn: boolean) {
  render(<Converter signedIn={signedIn} />);
  fireEvent.change(screen.getByLabelText("웹 페이지 URL"), {
    target: { value: PAGE.source },
  });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  await screen.findByRole("heading", { level: 2, name: PAGE.title });
}

const saveButton = () => screen.getByRole("button", { name: "저장" });
const saveCalls = () =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/saved");

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("저장 버튼", () => {
  test("변환 전에는 비활성이고 변환이 끝나면 활성이 된다", async () => {
    replyWith({ status: 200, body: PAGE });
    render(<Converter signedIn />);
    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("웹 페이지 URL"), {
      target: { value: PAGE.source },
    });
    fireEvent.click(screen.getByRole("button", { name: "변환" }));
    await screen.findByRole("heading", { level: 2, name: PAGE.title });

    expect(saveButton()).toBeEnabled();
  });

  test("로그인한 사용자가 저장하면 변환 결과를 보내고 저장 안내와 목록 링크를 보여 준다", async () => {
    replyWith(
      { status: 200, body: PAGE },
      { status: 201, body: { id: "x", updated: false } },
    );
    await convert(true);

    fireEvent.click(saveButton());

    expect(await screen.findByText("저장했습니다.")).toBeInTheDocument();
    expect(saveCalls()).toHaveLength(1);
    const [, init] = saveCalls()[0];
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(PAGE);
    expect(screen.getByRole("link", { name: "저장한 글 보기" })).toHaveAttribute(
      "href",
      "/saved",
    );
  });

  test("이미 저장한 글이면 최신 본문으로 갱신했다고 알린다", async () => {
    replyWith(
      { status: 200, body: PAGE },
      { status: 200, body: { id: "x", updated: true } },
    );
    await convert(true);

    fireEvent.click(saveButton());

    expect(
      await screen.findByText("이미 저장한 글이라 최신 본문으로 갱신했습니다."),
    ).toBeInTheDocument();
  });

  test("로그인하지 않았으면 서버에 보내지 않고 로그인 안내를 보여 준다", async () => {
    replyWith({ status: 200, body: PAGE });
    await convert(false);

    fireEvent.click(saveButton());

    expect(await screen.findByText(/저장하려면 로그인이 필요합니다/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/auth\/login/),
    );
    expect(saveCalls()).toHaveLength(0);
  });

  test("세션이 만료돼 서버가 401을 주면 로그인 안내를 보여 준다", async () => {
    replyWith(
      { status: 200, body: PAGE },
      { status: 401, body: { error: "unauthorized" } },
    );
    await convert(true);

    fireEvent.click(saveButton());

    expect(await screen.findByText(/저장하려면 로그인이 필요합니다/)).toBeInTheDocument();
  });

  test("저장이 실패하면 실패를 알리고 변환 결과는 그대로 둔다", async () => {
    replyWith(
      { status: 200, body: PAGE },
      { status: 500, body: { error: "save_failed" } },
    );
    await convert(true);

    fireEvent.click(saveButton());

    expect(await screen.findByText(/저장하지 못했습니다/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: PAGE.title }),
    ).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  test("네트워크 오류도 실패로 알린다", async () => {
    fetchMock = vi
      .fn()
      .mockImplementationOnce(async () => answer({ status: 200, body: PAGE }))
      .mockRejectedValueOnce(new TypeError("network"));
    vi.stubGlobal("fetch", fetchMock);
    await convert(true);

    fireEvent.click(saveButton());

    expect(await screen.findByText(/저장하지 못했습니다/)).toBeInTheDocument();
  });

  test("저장하는 동안에는 다시 눌러도 요청이 겹치지 않는다", async () => {
    let finish!: () => void;
    fetchMock = vi
      .fn()
      .mockImplementationOnce(async () => answer({ status: 200, body: PAGE }))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () =>
              resolve(answer({ status: 201, body: { id: "x", updated: false } }));
          }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await convert(true);

    fireEvent.click(saveButton());
    await waitFor(() => expect(saveCalls()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: /저장/, pressed: undefined }));
    expect(saveCalls()).toHaveLength(1);

    finish();
    expect(await screen.findByText("저장했습니다.")).toBeInTheDocument();
  });

  test("새 변환을 시작하면 이전 저장 안내가 사라진다", async () => {
    replyWith(
      { status: 200, body: PAGE },
      { status: 201, body: { id: "x", updated: false } },
      { status: 200, body: { ...PAGE, title: "다른 글" } },
    );
    await convert(true);
    fireEvent.click(saveButton());
    await screen.findByText("저장했습니다.");

    fireEvent.click(screen.getByRole("button", { name: "변환" }));
    await screen.findByRole("heading", { level: 2, name: "다른 글" });

    expect(screen.queryByText("저장했습니다.")).not.toBeInTheDocument();
  });
});

describe("화면 하단 안내", () => {
  test("저장을 누른 글만 서버에 남는다고 알리고, 아무것도 저장하지 않는다는 문구는 없다", () => {
    render(<Converter />);

    expect(screen.getByText(/저장을 누른 글만 서버에 남습니다/)).toBeInTheDocument();
    expect(screen.queryByText(/서버에 저장하지 않습니다/)).not.toBeInTheDocument();
  });
});
