import Link from "next/link";

import { DeleteButton } from "@/components/saved/delete-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  displayTitle,
  formatSavedDate,
  type SavedListItem,
} from "@/lib/saved-articles";

/** 받은 순서 그대로 보여 준다. 최신순 정렬은 읽는 쪽이 정한다. */
export function SavedList({ articles }: { articles: SavedListItem[] }) {
  if (articles.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>저장한 글이 없습니다</EmptyTitle>
          <EmptyDescription>
            변환한 글에서 저장을 누르면 여기에 모입니다.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={<Link href="/" />}>글 변환하러 가기</Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {articles.map((article) => {
        const title = displayTitle(article);
        const meta = [article.site.trim(), formatSavedDate(article.savedAt)]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={article.id}>
            <Card
              size="sm"
              className="flex-row items-center justify-between gap-3 px-4"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <Link
                  href={`/saved/${article.id}`}
                  className="font-medium break-words underline-offset-4 hover:underline"
                >
                  {title}
                </Link>
                <p className="text-[13px] break-all text-muted-foreground">
                  {meta}
                </p>
              </div>
              <DeleteButton id={article.id} title={title} />
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
