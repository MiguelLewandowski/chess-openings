-- AlterTable
ALTER TABLE "CoursePurchase" ADD COLUMN     "arrivalAskedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalFailedAt" TIMESTAMP(3),
ADD COLUMN     "arrivalSendingAt" TIMESTAMP(3),
ADD COLUMN     "arrivalToldAt" TIMESTAMP(3);
