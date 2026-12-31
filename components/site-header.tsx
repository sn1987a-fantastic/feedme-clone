import Link from 'next/link'

import { LogoutButton } from '@/components/logout-button'
import { createClient } from '@/lib/server'

export async function SiteHeader() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims)

  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link href="/" className="font-semibold">
        feedme-clone
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        {signedIn ? (
          <>
            <Link href="/saved" className="underline-offset-4 hover:underline">
              저장한 글
            </Link>
            <Link href="/settings" className="underline-offset-4 hover:underline">
              설정
            </Link>
            <LogoutButton />
          </>
        ) : (
          <Link href="/auth/login" className="underline-offset-4 hover:underline">
            로그인
          </Link>
        )}
      </nav>
    </header>
  )
}
