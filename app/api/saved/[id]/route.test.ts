// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  createFakeSupabase,
  type FakeRow,
} from "@/lib/testing/fake-saved-articles";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/server", () => ({ createClient }));

import { DELETE } from "@/app/api/saved/[id]/route";

const ID = "00000000-0000-4000-8000-000000000001";
const row = (userId: string): FakeRow => ({
  id: ID,
  user_id: userId,
  title: "글",
  author: "",
  site: "s.example",
  source: "https://s.example/a",
  markdown: "본문",
});

const del = (id: string) =>
  DELETE(new Request(`http://localhost/api/saved/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });

function signInAs(userId: string | null, rows: FakeRow[]) {
  const fake = createFakeSupabase({ userId, rows });
  createClient.mockResolvedValue(fake.client);
  return fake;
}

beforeEach(() => createClient.mockReset());

describe("DELETE /api/saved/[id]", () => {
  test("로그인하지 않았으면 401이고 지우지 않는다", async () => {
    const fake = signInAs(null, [row("user-a")]);

    const res = await del(ID);

    expect(res.status).toBe(401);
    expect(fake.rows).toHaveLength(1);
  });

  test("소유자가 지우면 204이고 항목이 사라진다", async () => {
    const fake = signInAs("user-a", [row("user-a")]);

    const res = await del(ID);

    expect(res.status).toBe(204);
    expect(fake.rows).toHaveLength(0);
  });

  test("남의 항목은 404이고 그대로 남는다", async () => {
    const fake = signInAs("user-b", [row("user-a")]);

    const res = await del(ID);

    expect(res.status).toBe(404);
    expect(fake.rows).toHaveLength(1);
  });

  test("이미 지워졌거나 없는 항목은 404다", async () => {
    signInAs("user-a", []);

    expect((await del(ID)).status).toBe(404);
  });

  test("uuid 형식이 아닌 id는 저장소를 거치지 않고 404다", async () => {
    signInAs("user-a", [row("user-a")]);

    const res = await del("not-a-uuid");

    expect(res.status).toBe(404);
  });

  test("저장소 오류는 500 delete_failed로 알린다", async () => {
    const fake = createFakeSupabase({
      userId: "user-a",
      rows: [row("user-a")],
      failWith: { message: "boom" },
    });
    createClient.mockResolvedValue(fake.client);

    const res = await del(ID);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "delete_failed" });
  });
});
