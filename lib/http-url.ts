/** `http://` 또는 `https://`로 시작하고 URL로 해석되는 입력인지 본다. 서버와 화면이 같은 기준을 쓴다. */
export function isHttpUrl(value: string): boolean {
  const text = value.trim();
  if (!/^https?:\/\/\S+$/i.test(text)) return false;
  try {
    return new URL(text).hostname !== "";
  } catch {
    return false;
  }
}
