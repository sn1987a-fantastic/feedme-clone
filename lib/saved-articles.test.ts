import { describe, expect, test } from "vitest";

import { displayTitle, formatSavedDate, parseSaveInput } from "@/lib/saved-articles";

const VALID = {
  title: "제목",
  author: "저자",
  site: "notes.example.com",
  source: "https://notes.example.com/a",
  markdown: "본문",
};

describe("parseSaveInput", () => {
  test("올바른 변환 결과는 그대로 돌려준다", () => {
    expect(parseSaveInput(VALID)).toEqual(VALID);
  });

  test("정해진 필드 외의 값은 버린다", () => {
    expect(parseSaveInput({ ...VALID, user_id: "someone-else" })).toEqual(VALID);
  });

  test("저자와 사이트가 비어 있어도 저장할 수 있다", () => {
    const page = { ...VALID, author: "", site: "", title: "" };
    expect(parseSaveInput(page)).toEqual(page);
  });

  test.each([
    ["객체가 아님", "text"],
    ["null", null],
    ["본문 없음", { ...VALID, markdown: "" }],
    ["본문이 공백뿐", { ...VALID, markdown: "  \n " }],
    ["출처가 http(s)가 아님", { ...VALID, source: "javascript:alert(1)" }],
    ["출처가 파일 주소", { ...VALID, source: "file:///etc/passwd" }],
    ["필드 타입이 문자열이 아님", { ...VALID, title: 3 }],
    ["필드 누락", { source: VALID.source, markdown: "본문" }],
  ])("거부한다: %s", (_name, input) => {
    expect(parseSaveInput(input)).toBeNull();
  });
});

describe("parseSaveInput: 출처 길이", () => {
  // 출처는 (user_id, source) 고유 색인의 키라서, 압축되지 않는 약 2.7KB를 넘으면
  // 데이터베이스가 저장을 거부한다(운영에서 무작위 3,000자 URL이 500으로 실패했다).
  const withSource = (source: string) => ({ ...VALID, source });

  test("2,000바이트까지의 출처는 저장할 수 있다", () => {
    const source = "https://long.example/?q=" + "a".repeat(2000 - 24);
    expect(parseSaveInput(withSource(source))).not.toBeNull();
  });

  test("2,000바이트를 넘는 출처는 거부한다", () => {
    const source = "https://long.example/?q=" + "a".repeat(2000 - 24 + 1);
    expect(parseSaveInput(withSource(source))).toBeNull();
  });

  test("글자 수가 아니라 바이트로 센다: 한글 경로 700자(2,100바이트)는 거부한다", () => {
    const source = "https://long.example/" + "가".repeat(700);
    expect(parseSaveInput(withSource(source))).toBeNull();
  });
});

describe("displayTitle", () => {
  test("제목이 있으면 제목을 쓴다", () => {
    expect(displayTitle({ title: " 글 ", site: "s", source: "https://a.b/c" })).toBe("글");
  });

  test("제목이 비면 사이트명을 쓴다", () => {
    expect(displayTitle({ title: " ", site: "사이트", source: "https://a.b/c" })).toBe("사이트");
  });

  test("제목과 사이트가 모두 비면 URL을 쓴다", () => {
    expect(displayTitle({ title: "", site: "", source: "https://a.b/c" })).toBe("https://a.b/c");
  });
});

describe("formatSavedDate", () => {
  test("한국 시간 기준 날짜로 보여 준다", () => {
    // UTC 15:30은 한국에서는 이튿날 00:30이다.
    expect(formatSavedDate("2026-12-30T15:30:00Z")).toBe("2026. 12. 31.");
  });
});
