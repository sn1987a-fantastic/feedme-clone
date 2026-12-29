import { Defuddle } from "defuddle/node";

import { ConvertError } from "@/lib/errors";
import { isHttpUrl } from "@/lib/http-url";
import { fetchPage as defaultFetchPage } from "@/lib/fetch-page";

export interface ConvertedPage {
  title: string;
  author: string;
  site: string;
  source: string;
  markdown: string;
}

export interface ConvertDeps {
  fetchPage?: typeof defaultFetchPage;
}

export async function convertUrl(
  url: string,
  deps: ConvertDeps = {},
): Promise<ConvertedPage> {
  const fetchPage = deps.fetchPage ?? defaultFetchPage;
  const source = url.trim();
  if (!isHttpUrl(source)) throw new ConvertError("invalid_url");

  const { html, finalUrl } = await fetchPage(source);

  let result;
  try {
    result = await Defuddle(html, finalUrl, {
      markdown: true,
      // 추출기가 제3자 API를 부르지 않게 한다. 서버가 가져오는 곳은 사용자가 준 URL뿐이다.
      useAsync: false,
      fetch: () => Promise.reject(new Error("external fetch disabled")),
    });
  } catch {
    throw new ConvertError("extraction_failed");
  }

  const markdown = result.content.trim();
  if (!markdown) throw new ConvertError("extraction_failed");

  return {
    title: result.title.trim(),
    author: result.author.trim(),
    site: result.site.trim(),
    source,
    markdown,
  };
}
