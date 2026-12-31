"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  ExportBar,
  type PromptSelection,
} from "@/components/converter/export-bar";
import { ResultView } from "@/components/converter/result-view";
import { DeleteButton } from "@/components/saved/delete-button";
import { displayTitle, type SavedArticle } from "@/lib/saved-articles";

/** 저장한 글을 다시 연 화면. 내보내기 바는 변환 직후와 같고 `저장` 버튼만 없다. */
export function SavedDetail({ article }: { article: SavedArticle }) {
  const [selection, setSelection] = useState<PromptSelection>({
    choice: null,
    customText: "",
  });

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-6 pb-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/saved"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon className="size-4" />
            저장한 글
          </Link>
          <DeleteButton
            id={article.id}
            title={displayTitle(article)}
            redirectTo="/saved"
          />
        </div>
        <ResultView page={article} as="h1" />
      </main>
      <ExportBar
        page={article}
        selection={selection}
        onSelectionChange={setSelection}
      />
    </div>
  );
}
