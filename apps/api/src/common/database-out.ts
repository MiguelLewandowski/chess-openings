import { Prisma } from '@prisma/client'

// The database is out of reach or has no connection to spare: cannot connect, timed out, connection
// closed, too many connections, no free connection in the pool, no transaction started in time.
const DATABASE_BUSY_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2028', 'P2037'])

export function isDatabaseOut(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError && DATABASE_BUSY_CODES.has(error.code))
  )
}
