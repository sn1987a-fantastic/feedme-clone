import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";

import { ConvertError } from "@/lib/errors";
import { isBlockedAddress as defaultIsBlocked } from "@/lib/url-safety";

export interface FetchPageOptions {
  /** 리다이렉트를 포함한 전체 제한 시간. 기본 10초. */
  timeoutMs?: number;
  /** 압축을 푼 뒤의 응답 크기 상한. 기본 5MB. */
  maxBytes?: number;
  maxRedirects?: number;
  /** 테스트에서 DNS 결과를 바꿔 끼우는 용도. */
  lookup?: LookupFunction;
  /** 테스트에서 로컬 서버를 허용하는 용도. 기본은 사설·로컬 주소를 모두 막는다. */
  isBlockedAddress?: (ip: string) => boolean;
}

export interface FetchedPage {
  html: string;
  finalUrl: string;
}

const DEFAULTS = {
  timeoutMs: 10_000,
  maxBytes: 5 * 1024 * 1024,
  maxRedirects: 5,
};

const unreachable = (message: string) => new ConvertError("unreachable", message);

export async function fetchPage(
  url: string,
  options: FetchPageOptions = {},
): Promise<FetchedPage> {
  const timeoutMs = options.timeoutMs ?? DEFAULTS.timeoutMs;
  const maxBytes = options.maxBytes ?? DEFAULTS.maxBytes;
  const maxRedirects = options.maxRedirects ?? DEFAULTS.maxRedirects;
  const isBlocked = options.isBlockedAddress ?? defaultIsBlocked;
  const baseLookup = options.lookup ?? (dnsLookup as unknown as LookupFunction);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let current = parseHttpUrl(url);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const response = await request(current, {
        signal: controller.signal,
        lookup: guardedLookup(baseLookup, isBlocked),
        isBlocked,
      });
      const status = response.statusCode ?? 0;

      if (status >= 300 && status < 400 && response.headers.location) {
        response.resume();
        current = parseHttpUrl(
          new URL(response.headers.location, current).toString(),
          "unreachable",
        );
        continue;
      }
      if (status < 200 || status >= 300) {
        response.resume();
        throw unreachable(`HTTP ${status}`);
      }

      const contentType = String(response.headers["content-type"] ?? "");
      if (contentType && !/\b(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
        response.resume();
        throw new ConvertError("extraction_failed", `not html: ${contentType}`);
      }

      const body = await readBody(response, maxBytes);
      return { html: decode(body, contentType), finalUrl: current.toString() };
    }
    throw unreachable("too many redirects");
  } catch (error) {
    if (error instanceof ConvertError) throw error;
    throw unreachable(error instanceof Error ? error.message : "fetch failed");
  } finally {
    clearTimeout(timer);
  }
}

function parseHttpUrl(
  value: string,
  failure: "invalid_url" | "unreachable" = "invalid_url",
): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ConvertError(failure);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ConvertError(failure);
  }
  return parsed;
}

/** 연결 직전에 해석된 모든 주소를 검사한다. 검사한 주소로 그대로 연결하므로 재바인딩이 끼어들 틈이 없다. */
function guardedLookup(
  baseLookup: LookupFunction,
  isBlocked: (ip: string) => boolean,
): LookupFunction {
  return (hostname, lookupOptions, callback) => {
    baseLookup(
      hostname,
      { ...lookupOptions, all: true },
      (error: NodeJS.ErrnoException | null, addresses: unknown) => {
        if (error) return callback(error, "", 4);
        const list = addresses as { address: string; family: number }[];
        if (list.length === 0 || list.some((entry) => isBlocked(entry.address))) {
          return callback(new Error("blocked address") as NodeJS.ErrnoException, "", 4);
        }
        if (lookupOptions.all) {
          return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
        }
        callback(null, list[0].address, list[0].family);
      },
    );
  };
}

function request(
  target: URL,
  ctx: {
    signal: AbortSignal;
    lookup: LookupFunction;
    isBlocked: (ip: string) => boolean;
  },
): Promise<http.IncomingMessage> {
  const host = target.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && ctx.isBlocked(host)) {
    return Promise.reject(unreachable("blocked address"));
  }
  const client = target.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.request(
      target,
      {
        method: "GET",
        agent: false,
        lookup: ctx.lookup,
        signal: ctx.signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; UrlToMarkdown/1.0)",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-language": "ko,en;q=0.8",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

async function readBody(
  response: http.IncomingMessage,
  maxBytes: number,
): Promise<Buffer> {
  const encoding = String(response.headers["content-encoding"] ?? "").toLowerCase();
  const decompressor =
    encoding === "gzip" || encoding === "x-gzip"
      ? zlib.createGunzip()
      : encoding === "deflate"
        ? zlib.createInflate()
        : encoding === "br"
          ? zlib.createBrotliDecompress()
          : null;
  // pipeline은 중간에 요청이 끊기면 압축 해제 스트림도 함께 오류로 끝낸다.
  const stream: Readable = decompressor
    ? pipeline(response, decompressor, () => {})
    : response;

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) {
      response.destroy();
      throw unreachable("response too large");
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function decode(body: Buffer, contentType: string): string {
  const label =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    body
      .subarray(0, 4096)
      .toString("latin1")
      .match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}
