// @vitest-environment node
import { describe, expect, test } from "vitest";

import { isBlockedAddress } from "@/lib/url-safety";

describe("isBlockedAddress", () => {
  test.each([
    ["루프백", "127.0.0.1"],
    ["루프백 대역 전체", "127.255.255.254"],
    ["0.0.0.0", "0.0.0.0"],
    ["사설 10.x", "10.0.0.5"],
    ["사설 172.16-31", "172.16.0.1"],
    ["사설 172.31", "172.31.255.255"],
    ["사설 192.168", "192.168.1.1"],
    ["링크로컬(클라우드 메타데이터)", "169.254.169.254"],
    ["CGNAT 100.64", "100.64.0.1"],
    ["IPv6 루프백", "::1"],
    ["IPv6 미지정", "::"],
    ["IPv6 ULA", "fd12:3456::1"],
    ["IPv6 링크로컬", "fe80::1"],
    ["IPv4 매핑 루프백", "::ffff:127.0.0.1"],
    ["IPv4 매핑 루프백(16진 표기)", "::ffff:7f00:1"],
    ["IPv4 매핑 사설", "::ffff:10.0.0.1"],
    ["NAT64로 감싼 루프백", "64:ff9b::7f00:1"],
  ])("%s(%s)는 막는다", (_name, ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  test.each([
    ["공인 IPv4", "93.184.216.34"],
    ["172.15는 사설이 아니다", "172.15.0.1"],
    ["172.32는 사설이 아니다", "172.32.0.1"],
    ["공인 IPv6", "2606:4700:4700::1111"],
    ["IPv4 매핑 공인", "::ffff:5db8:d822"],
  ])("%s(%s)는 허용한다", (_name, ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });

  test("IP 형식이 아닌 문자열은 막는다", () => {
    expect(isBlockedAddress("not-an-ip")).toBe(true);
  });
});
