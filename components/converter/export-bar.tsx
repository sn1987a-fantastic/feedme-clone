"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  buildExportMarkdown,
  buildFileName,
  buildLlmLaunch,
  composeLlmText,
  type ExportPage,
  type LlmService,
} from "@/lib/export";
import { cn } from "@/lib/utils";

export const PRESET_PROMPTS = [
  "요약해줘",
  "한국어로 번역해줘",
  "쉽게 설명해줘",
] as const;
export const CUSTOM_CHOICE = "__custom";

export interface PromptSelection {
  /** 선택한 프리셋, CUSTOM_CHOICE, 또는 선택 없음. */
  choice: string | null;
  customText: string;
}

interface Notice {
  page: ExportPage;
  emphasis?: boolean;
  tone?: "warn";
  body: ReactNode;
}

const SERVICE_NAME: Record<LlmService, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
};

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ExportBar({
  page,
  selection,
  onSelectionChange,
  save,
}: {
  page: ExportPage | null;
  selection: PromptSelection;
  onSelectionChange: (next: PromptSelection) => void;
  /** 주면 `저장` 버튼을 보인다. 이미 저장한 글을 다시 연 화면에는 주지 않는다. */
  save?: { signedIn: boolean };
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const { choice, customText } = selection;
  const custom = choice === CUSTOM_CHOICE;
  const prompt = custom ? customText.trim() || null : choice;
  // 안내는 만들어진 결과에 속한다. 새 변환이 시작되면 page가 바뀌어 자연히 사라진다.
  const visibleNotice = notice && notice.page === page ? notice : null;

  const hint = !page
    ? "프롬프트를 미리 고를 수 있습니다. 변환이 끝나면 아래 버튼이 활성화됩니다."
    : custom && !prompt
      ? "직접 입력이 비어 있으면 프롬프트 없이 본문만 LLM으로 보냅니다. 입력한 문구는 저장되지 않습니다."
      : prompt
        ? "LLM으로 열 때 선택한 프롬프트가 본문 맨 앞에 붙습니다."
        : "프롬프트 없이 본문만 LLM으로 보냅니다.";

  async function copyMarkdown() {
    if (!page) return;
    const ok = await writeClipboard(buildExportMarkdown(page));
    if (ok) {
      setNotice({ page, body: <p>Markdown을 복사했습니다.</p> });
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1800);
    } else {
      setNotice({
        page,
        tone: "warn",
        body: (
          <p>
            클립보드에 복사하지 못했습니다. 브라우저가 클립보드 쓰기를 막고
            있습니다. 아래 본문을 직접 선택해 복사해 주세요.
          </p>
        ),
      });
    }
  }

  function download() {
    if (!page) return;
    const fileName = buildFileName(page.title, page.source);
    const blob = new Blob([buildExportMarkdown(page)], {
      type: "text/markdown;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = fileName;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    setNotice({
      page,
      body: (
        <p>
          <code>{fileName}</code> 다운로드를 시작했습니다.
        </p>
      ),
    });
  }

  async function savePage() {
    if (!page || !save || saving) return;
    const loginNotice: Notice = {
      page,
      tone: "warn",
      emphasis: true,
      body: (
        <p>
          저장하려면 로그인이 필요합니다.{" "}
          <Link href="/auth/login" className="underline underline-offset-4">
            로그인
          </Link>
          하면 지금 보던 결과는 사라지니 다시 변환해 주세요.
        </p>
      ),
    };
    if (!save.signedIn) {
      setNotice(loginNotice);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/saved", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(page),
      });
      if (response.status === 401) {
        setNotice(loginNotice);
        return;
      }
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error("save failed");
      setNotice({
        page,
        body: (
          <p>
            {body?.updated
              ? "이미 저장한 글이라 최신 본문으로 갱신했습니다."
              : "저장했습니다."}{" "}
            <Link href="/saved" className="underline underline-offset-4">
              저장한 글 보기
            </Link>
          </p>
        ),
      });
    } catch {
      setNotice({
        page,
        tone: "warn",
        body: (
          <p>
            저장하지 못했습니다. 잠시 후 다시 시도해 주세요. 변환 결과는 그대로
            남아 있습니다.
          </p>
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  async function openLlm(service: LlmService) {
    if (!page) return;
    const text = composeLlmText(buildExportMarkdown(page), prompt);
    const { url, prefilled } = buildLlmLaunch(service, text);
    // 새 탭이 열리면 이 문서가 포커스를 잃어 클립보드 쓰기가 거부되므로, 쓰기를 먼저 시작하고 탭을 연다.
    const copying = writeClipboard(text);
    window.open(url, "_blank", "noopener,noreferrer");
    const copiedOk = await copying;
    const name = SERVICE_NAME[service];

    if (prefilled && copiedOk) {
      setNotice({
        page,
        body: <p>입력창을 채웠습니다. 클립보드에도 복사해 두었습니다.</p>,
      });
    } else if (prefilled) {
      setNotice({
        page,
        tone: "warn",
        body: (
          <p>
            입력창은 채웠지만 클립보드에는 복사하지 못했습니다. 필요하면{" "}
            <b>복사하기</b>를 사용해 주세요.
          </p>
        ),
      });
    } else if (copiedOk) {
      setNotice({
        page,
        emphasis: true,
        body: (
          <>
            <b className="block font-semibold">
              {name} 탭을 열었습니다. 본문은 클립보드에 있습니다.
            </b>
            <p>
              본문이 길어 입력창에 미리 채우지 못했습니다. 열린 탭의 입력창을
              클릭하고 <Kbd>Ctrl</Kbd> + <Kbd>V</Kbd>로 붙여넣은 뒤 전송하세요.
              {prompt ? " 프롬프트도 함께 복사되어 있습니다." : ""}
            </p>
          </>
        ),
      });
    } else {
      setNotice({
        page,
        tone: "warn",
        emphasis: true,
        body: (
          <>
            <b className="block font-semibold">
              클립보드에 복사하지 못했습니다.
            </b>
            <p>
              본문이 길어 {name} 입력창이 비어 있습니다. <b>복사하기</b>로
              Markdown을 복사해 붙여넣어 주세요. 프롬프트는 직접 입력해야
              합니다.
            </p>
          </>
        ),
      });
    }
  }

  return (
    <div
      data-slot="export-bar"
      className="sticky bottom-0 z-10 border-t bg-card text-card-foreground shadow-[0_-6px_16px_color-mix(in_oklab,var(--foreground)_8%,transparent)]"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-4 py-3">
        <p className="text-xs text-muted-foreground">{hint}</p>

        <ToggleGroup
          aria-label="프롬프트 선택"
          variant="outline"
          size="sm"
          className="w-full flex-nowrap overflow-x-auto pb-0.5"
          value={choice ? [choice] : []}
          onValueChange={(next) =>
            onSelectionChange({ ...selection, choice: next[0] ?? null })
          }
        >
          {PRESET_PROMPTS.map((preset) => (
            <ToggleGroupItem
              key={preset}
              value={preset}
              className="rounded-full px-3 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
            >
              {preset}
            </ToggleGroupItem>
          ))}
          <ToggleGroupItem
            value={CUSTOM_CHOICE}
            className="rounded-full px-3 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
          >
            직접 입력
          </ToggleGroupItem>
        </ToggleGroup>

        {custom ? (
          <Textarea
            aria-label="직접 입력한 프롬프트"
            placeholder="예: 핵심만 세 줄로 정리하고, 반론도 하나 덧붙여줘"
            className="min-h-14"
            value={customText}
            onChange={(event) =>
              onSelectionChange({ ...selection, customText: event.target.value })
            }
          />
        ) : null}

        <div
          className={cn(
            "grid grid-cols-2 gap-2",
            save ? "sm:grid-cols-5" : "sm:grid-cols-4",
          )}
        >
          <Button variant="outline" disabled={!page} onClick={copyMarkdown}>
            {copied ? "복사됨" : "복사하기"}
          </Button>
          <Button variant="outline" disabled={!page} onClick={download}>
            .md 다운로드
          </Button>
          {save ? (
            <Button
              variant="outline"
              className="col-span-2 sm:col-span-1"
              disabled={!page || saving}
              onClick={savePage}
            >
              {saving ? "저장 중…" : "저장"}
            </Button>
          ) : null}
          <Button disabled={!page} onClick={() => openLlm("chatgpt")}>
            ChatGPT로 열기
          </Button>
          <Button disabled={!page} onClick={() => openLlm("claude")}>
            Claude로 열기
          </Button>
        </div>

        <div role="status" aria-live="polite">
          {visibleNotice ? (
            <Alert
              role="none"
              data-emphasis={visibleNotice.emphasis ? "" : undefined}
              className={cn(
                "text-[13px]",
                visibleNotice.emphasis && "border-foreground",
                visibleNotice.tone === "warn" && "border-destructive/50",
              )}
            >
              <div className="[&_p]:text-muted-foreground">{visibleNotice.body}</div>
            </Alert>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-b-2 bg-muted px-1.5 py-px font-mono text-xs text-foreground">
      {children}
    </kbd>
  );
}
