import type { Prisma } from '@prisma/client'

// Deletes the accounts and every row about them. The database cascades all of it but these two
// relations: a course request outlives its account by design, and an enrollment would block it.
export async function deleteStudents(tx: Prisma.TransactionClient, ids: string[]): Promise<number> {
  const requesters = ids.map((id) => `user:${id}`)
  await tx.courseRequest.deleteMany({ where: { OR: [{ userId: { in: ids } }, { requester: { in: requesters } }] } })
  await tx.enrollment.deleteMany({ where: { studentId: { in: ids } } })
  return (await tx.user.deleteMany({ where: { id: { in: ids } } })).count
}
