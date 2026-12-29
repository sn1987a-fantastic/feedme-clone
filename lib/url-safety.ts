import { isIP } from "node:net";

/**
 * 서버가 가져오면 안 되는 주소인지 판별한다. 공인 주소만 통과한다.
 * IP 형식이 아닌 입력은 판별할 수 없으므로 막는다.
 */
export function isBlockedAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isBlockedIPv4(parseIPv4(ip));
  if (version === 6) return isBlockedIPv6(parseIPv6(ip));
  return true;
}

function parseIPv4(ip: string): number[] {
  return ip.split(".").map(Number);
}

function isBlockedIPv4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // 0.0.0.0/8
    a === 10 || // 사설
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    a === 127 || // 루프백
    (a === 169 && b === 254) || // 링크로컬, 클라우드 메타데이터
    (a === 172 && b >= 16 && b <= 31) || // 사설
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF 예약, 문서용
    (a === 192 && b === 168) || // 사설
    (a === 198 && (b === 18 || b === 19)) || // 벤치마크
    (a === 198 && b === 51 && c === 100) || // 문서용
    (a === 203 && b === 0 && c === 113) || // 문서용
    a >= 224 // 멀티캐스트, 예약, 브로드캐스트
  );
}

/** IPv6 주소를 16비트 8개로 푼다. 끝의 점 표기 IPv4도 처리한다. */
function parseIPv6(ip: string): number[] {
  let text = ip.split("%")[0].toLowerCase();
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const [a, b, c, d] = parseIPv4(dotted[1]);
    text =
      text.slice(0, -dotted[1].length) +
      ((a << 8) | b).toString(16) +
      ":" +
      ((c << 8) | d).toString(16);
  }
  const [head, tail] = text.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail === undefined ? [] : tail ? tail.split(":") : [];
  const fill =
    tail === undefined ? 0 : 8 - headParts.length - tailParts.length;
  return [...headParts, ...Array(fill).fill("0"), ...tailParts].map((part) =>
    parseInt(part, 16),
  );
}

function embeddedIPv4(hi: number, lo: number): number[] {
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];
}

function isBlockedIPv6(g: number[]): boolean {
  const firstFiveZero = g.slice(0, 5).every((x) => x === 0);
  if (firstFiveZero && g[5] === 0xffff) {
    return isBlockedIPv4(embeddedIPv4(g[6], g[7])); // IPv4 매핑
  }
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::, ::1, IPv4 호환
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isBlockedIPv4(embeddedIPv4(g[6], g[7])); // NAT64
  }
  if (g[0] === 0x2002) return isBlockedIPv4(embeddedIPv4(g[1], g[2])); // 6to4
  return (
    (g[0] & 0xfe00) === 0xfc00 || // ULA
    (g[0] & 0xffc0) === 0xfe80 || // 링크로컬
    (g[0] & 0xffc0) === 0xfec0 || // 사이트로컬
    (g[0] & 0xff00) === 0xff00 || // 멀티캐스트
    (g[0] === 0x2001 && g[1] === 0) || // Teredo
    (g[0] === 0x2001 && g[1] === 0x0db8) || // 문서용
    (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) // 폐기용
  );
}
