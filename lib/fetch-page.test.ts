// @vitest-environment node
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { fetchPage } from "@/lib/fetch-page";

let server: Server;
let base: string;
// 로컬 테스트 서버에 붙기 위해 루프백만 허용하는 검사기. 운영 기본값은 사설 주소를 모두 막는다.
const allowLoopbackOnly = (ip: string) => ip !== "127.0.0.1";

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = req.url ?? "/";
    if (path === "/ok") {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end("<html><body><p>안녕하세요</p></body></html>");
    } else if (path === "/gzip") {
      res.setHeader("content-type", "text/html");
      res.setHeader("content-encoding", "gzip");
      res.end(gzipSync("<p>압축된 본문</p>"));
    } else if (path === "/euckr") {
      res.setHeader("content-type", "text/html; charset=euc-kr");
      res.end(Buffer.from("c7d1b1db", "hex")); // "한글"
    } else if (path === "/redirect") {
      res.statusCode = 302;
      res.setHeader("location", "/ok");
      res.end();
    } else if (path === "/redirect-private") {
      res.statusCode = 302;
      res.setHeader("location", "http://10.0.0.1/secret");
      res.end();
    } else if (path === "/loop") {
      res.statusCode = 302;
      res.setHeader("location", "/loop");
      res.end();
    } else if (path === "/missing") {
      res.statusCode = 404;
      res.end("not found");
    } else if (path === "/boom") {
      res.statusCode = 500;
      res.end("boom");
    } else if (path === "/pdf") {
      res.setHeader("content-type", "application/pdf");
      res.end("%PDF-1.4");
    } else if (path === "/big") {
      res.setHeader("content-type", "text/html");
      res.end("x".repeat(5000));
    } else if (path === "/gzip-stall") {
      res.setHeader("content-type", "text/html");
      res.setHeader("content-encoding", "gzip");
      res.write(gzipSync("<p>" + "a".repeat(100) + "</p>").subarray(0, 10));
      // 나머지를 보내지 않고 멈춘다.
    } else if (path === "/hang") {
      // 응답하지 않는다.
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const opts = { isBlockedAddress: allowLoopbackOnly, timeoutMs: 1000 };

describe("fetchPage", () => {
  test("HTML 본문을 문자열로 돌려준다", async () => {
    const page = await fetchPage(`${base}/ok`, opts);
    expect(page.html).toContain("안녕하세요");
    expect(page.finalUrl).toBe(`${base}/ok`);
  });

  test("gzip 응답을 풀어서 돌려준다", async () => {
    const page = await fetchPage(`${base}/gzip`, opts);
    expect(page.html).toBe("<p>압축된 본문</p>");
  });

  test("Content-Type의 charset(euc-kr)대로 해석한다", async () => {
    const page = await fetchPage(`${base}/euckr`, opts);
    expect(page.html).toBe("한글");
  });

  test("리다이렉트를 따라가고 최종 주소를 알려준다", async () => {
    const page = await fetchPage(`${base}/redirect`, opts);
    expect(page.html).toContain("안녕하세요");
    expect(page.finalUrl).toBe(`${base}/ok`);
  });

  test("사설 주소로의 리다이렉트는 접근 불가로 처리한다", async () => {
    await expect(fetchPage(`${base}/redirect-private`, opts)).rejects.toMatchObject({
      kind: "unreachable",
    });
  });

  test("리다이렉트가 끝없이 이어지면 접근 불가로 처리한다", async () => {
    await expect(fetchPage(`${base}/loop`, opts)).rejects.toMatchObject({
      kind: "unreachable",
    });
  });

  test("4xx는 접근 불가다", async () => {
    await expect(fetchPage(`${base}/missing`, opts)).rejects.toMatchObject({
      kind: "unreachable",
    });
  });

  test("5xx는 접근 불가다", async () => {
    await expect(fetchPage(`${base}/boom`, opts)).rejects.toMatchObject({
      kind: "unreachable",
    });
  });

  test("HTML이 아닌 응답(PDF)은 추출 실패다", async () => {
    await expect(fetchPage(`${base}/pdf`, opts)).rejects.toMatchObject({
      kind: "extraction_failed",
    });
  });

  test("응답이 크기 상한을 넘으면 접근 불가다", async () => {
    await expect(
      fetchPage(`${base}/big`, { ...opts, maxBytes: 1000 }),
    ).rejects.toMatchObject({ kind: "unreachable" });
  });

  test("응답이 없으면 시간 제한 뒤 접근 불가다", async () => {
    const started = Date.now();
    await expect(
      fetchPage(`${base}/hang`, { ...opts, timeoutMs: 200 }),
    ).rejects.toMatchObject({ kind: "unreachable" });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test("압축된 본문이 중간에 멈춰도 시간 제한 뒤 접근 불가다", async () => {
    const started = Date.now();
    await expect(
      fetchPage(`${base}/gzip-stall`, { ...opts, timeoutMs: 300 }),
    ).rejects.toMatchObject({ kind: "unreachable" });
    expect(Date.now() - started).toBeLessThan(2000);
  }, 5000);

  test.each([
    ["file 스킴", "file:///etc/passwd"],
    ["ftp 스킴", "ftp://example.com/a"],
    ["javascript 스킴", "javascript:alert(1)"],
    ["URL이 아닌 문자열", "not a url"],
  ])("%s은 잘못된 URL이다", async (_name, url) => {
    await expect(fetchPage(url, opts)).rejects.toMatchObject({
      kind: "invalid_url",
    });
  });

  test.each([
    ["localhost", "http://localhost/"],
    ["루프백 IP", "http://127.0.0.1/"],
    ["10진수로 쓴 루프백", "http://2130706433/"],
    ["16진수로 쓴 루프백", "http://0x7f.1/"],
    ["IPv6 루프백", "http://[::1]/"],
    ["IPv4 매핑 IPv6", "http://[::ffff:127.0.0.1]/"],
    ["클라우드 메타데이터", "http://169.254.169.254/latest/meta-data/"],
    ["사설 대역", "http://192.168.0.1/"],
  ])("기본 설정에서 %s 주소는 접근 불가다", async (_name, url) => {
    await expect(fetchPage(url, { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: "unreachable",
    });
  });

  test("DNS가 사설 주소로 해석되는 호스트는 연결하지 않는다 (DNS 재바인딩)", async () => {
    const lookup = ((_host: string, _o: unknown, cb: (e: null, r: { address: string; family: number }[]) => void) =>
      cb(null, [{ address: "127.0.0.1", family: 4 }])) as never;
    await expect(
      fetchPage("http://rebind.example/", { lookup, timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: "unreachable" });
  });

  test("해석 결과 중 하나라도 사설 주소면 연결하지 않는다", async () => {
    const lookup = ((_host: string, _o: unknown, cb: (e: null, r: { address: string; family: number }[]) => void) =>
      cb(null, [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.1", family: 4 },
      ])) as never;
    await expect(
      fetchPage("http://mixed.example/", { lookup, timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: "unreachable" });
  });
});
