import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { push, refresh, signUp } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/lib/client", () => ({
  createClient: () => ({ auth: { signUp } }),
}));

import { SignUpForm } from "@/components/sign-up-form";

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "master@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "pw-123456" },
  });
  fireEvent.change(screen.getByLabelText("Repeat Password"), {
    target: { value: "pw-123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
}

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  signUp.mockReset();
  window.history.replaceState(null, "", "/auth/sign-up");
});

describe("가입", () => {
  test("가입하면 첫 화면으로 돌아온다", async () => {
    signUp.mockResolvedValue({ data: { session: {} }, error: null });
    render(<SignUpForm />);

    fillAndSubmit();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(refresh).toHaveBeenCalled();
  });

  test("가려던 화면(next)이 있으면 가입 뒤 그 화면으로 간다", async () => {
    window.history.replaceState(null, "", "/auth/sign-up?next=/saved");
    signUp.mockResolvedValue({ data: { session: {} }, error: null });
    render(<SignUpForm />);

    fillAndSubmit();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/saved"));
  });

  test("세션이 없으면 이동하지 않고 안내한다", async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    render(<SignUpForm />);

    fillAndSubmit();

    expect(await screen.findByText(/로그인되지 않았습니다/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
