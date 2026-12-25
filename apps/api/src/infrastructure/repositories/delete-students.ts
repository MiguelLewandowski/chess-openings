import type { Prisma } from '@prisma/client'

// Deletes the accounts and every row about them. The database cascades all of it but these: a course
// request outlives its account by design, an enrollment would block it, and a purchase keeps the
// order number (a refund may still come) without the buyer's e-mail.
export async function deleteStudents(tx: Prisma.TransactionClient, ids: string[]): Promise<number> {
  const users = await tx.user.findMany({ where: { id: { in: ids } }, select: { email: true } })
  await tx.courseSale.updateMany({
    where: { OR: [{ email: { in: users.map((user) => user.email), mode: 'insensitive' } }, { code: { accesses: { some: { userId: { in: ids } } } } }] },
    data: { email: null },
  })
  await tx.coursePurchase.updateMany({
    where: { OR: [{ email: { in: users.map((user) => user.email.toLowerCase()) } }, { userId: { in: ids } }] },
    data: { email: null },
  })
  const requesters = ids.map((id) => `user:${id}`)
  await tx.courseRequest.deleteMany({ where: { OR: [{ userId: { in: ids } }, { requester: { in: requesters } }] } })
  await tx.enrollment.deleteMany({ where: { studentId: { in: ids } } })
  return (await tx.user.deleteMany({ where: { id: { in: ids } } })).count
}
