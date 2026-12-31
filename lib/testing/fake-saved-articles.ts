// 테스트 전용: Supabase 클라이언트 중 saved_articles에 쓰는 부분만 메모리로 흉내 낸다.
// RLS처럼 현재 사용자의 행만 보이고 바뀐다.

export interface FakeRow {
  id: string;
  user_id: string;
  source: string;
  title: string;
  author: string;
  site: string;
  markdown: string;
}

type Result = { data: unknown; error: { code?: string; message: string } | null };

export function createFakeSupabase(options: {
  userId: string | null;
  rows?: FakeRow[];
  failWith?: { code?: string; message: string };
}) {
  const rows: FakeRow[] = options.rows ?? [];
  let nextId = 1;
  const fail = options.failWith ?? null;
  const visible = () => rows.filter((row) => row.user_id === options.userId);

  function query(run: (filters: Array<[string, unknown]>) => Result) {
    const filters: Array<[string, unknown]> = [];
    const chain = {
      eq(column: string, value: unknown) {
        filters.push([column, value]);
        return chain;
      },
      select() {
        return chain;
      },
      single: () => Promise.resolve(run(filters)),
      then: (resolve: (value: Result) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(run(filters)).then(resolve, reject),
    };
    return chain;
  }

  const matches = (row: FakeRow, filters: Array<[string, unknown]>) =>
    filters.every(([column, value]) => row[column as keyof FakeRow] === value);

  const client = {
    auth: {
      getClaims: async () => ({
        data: options.userId ? { claims: { sub: options.userId } } : null,
        error: null,
      }),
    },
    from(table: string) {
      if (table !== "saved_articles") throw new Error(`unexpected table ${table}`);
      return {
        update: (values: Partial<FakeRow>) =>
          query((filters) => {
            if (fail) return { data: null, error: fail };
            const hit = visible().filter((row) => matches(row, filters));
            hit.forEach((row) => Object.assign(row, values));
            return { data: hit.map((row) => ({ id: row.id })), error: null };
          }),
        insert: (values: Partial<FakeRow>) =>
          query(() => {
            if (fail) return { data: null, error: fail };
            const duplicate = visible().some((row) => row.source === values.source);
            if (duplicate) return { data: null, error: { code: "23505", message: "duplicate" } };
            const row = {
              id: `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`,
              user_id: options.userId as string,
              ...values,
            } as FakeRow;
            rows.push(row);
            return { data: { id: row.id }, error: null };
          }),
        delete: () =>
          query((filters) => {
            if (fail) return { data: null, error: fail };
            const hit = visible().filter((row) => matches(row, filters));
            hit.forEach((row) => rows.splice(rows.indexOf(row), 1));
            return { data: hit.map((row) => ({ id: row.id })), error: null };
          }),
      };
    },
  };

  return { client, rows };
}
