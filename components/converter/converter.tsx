"use client";

import { XIcon } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import {
  ExportBar,
  type PromptSelection,
} from "@/components/converter/export-bar";
import { ResultView } from "@/components/converter/result-view";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { ConvertErrorKind } from "@/lib/errors";
import type { ExportPage } from "@/lib/export";
import { isHttpUrl } from "@/lib/http-url";
import { cn } from "@/lib/utils";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; error: ConvertErrorKind }
  | { kind: "done"; page: ExportPage };

const ERROR_COPY: Record<ConvertErrorKind, { title: string; body: string }> = {
  invalid_url: {
    title: "URL 형식이 올바르지 않습니다",
    body: "http:// 또는 https://로 시작하는 주소를 입력해 주세요.",
  },
  unreachable: {
    title: "페이지를 가져오지 못했습니다",
    body: "로그인이나 구독이 필요하거나, 서버가 응답하지 않는 페이지일 수 있습니다. 브라우저에서 열려도 서버에서는 접근이 막힐 수 있습니다.",
  },
  extraction_failed: {
    title: "본문을 찾지 못했습니다",
    body: "자바스크립트로 화면을 그리는 페이지이거나 글이 아닌 페이지(검색 결과, 앱 화면 등)일 수 있습니다.",
  },
};

const isErrorKind = (value: unknown): value is ConvertErrorKind =>
  typeof value === "string" && value in ERROR_COPY;

export function Converter({ signedIn = false }: { signedIn?: boolean }) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [selection, setSelection] = useState<PromptSelection>({
    choice: null,
    customText: "",
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (requestRef.current) return; // 변환 중에는 요청을 겹치지 않는다.

    const value = url.trim();
    if (!value) {
      inputRef.current?.focus();
      return;
    }
    if (!isHttpUrl(value)) {
      setState({ kind: "error", error: "invalid_url" });
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    setState({ kind: "loading" });
    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: value }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      setState(
        response.ok && body
          ? { kind: "done", page: body as ExportPage }
          : {
              kind: "error",
              error: isErrorKind(body?.error) ? body.error : "unreachable",
            },
      );
    } catch {
      if (!controller.signal.aborted) {
        setState({ kind: "error", error: "unreachable" });
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  }

  function clear() {
    requestRef.current?.abort();
    requestRef.current = null;
    setUrl("");
    setState({ kind: "idle" });
    inputRef.current?.focus();
  }

  const invalid = state.kind === "error" && state.error === "invalid_url";

  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-6 pb-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <span className="grid size-6.5 place-items-center rounded-lg bg-primary font-mono text-xs text-primary-foreground">
              md
            </span>
            URL to Markdown
          </div>
          <ThemeToggle />
        </header>

        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight text-balance break-keep sm:text-[28px]">
            웹 페이지를 Markdown으로 바꿔 LLM에 바로 넘기세요
          </h1>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            URL을 붙여넣으면 광고와 메뉴를 걷어낸 본문만 Markdown으로 추출합니다.
          </p>
        </div>

        <form
          noValidate
          onSubmit={convert}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <Input
              ref={inputRef}
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              aria-label="웹 페이지 URL"
              aria-invalid={invalid || undefined}
              placeholder="https://example.com/article"
              className="h-11 pr-11 pl-3.5 text-[15px]"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
            {url ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="지우기"
                className="absolute top-1.5 right-1.5"
                onClick={clear}
              >
                <XIcon />
              </Button>
            ) : null}
          </div>
          <Button type="submit" className="h-11 px-5 text-[15px]">
            변환
          </Button>
        </form>

        {state.kind === "loading" ? (
          <div
            data-testid="converting"
            aria-busy="true"
            className="flex flex-col gap-3.5"
          >
            <Skeleton className="h-7.5 w-[70%]" />
            <Skeleton className="h-4 w-[40%]" />
            <Skeleton className="h-24" />
            <Skeleton className="h-3.5 w-[92%]" />
            <Skeleton className="h-3.5 w-[85%]" />
            <Skeleton className="h-3.5 w-[60%]" />
          </div>
        ) : null}

        {state.kind === "error" ? (
          <Alert variant="destructive">
            <AlertTitle>{ERROR_COPY[state.error].title}</AlertTitle>
            <AlertDescription>{ERROR_COPY[state.error].body}</AlertDescription>
          </Alert>
        ) : null}

        {state.kind === "done" ? <ResultView page={state.page} /> : null}

        <p className={cn("mt-auto pt-2 text-[13px] text-muted-foreground")}>
          로그인해서 저장을 누른 글만 서버에 남습니다. 변환만 한 내용은 저장하지 않습니다.
        </p>
      </main>

      <ExportBar
        page={state.kind === "done" ? state.page : null}
        selection={selection}
        onSelectionChange={setSelection}
        save={{ signedIn }}
      />
    </div>
  );
}
