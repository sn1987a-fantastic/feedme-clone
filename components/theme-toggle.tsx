"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

const root = () => document.documentElement;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(root(), { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** 첫 방문에는 시스템 설정을 따르고(layout의 인라인 스크립트), 바꾼 값은 브라우저에 기억한다. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribe,
    () => root().classList.contains("dark"),
    () => false,
  );

  function toggle() {
    const next = !dark;
    root().classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // 저장소가 막혀 있으면 이번 방문에만 적용한다.
    }
  }

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="다크모드 전환"
      title="다크모드 전환"
      onClick={toggle}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
