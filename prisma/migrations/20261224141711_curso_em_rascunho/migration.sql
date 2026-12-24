-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- AlterEnum
ALTER TYPE "AccessSource" ADD VALUE 'PREVIEW';

-- AlterTable: every course already there stays published.
ALTER TABLE "Opening" ADD COLUMN "status" "CourseStatus" NOT NULL DEFAULT 'PUBLISHED',
ADD COLUMN "previewKey" TEXT;
