-- AlterEnum
ALTER TYPE "ProductEventType" ADD VALUE 'DEMO_DONE';
ALTER TYPE "ProductEventType" ADD VALUE 'DIAGNOSIS_READY';

-- AlterTable
ALTER TABLE "ProductEvent" ADD COLUMN     "source" TEXT;
