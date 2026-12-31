'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/client'

export function ProfileForm({ email, displayName }: { email: string; displayName: string }) {
  const [name, setName] = useState(displayName)
  const [message, setMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const router = useRouter()

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setMessage(null)
    const supabase = createClient()
    const { data: userData } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('profiles')
      .update({ display_name: name })
      .eq('id', userData.user?.id ?? '')
      .select('id')
    setMessage(error ? error.message : data?.length ? '저장했습니다.' : '저장하지 못했습니다.')
    setIsSaving(false)
    router.refresh()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">이메일</Label>
        <Input id="email" type="email" value={email} readOnly disabled />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="display-name">표시 이름</Label>
        <Input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
        />
      </div>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <Button type="submit" disabled={isSaving}>
        {isSaving ? '저장 중...' : '저장'}
      </Button>
    </form>
  )
}
