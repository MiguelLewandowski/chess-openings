-- CreateEnum
CREATE TYPE "SaleAlert" AS ENUM ('UNLINKED', 'NO_EMAIL', 'MAIL_NOT_SENT');

-- AlterTable
ALTER TABLE "CourseSale" ADD COLUMN     "alerted" "SaleAlert"[] DEFAULT ARRAY[]::"SaleAlert"[],
ADD COLUMN     "sendingAt" TIMESTAMP(3);
