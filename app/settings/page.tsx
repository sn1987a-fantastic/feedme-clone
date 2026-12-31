import { redirect } from 'next/navigation'

import { ProfileForm } from '@/components/profile-form'
import { createClient } from '@/lib/server'

export default async function SettingsPage() {
  const supabase = await createClient()

  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) {
    redirect('/auth/login?next=/settings')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('email, display_name')
    .eq('id', claims.claims.sub)
    .single()

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">설정</h1>
      <ProfileForm email={profile?.email ?? ''} displayName={profile?.display_name ?? ''} />
    </main>
  )
}
