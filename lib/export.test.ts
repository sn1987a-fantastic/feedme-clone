import { describe, expect, test } from "vitest";

import {
  buildExportMarkdown,
  buildFileName,
  buildLlmLaunch,
  composeLlmText,
} from "@/lib/export";

const page = {
  title: "마크다운은 어떻게 LLM의 공용어가 되었나",
  author: "김서연",
  site: "devlog.example.com",
  source: "https://devlog.example.com/posts/markdown-for-llm",
  markdown: "첫 문단\n\n## 소제목\n\n- 항목",
};

describe("buildExportMarkdown", () => {
  test("제목, 출처와 저자 한 줄, 본문 순서로 만든다", () => {
    expect(buildExportMarkdown(page)).toBe(
      [
        "# 마크다운은 어떻게 LLM의 공용어가 되었나",
        "",
        "출처: https://devlog.example.com/posts/markdown-for-llm · 저자: 김서연",
        "",
        "첫 문단\n\n## 소제목\n\n- 항목",
      ].join("\n"),
    );
  });

  test("저자가 없으면 사이트명을 저자 자리에 쓴다", () => {
    const text = buildExportMarkdown({ ...page, author: "" });
    expect(text).toContain("출처: https://devlog.example.com/posts/markdown-for-llm · 저자: devlog.example.com");
  });

  test("저자와 사이트명이 모두 없으면 출처만 쓴다", () => {
    const text = buildExportMarkdown({ ...page, author: "", site: "" });
    expect(text.split("\n")[2]).toBe(
      "출처: https://devlog.example.com/posts/markdown-for-llm",
    );
  });

  test("제목이 비면 도메인을 제목으로 쓴다", () => {
    expect(buildExportMarkdown({ ...page, title: "" }).startsWith("# devlog.example.com\n")).toBe(true);
  });
});

describe("buildFileName", () => {
  test("제목을 바탕으로 하고 한글을 유지한다", () => {
    expect(buildFileName("마크다운 입문", "https://a.example/x")).toBe("마크다운 입문.md");
  });

  test("파일명에 쓸 수 없는 문자를 제거한다", () => {
    expect(buildFileName('a/b\\c:d*e?f"g<h>i|j', "https://a.example/x")).toBe("abcdefghij.md");
  });

  test("제어 문자를 제거하고 연속 공백을 하나로 줄인다", () => {
    expect(buildFileName("가\n\t나   다", "https://a.example/x")).toBe("가 나 다.md");
  });

  test("제목이 비면 도메인을 쓴다", () => {
    expect(buildFileName("", "https://www.example.com/a")).toBe("www.example.com.md");
  });

  test("제거 후 비어도 도메인을 쓴다", () => {
    expect(buildFileName("???", "https://example.com/a")).toBe("example.com.md");
  });

  test("너무 긴 제목은 잘라낸다", () => {
    const name = buildFileName("가".repeat(300), "https://example.com/a");
    expect([...name].length).toBeLessThanOrEqual(103);
    expect(name.endsWith(".md")).toBe(true);
  });

  test("Windows 예약 장치 이름은 밑줄을 붙여 피한다", () => {
    expect(buildFileName("CON", "https://example.com/a")).toBe("CON_.md");
  });

  test("끝의 점과 공백은 제거한다 (Windows 파일명 규칙)", () => {
    expect(buildFileName("제목. ", "https://example.com/a")).toBe("제목.md");
  });
});

describe("composeLlmText", () => {
  test("프롬프트, 빈 줄, Markdown 순서로 합친다", () => {
    expect(composeLlmText("# 본문", "요약해줘")).toBe("요약해줘\n\n# 본문");
  });

  test("프롬프트가 없으면 Markdown만 쓴다", () => {
    expect(composeLlmText("# 본문", null)).toBe("# 본문");
  });

  test("프롬프트가 공백뿐이면 없는 것과 같다", () => {
    expect(composeLlmText("# 본문", "  \n ")).toBe("# 본문");
  });

  test("프롬프트 앞뒤 공백은 다듬는다", () => {
    expect(composeLlmText("# 본문", "  번역해줘 \n")).toBe("번역해줘\n\n# 본문");
  });
});

describe("buildLlmLaunch", () => {
  test("인코딩한 길이가 8,000자 이하이면 ChatGPT 입력창을 미리 채운다", () => {
    const text = "안녕";
    expect(buildLlmLaunch("chatgpt", text)).toEqual({
      url: `https://chatgpt.com/?q=${encodeURIComponent(text)}`,
      prefilled: true,
    });
  });

  test("Claude는 /new?q= 주소를 쓴다", () => {
    expect(buildLlmLaunch("claude", "hello")).toEqual({
      url: "https://claude.ai/new?q=hello",
      prefilled: true,
    });
  });

  test("정확히 8,000자면 미리 채운다", () => {
    const text = "a".repeat(8000);
    expect(buildLlmLaunch("claude", text).prefilled).toBe(true);
  });

  test("8,001자부터는 파라미터 없이 서비스만 연다", () => {
    const text = "a".repeat(8001);
    expect(buildLlmLaunch("chatgpt", text)).toEqual({
      url: "https://chatgpt.com/",
      prefilled: false,
    });
    expect(buildLlmLaunch("claude", text)).toEqual({
      url: "https://claude.ai/new",
      prefilled: false,
    });
  });

  test("길이는 URL 인코딩 후로 잰다 (한글 881자는 넘는다)", () => {
    // 한글 한 글자는 9자로 인코딩된다. 888자 = 7,992자, 889자 = 8,001자.
    expect(buildLlmLaunch("claude", "가".repeat(888)).prefilled).toBe(true);
    expect(buildLlmLaunch("claude", "가".repeat(889)).prefilled).toBe(false);
  });
});
