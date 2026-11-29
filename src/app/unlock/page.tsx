import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { safeNext } from '@/lib/site-gate'
import { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export const metadata: Metadata = { title: 'Password', robots: 'noindex' }

export default async function UnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams
  const t = await getTranslations('Unlock')
  return (
    <main className="flex-1 max-w-sm w-full mx-auto px-4 py-16 flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="text-muted-foreground">{t('description')}</p>
      <form method="post" action="/api/unlock" className="flex flex-col gap-3">
        <input type="hidden" name="next" value={safeNext(next)} />
        <Input
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={t('placeholder')}
          autoFocus
          required
        />
        {error && <p className="text-sm text-destructive">{t('wrong')}</p>}
        <Button type="submit">{t('submit')}</Button>
      </form>
    </main>
  )
}
