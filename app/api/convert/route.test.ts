// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

import { ConvertError } from "@/lib/errors";

const { convertUrl } = vi.hoisted(() => ({ convertUrl: vi.fn() }));
vi.mock("@/lib/convert-url", () => ({ convertUrl }));

import { POST } from "@/app/api/convert/route";

const post = (body: unknown, raw = false) =>
  POST(
    new Request("http://localhost/api/convert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  convertUrl.mockReset();
});

describe("POST /api/convert", () => {
  test("변환 결과를 200으로 돌려준다", async () => {
    const page = {
      title: "제목",
      author: "저자",
      site: "사이트",
      source: "https://a.example/x",
      markdown: "본문",
    };
    convertUrl.mockResolvedValue(page);

    const res = await post({ url: "https://a.example/x" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(page);
    expect(convertUrl).toHaveBeenCalledWith("https://a.example/x");
  });

  test.each([
    ["invalid_url", 400],
    ["unreachable", 502],
    ["extraction_failed", 422],
  ] as const)("%s 오류는 %i와 오류 종류를 돌려준다", async (kind, status) => {
    convertUrl.mockRejectedValue(new ConvertError(kind));
    const res = await post({ url: "https://a.example/x" });
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: kind });
  });

  test("url이 없거나 문자열이 아니면 변환을 시도하지 않고 invalid_url이다", async () => {
    for (const body of [{}, { url: 3 }, { url: "" }]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_url" });
    }
    expect(convertUrl).not.toHaveBeenCalled();
  });

  test("JSON이 아닌 본문은 invalid_url이다", async () => {
    const res = await post("not json", true);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_url" });
  });

  test("예상하지 못한 예외는 추출 실패로 숨기지 않고 접근 불가로 알린다", async () => {
    convertUrl.mockRejectedValue(new Error("boom"));
    const res = await post({ url: "https://a.example/x" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "unreachable" });
  });

  test("응답은 캐시하지 않는다", async () => {
    convertUrl.mockResolvedValue({ title: "", author: "", site: "", source: "", markdown: "x" });
    const res = await post({ url: "https://a.example/x" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
