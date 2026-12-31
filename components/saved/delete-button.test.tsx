import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { DeleteButton } from "@/components/saved/delete-button";

const ID = "00000000-0000-4000-8000-000000000001";
let fetchMock: ReturnType<typeof vi.fn>;

function replyWith(status: number) {
  fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({}),
  });
  vi.stubGlobal("fetch", fetchMock);
}

const openDialog = () =>
  fireEvent.click(screen.getByRole("button", { name: "짧은 메모 삭제" }));
const confirm = () =>
  fireEvent.click(screen.getByRole("button", { name: "삭제하기" }));

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("삭제 확인", () => {
  test("삭제를 누르면 되돌릴 수 없다는 확인을 먼저 보이고 아직 지우지 않는다", async () => {
    replyWith(204);
    render(<DeleteButton id={ID} title="짧은 메모" />);

    openDialog();

    expect(await screen.findByText("이 글을 삭제할까요?")).toBeInTheDocument();
    expect(screen.getByText(/되돌릴 수 없습니다/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("취소하면 요청 없이 닫힌다", async () => {
    replyWith(204);
    render(<DeleteButton id={ID} title="짧은 메모" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    fireEvent.click(screen.getByRole("button", { name: "취소" }));

    await waitFor(() =>
      expect(screen.queryByText("이 글을 삭제할까요?")).not.toBeInTheDocument(),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("확정하면 해당 id를 DELETE하고 목록을 새로 고친다", async () => {
    replyWith(204);
    render(<DeleteButton id={ID} title="짧은 메모" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    confirm();

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/saved/${ID}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(push).not.toHaveBeenCalled();
  });

  test("redirectTo가 있으면 지운 뒤 그 화면으로 이동한다", async () => {
    replyWith(204);
    render(<DeleteButton id={ID} title="짧은 메모" redirectTo="/saved" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    confirm();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/saved"));
  });

  test("이미 지워진 글(404)도 지운 것으로 보고 정리한다", async () => {
    replyWith(404);
    render(<DeleteButton id={ID} title="짧은 메모" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    confirm();

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  test("실패하면 대화상자를 열어 둔 채 실패를 알리고 이동하지 않는다", async () => {
    replyWith(500);
    render(<DeleteButton id={ID} title="짧은 메모" redirectTo="/saved" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    confirm();

    expect(await screen.findByText(/삭제하지 못했습니다/)).toBeInTheDocument();
    expect(screen.getByText("이 글을 삭제할까요?")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  test("네트워크 오류도 실패로 알린다", async () => {
    fetchMock = vi.fn().mockRejectedValue(new TypeError("network"));
    vi.stubGlobal("fetch", fetchMock);
    render(<DeleteButton id={ID} title="짧은 메모" />);
    openDialog();
    await screen.findByText("이 글을 삭제할까요?");

    confirm();

    expect(await screen.findByText(/삭제하지 못했습니다/)).toBeInTheDocument();
  });
});
