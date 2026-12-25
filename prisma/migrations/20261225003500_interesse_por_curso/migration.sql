-- AlterEnum
ALTER TYPE "ProductEventType" ADD VALUE 'COURSE_VIEW';
ALTER TYPE "ProductEventType" ADD VALUE 'BUY_CLICK';

-- AlterTable
ALTER TABLE "ProductEvent" ADD COLUMN     "course" TEXT,
ADD COLUMN     "place" TEXT;
