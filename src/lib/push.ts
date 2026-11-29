// Friends' instance: Web Push notifications for expense changes.
// Enabled only when VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set.
import { ActivityType } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'

export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null
}

// web-push is ESM-only and loaded lazily, so this module also loads in tests.
let webpushPromise: Promise<typeof import('web-push')> | null = null

// VAPID needs an https: or mailto: contact; a local http BASE_URL is not one.
function vapidSubject(): string {
  for (const candidate of [process.env.VAPID_SUBJECT, process.env.BASE_URL]) {
    if (candidate && /^(https:|mailto:)/.test(candidate)) return candidate
  }
  return 'https://spliit-friends.vercel.app'
}

function getWebPush() {
  webpushPromise ??= import('web-push')
    .then((webpush) => {
      webpush.setVapidDetails(
        vapidSubject(),
        process.env.VAPID_PUBLIC_KEY!,
        process.env.VAPID_PRIVATE_KEY!,
      )
      return webpush
    })
    .catch((error) => {
      webpushPromise = null // try again next time
      throw error
    })
  return webpushPromise
}

function pushEnabled(): boolean {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

type Lang = 'en' | 'es' | 'zh'
const TEXT: Record<
  Lang,
  Record<'CREATE_EXPENSE' | 'UPDATE_EXPENSE' | 'DELETE_EXPENSE', string> & {
    someone: string
  }
> = {
  en: {
    CREATE_EXPENSE: '{who} added “{title}”',
    UPDATE_EXPENSE: '{who} edited “{title}”',
    DELETE_EXPENSE: '{who} deleted “{title}”',
    someone: 'Someone',
  },
  es: {
    CREATE_EXPENSE: '{who} añadió «{title}»',
    UPDATE_EXPENSE: '{who} editó «{title}»',
    DELETE_EXPENSE: '{who} borró «{title}»',
    someone: 'Alguien',
  },
  zh: {
    CREATE_EXPENSE: '{who} 添加了“{title}”',
    UPDATE_EXPENSE: '{who} 修改了“{title}”',
    DELETE_EXPENSE: '{who} 删除了“{title}”',
    someone: '有人',
  },
}

function langOf(locale: string | null): Lang {
  if (locale?.startsWith('es')) return 'es'
  if (locale?.startsWith('zh')) return 'zh'
  return 'en'
}

function formatAmount(
  cents: number,
  currencyCode: string | null,
  symbol: string,
  lang: Lang,
) {
  const value = cents / 100
  if (currencyCode) {
    try {
      return new Intl.NumberFormat(
        lang === 'zh' ? 'zh-CN' : lang === 'es' ? 'es-ES' : 'en-GB',
        {
          style: 'currency',
          currency: currencyCode,
        },
      ).format(value)
    } catch {}
  }
  return `${symbol}${value.toFixed(2)}`
}

/**
 * Tell every subscribed device of the group about an expense change, except
 * devices of the person who made it. Runs after the response is sent.
 */
export function notifyExpenseChange(
  groupId: string,
  activityType: ActivityType,
  actorParticipantId: string | undefined,
  title: string,
  amountCents?: number,
) {
  if (
    activityType !== ActivityType.CREATE_EXPENSE &&
    activityType !== ActivityType.UPDATE_EXPENSE &&
    activityType !== ActivityType.DELETE_EXPENSE
  )
    return
  if (!pushEnabled()) return

  const task = async () => {
    const webpush = await getWebPush()
    const [group, subs] = await Promise.all([
      prisma.group.findUnique({
        where: { id: groupId },
        include: { participants: true },
      }),
      prisma.pushSubscription.findMany({ where: { groupId } }),
    ])
    if (!group) return
    const actor = group.participants.find((p) => p.id === actorParticipantId)
    const targets = subs.filter(
      (s) => !actorParticipantId || s.participantId !== actorParticipantId,
    )
    await Promise.allSettled(
      targets.map(async (s) => {
        const lang = langOf(s.locale)
        const text = TEXT[lang]
        let body = text[activityType as keyof typeof text]
          .replace('{who}', actor?.name ?? text.someone)
          .replace('{title}', title)
        if (amountCents !== undefined)
          body += ` · ${formatAmount(Math.abs(amountCents), group.currencyCode, group.currency, lang)}`
        const payload = JSON.stringify({
          title: group.name,
          body,
          url: `/groups/${groupId}/expenses`,
          tag: `${groupId}-${Date.now()}`,
        })
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 24 * 60 * 60, urgency: 'normal' },
          )
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode
          if (status === 404 || status === 410) {
            // The browser dropped this subscription; forget it.
            await prisma.pushSubscription
              .delete({ where: { id: s.id } })
              .catch(() => {})
          } else {
            console.error('push failed', status ?? (error as Error).message)
          }
        }
      }),
    )
  }

  // Imported lazily so this module also loads outside Next.js (tests, scripts).
  void import('next/server')
    .then(({ after }) => after(task))
    .catch(() => task())
    .catch((e) => console.error('push failed', e))
}
