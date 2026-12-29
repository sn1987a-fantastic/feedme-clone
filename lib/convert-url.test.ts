// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { convertUrl } from "@/lib/convert-url";
import { ConvertError } from "@/lib/errors";

const ARTICLE = `<!doctype html><html lang="ko"><head>
<title>마크다운 입문 | 예제 블로그</title>
<meta name="author" content="김서연">
<meta property="og:site_name" content="예제 블로그">
</head><body>
<nav><a href="/">홈</a><a href="/about">소개</a></nav>
<article>
<h1>마크다운 입문</h1>
<p>첫 문단입니다. 마크다운은 사람이 읽기 쉬운 문서 형식입니다. 이 글은 기본 문법을 짧게 정리합니다. 제목, 목록, 표, 코드 블록을 차례로 다룹니다.</p>
<h2>목록</h2>
<ul><li>첫째 항목</li><li>둘째 항목</li></ul>
<p>둘째 문단입니다. 표와 코드 블록도 구조대로 변환되는지 확인하기 위한 충분한 길이의 본문을 이어서 적습니다. 본문이 너무 짧으면 추출기가 잡음으로 판단할 수 있습니다.</p>
<pre><code>console.log("hello")</code></pre>
</article>
<footer>© 2026 예제 블로그</footer>
</body></html>`;

const okFetch = (html: string) =>
  vi.fn(async (url: string) => ({ html, finalUrl: url }));

describe("convertUrl", () => {
  test("제목, 저자, 사이트명, 출처, Markdown 본문을 돌려준다", async () => {
    const page = await convertUrl("https://blog.example/posts/1", {
      fetchPage: okFetch(ARTICLE),
    });

    expect(page.title).toBe("마크다운 입문");
    expect(page.author).toBe("김서연");
    expect(page.site).toBe("예제 블로그");
    expect(page.source).toBe("https://blog.example/posts/1");
    expect(page.markdown).toContain("## 목록");
    expect(page.markdown).toMatch(/^- 첫째 항목$/m);
    expect(page.markdown).toContain('console.log("hello")');
  });

  test("본문이 아닌 메뉴와 푸터는 Markdown에 넣지 않는다", async () => {
    const page = await convertUrl("https://blog.example/posts/1", {
      fetchPage: okFetch(ARTICLE),
    });
    expect(page.markdown).not.toContain("소개");
    expect(page.markdown).not.toContain("©");
  });

  test("리다이렉트된 경우 출처는 사용자가 입력한 URL이다", async () => {
    const page = await convertUrl("https://short.example/a", {
      fetchPage: async () => ({ html: ARTICLE, finalUrl: "https://blog.example/posts/1" }),
    });
    expect(page.source).toBe("https://short.example/a");
  });

  test("본문이 비어 있으면 추출 실패다", async () => {
    await expect(
      convertUrl("https://app.example/", {
        fetchPage: okFetch("<html><head><title>앱</title></head><body></body></html>"),
      }),
    ).rejects.toMatchObject({ kind: "extraction_failed" });
  });

  test("가져오기 실패는 그대로 전달한다", async () => {
    await expect(
      convertUrl("https://down.example/", {
        fetchPage: async () => {
          throw new ConvertError("unreachable");
        },
      }),
    ).rejects.toMatchObject({ kind: "unreachable" });
  });

  test("URL 형식이 올바르지 않으면 가져오기 전에 거절한다", async () => {
    const fetchPage = okFetch(ARTICLE);
    await expect(
      convertUrl("example.com/a", { fetchPage }),
    ).rejects.toMatchObject({ kind: "invalid_url" });
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
