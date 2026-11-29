// Friends' instance: subscribe a device to a group's push notifications.
import { prisma } from '@/lib/prisma'
import { pushPublicKey } from '@/lib/push'
import { randomId } from '@/lib/random'
import { baseProcedure, createTRPCRouter } from '@/trpc/init'
import { z } from 'zod'

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
})

export const pushRouter = createTRPCRouter({
  publicKey: baseProcedure.query(() => ({ publicKey: pushPublicKey() })),

  status: baseProcedure
    .input(
      z.object({ groupId: z.string().min(1), endpoint: z.string().max(2000) }),
    )
    .query(async ({ input }) => {
      const row = await prisma.pushSubscription.findUnique({
        where: {
          endpoint_groupId: {
            endpoint: input.endpoint,
            groupId: input.groupId,
          },
        },
        select: { id: true },
      })
      return { subscribed: !!row }
    }),

  subscribe: baseProcedure
    .input(
      z.object({
        groupId: z.string().min(1),
        participantId: z.string().nullable(),
        locale: z.string().max(20).nullable(),
        subscription: subscriptionSchema,
      }),
    )
    .mutation(async ({ input }) => {
      const group = await prisma.group.findUnique({
        where: { id: input.groupId },
        include: { participants: { select: { id: true } } },
      })
      if (!group) throw new Error('Invalid group ID')
      const participantId = group.participants.some(
        (p) => p.id === input.participantId,
      )
        ? input.participantId
        : null
      const { endpoint, keys } = input.subscription
      await prisma.pushSubscription.upsert({
        where: { endpoint_groupId: { endpoint, groupId: input.groupId } },
        create: {
          id: randomId(),
          groupId: input.groupId,
          participantId,
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          locale: input.locale,
        },
        update: {
          participantId,
          p256dh: keys.p256dh,
          auth: keys.auth,
          locale: input.locale,
        },
      })
      return { subscribed: true }
    }),

  unsubscribe: baseProcedure
    .input(
      z.object({ groupId: z.string().min(1), endpoint: z.string().max(2000) }),
    )
    .mutation(async ({ input }) => {
      await prisma.pushSubscription.deleteMany({
        where: { endpoint: input.endpoint, groupId: input.groupId },
      })
      return { subscribed: false }
    }),
})
