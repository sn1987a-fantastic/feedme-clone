import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { getClaims } = vi.hoisted(() => ({ getClaims: vi.fn() }));
vi.mock("@/lib/server", () => ({
  createClient: async () => ({ auth: { getClaims } }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/client", () => ({
  createClient: () => ({ auth: { signOut: vi.fn() } }),
}));

import { SiteHeader } from "@/components/site-header";

beforeEach(() => getClaims.mockReset());

describe("사이트 헤더", () => {
  test("로그인했으면 내 이메일이 보이고, 누르면 설정 화면으로 간다", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "u1", email: "master@example.com" } },
    });

    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "master@example.com" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByRole("link", { name: "저장한 글" })).toHaveAttribute(
      "href",
      "/saved",
    );
    expect(screen.getByRole("button", { name: "로그아웃" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "로그인" })).not.toBeInTheDocument();
  });

  test("이메일이 없는 세션이어도 설정으로 가는 링크가 남는다", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } } });

    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "설정" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  test("로그인하지 않았으면 로그인 링크만 보인다", async () => {
    getClaims.mockResolvedValue({ data: null });

    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
    expect(screen.queryByRole("link", { name: "설정" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "로그아웃" })).not.toBeInTheDocument();
  });
});
