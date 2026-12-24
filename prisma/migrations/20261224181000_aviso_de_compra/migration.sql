-- CreateEnum
CREATE TYPE "SalesPlatform" AS ENUM ('HOTMART', 'KIWIFY');

-- CreateEnum
CREATE TYPE "SaleStatus" AS ENUM ('APPROVED', 'REVERSED');

-- AlterTable
ALTER TABLE "AccessCode" ALTER COLUMN "createdById" DROP NOT NULL;

-- CreateTable
CREATE TABLE "CourseProduct" (
    "platform" "SalesPlatform" NOT NULL,
    "productId" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseProduct_pkey" PRIMARY KEY ("platform","productId")
);

-- CreateTable
CREATE TABLE "CourseSale" (
    "platform" "SalesPlatform" NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "status" "SaleStatus" NOT NULL,
    "course" TEXT,
    "email" TEXT,
    "emailedAt" TIMESTAMP(3),
    "codeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseSale_pkey" PRIMARY KEY ("platform","orderId","productId")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourseSale_codeId_key" ON "CourseSale"("codeId");

-- CreateIndex
CREATE INDEX "CourseSale_course_idx" ON "CourseSale"("course");

-- AddForeignKey
ALTER TABLE "CourseSale" ADD CONSTRAINT "CourseSale_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "AccessCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

