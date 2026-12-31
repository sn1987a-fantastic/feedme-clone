// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  createFakeSupabase,
  type FakeRow,
} from "@/lib/testing/fake-saved-articles";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/server", () => ({ createClient }));

import { POST } from "@/app/api/saved/route";

const PAGE = {
  title: "짧은 메모",
  author: "박도윤",
  site: "notes.example.com",
  source: "https://notes.example.com/short-note",
  markdown: "지시문은 맨 앞에 두세요.",
};

const post = (body: unknown, raw = false) =>
  POST(
    new Request("http://localhost/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  );

function signInAs(userId: string | null, rows: FakeRow[] = []) {
  const fake = createFakeSupabase({ userId, rows });
  createClient.mockResolvedValue(fake.client);
  return fake;
}

beforeEach(() => createClient.mockReset());

describe("POST /api/saved", () => {
  test("로그인하지 않았으면 401이고 아무것도 저장하지 않는다", async () => {
    const fake = signInAs(null);

    const res = await post(PAGE);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(fake.rows).toHaveLength(0);
  });

  test("처음 저장하면 201과 새 id를 돌려주고 한 건이 남는다", async () => {
    const fake = signInAs("user-a");

    const res = await post(PAGE);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({ id: fake.rows[0].id, updated: false });
    expect(fake.rows).toHaveLength(1);
    expect(fake.rows[0]).toMatchObject({ ...PAGE, user_id: "user-a" });
  });

  test("같은 URL을 다시 저장하면 새 항목 없이 기존 항목을 최신 본문으로 갱신한다", async () => {
    const fake = signInAs("user-a");
    await post(PAGE);

    const res = await post({ ...PAGE, title: "고친 제목", markdown: "새 본문" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: fake.rows[0].id, updated: true });
    expect(fake.rows).toHaveLength(1);
    expect(fake.rows[0]).toMatchObject({ title: "고친 제목", markdown: "새 본문" });
  });

  test("다른 사용자가 같은 URL을 저장해도 서로의 항목을 건드리지 않는다", async () => {
    const other: FakeRow = {
      id: "00000000-0000-4000-8000-0000000000aa",
      user_id: "user-b",
      ...PAGE,
    };
    const fake = signInAs("user-a", [other]);

    const res = await post({ ...PAGE, markdown: "A의 본문" });

    expect(res.status).toBe(201);
    expect(fake.rows).toHaveLength(2);
    expect(other.markdown).toBe(PAGE.markdown);
  });

  test("클라이언트가 보낸 user_id는 무시하고 로그인한 사용자 몫으로 저장한다", async () => {
    const fake = signInAs("user-a");

    await post({ ...PAGE, user_id: "user-b" });

    expect(fake.rows[0].user_id).toBe("user-a");
  });

  test.each([
    ["본문이 비어 있음", { ...PAGE, markdown: "" }],
    ["http(s)가 아닌 출처", { ...PAGE, source: "javascript:alert(1)" }],
    ["객체가 아닌 본문 요청", "text"],
  ])("잘못된 요청은 400이고 저장하지 않는다: %s", async (_name, body) => {
    const fake = signInAs("user-a");

    const res = await post(body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_payload" });
    expect(fake.rows).toHaveLength(0);
  });

  test("JSON이 아닌 요청 본문은 400이다", async () => {
    signInAs("user-a");

    const res = await post("not json", true);

    expect(res.status).toBe(400);
  });

  test("저장소 오류는 500 save_failed로 알린다", async () => {
    const fake = createFakeSupabase({
      userId: "user-a",
      failWith: { message: "boom" },
    });
    createClient.mockResolvedValue(fake.client);

    const res = await post(PAGE);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "save_failed" });
  });
});
