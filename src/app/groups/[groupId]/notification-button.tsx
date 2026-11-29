'use client'

// Friends' instance: turn push notifications for this group on or off on
// this device.
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { trpc } from '@/trpc/client'
import { Bell, BellOff, BellRing } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useState } from 'react'

type State =
  'loading' | 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'busy'

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

async function getRegistration() {
  const existing = await navigator.serviceWorker.getRegistration()
  if (!existing) await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

function activeParticipant(groupId: string): string | null {
  const id = localStorage.getItem(`${groupId}-activeUser`)
  return id && id !== 'None' ? id : null
}

export function NotificationButton({ groupId }: { groupId: string }) {
  const t = useTranslations('Notifications')
  const locale = useLocale()
  const utils = trpc.useUtils()
  const { data: keyData } = trpc.push.publicKey.useQuery()
  const subscribe = trpc.push.subscribe.useMutation()
  const unsubscribe = trpc.push.unsubscribe.useMutation()
  const [state, setState] = useState<State>('loading')
  const [error, setError] = useState(false)

  const refresh = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setState(isIos() && !isStandalone() ? 'needs-install' : 'unsupported')
      return
    }
    if (Notification.permission === 'denied') return setState('denied')
    const registration = await navigator.serviceWorker.getRegistration()
    const sub = await registration?.pushManager.getSubscription()
    if (!sub) return setState('off')
    const { subscribed } = await utils.push.status.fetch({
      groupId,
      endpoint: sub.endpoint,
    })
    if (subscribed) {
      // Keep "who am I" and the language up to date.
      const json = sub.toJSON()
      subscribe.mutate({
        groupId,
        participantId: activeParticipant(groupId),
        locale,
        subscription: {
          endpoint: sub.endpoint,
          keys: json.keys as { p256dh: string; auth: string },
        },
      })
    }
    setState(subscribed ? 'on' : 'off')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, locale])

  useEffect(() => {
    refresh().catch(() => setState('unsupported'))
  }, [refresh])

  if (!keyData?.publicKey || state === 'loading') return null

  const turnOn = async () => {
    setError(false)
    setState('busy')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off')
        return
      }
      const registration = await getRegistration()
      const sub =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey!),
        }))
      const json = sub.toJSON()
      await subscribe.mutateAsync({
        groupId,
        participantId: activeParticipant(groupId),
        locale,
        subscription: {
          endpoint: sub.endpoint,
          keys: json.keys as { p256dh: string; auth: string },
        },
      })
      setState('on')
    } catch (e) {
      console.error(e)
      setError(true)
      setState('off')
    }
  }

  const turnOff = async () => {
    setError(false)
    setState('busy')
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const sub = await registration?.pushManager.getSubscription()
      if (sub)
        await unsubscribe.mutateAsync({ groupId, endpoint: sub.endpoint })
      // The browser subscription stays: other groups on this device may use it.
      setState('off')
    } catch (e) {
      console.error(e)
      setError(true)
      setState('on')
    }
  }

  const Icon =
    state === 'on'
      ? BellRing
      : state === 'off' || state === 'busy'
        ? Bell
        : BellOff

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          title={t('title')}
          size="icon"
          variant={state === 'on' ? 'default' : 'secondary'}
          className="flex-shrink-0"
        >
          <Icon className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="[&_p]:text-sm flex flex-col gap-3">
        <p className="font-semibold">{t('title')}</p>
        {state === 'needs-install' && <p>{t('needsInstall')}</p>}
        {state === 'unsupported' && <p>{t('unsupported')}</p>}
        {state === 'denied' && <p>{t('denied')}</p>}
        {(state === 'off' || state === 'on' || state === 'busy') && (
          <>
            <p>{state === 'on' ? t('onDescription') : t('offDescription')}</p>
            {!activeParticipant(groupId) && <p>{t('pickYourself')}</p>}
            <Button
              disabled={state === 'busy'}
              variant={state === 'on' ? 'secondary' : 'default'}
              onClick={state === 'on' ? turnOff : turnOn}
            >
              {state === 'on' ? t('turnOff') : t('turnOn')}
            </Button>
          </>
        )}
        {error && <p className="text-destructive">{t('error')}</p>}
      </PopoverContent>
    </Popover>
  )
}
