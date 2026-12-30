import { expect, test } from "@playwright/test";

const PAGE = {
  title: "마크다운 입문",
  author: "김서연",
  site: "blog.example",
  source: "https://blog.example/posts/1",
  markdown: Array.from({ length: 40 }, (_, i) => `문단 ${i + 1}입니다.`).join(
    "\n\n",
  ) + "\n\n마지막 문장입니다.",
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/convert", (route) =>
    route.fulfill({ json: PAGE }),
  );
});

test("첫 화면부터 내보내기 바가 보이고 버튼은 비활성이다", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("URL to Markdown");
  await expect(page.getByRole("button", { name: "복사하기" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "요약해줘" })).toBeVisible();
});

test("변환 뒤 다운로드하고, 끝까지 스크롤하면 마지막 문장이 바에 가려지지 않는다", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("웹 페이지 URL").fill(PAGE.source);
  await page.getByRole("button", { name: "변환", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(PAGE.title);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: ".md 다운로드" }).click();
  expect((await download).suggestedFilename()).toBe("마크다운 입문.md");

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = await page.getByText("마지막 문장입니다.").boundingBox();
  const bar = await page.locator("[data-slot=export-bar]").boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
});

test("390px에서 가로 스크롤이 생기지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("웹 페이지 URL").fill(PAGE.source);
  await page.getByRole("button", { name: "변환", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("다크모드 선택은 새로고침 뒤에도 유지된다", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "다크모드 전환" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
