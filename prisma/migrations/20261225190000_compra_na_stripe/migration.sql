-- AlterEnum
ALTER TYPE "SalesPlatform" ADD VALUE 'STRIPE';

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('USD');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('COUNTRY', 'REPEATED', 'PRESALE', 'BY_HAND');

-- CreateEnum
CREATE TYPE "ReturnState" AS ENUM ('ASKED', 'PENDING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "CoursePrice" (
    "course" TEXT NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'USD',
    "amount" INTEGER NOT NULL,
    "presaleAmount" INTEGER,
    "presaleEndsOn" TEXT,
    "arrivesOn" TEXT,
    "calledOffAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoursePrice_pkey" PRIMARY KEY ("course")
);

-- CreateTable
CREATE TABLE "CoursePurchase" (
    "paymentId" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT,
    "language" "Language" NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "country" TEXT,
    "presale" BOOLEAN NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "disputed" BOOLEAN NOT NULL DEFAULT false,
    "returnReason" "ReturnReason",
    "returnState" "ReturnState",
    "returnProblem" TEXT,
    "returnAttempts" INTEGER NOT NULL DEFAULT 0,
    "returnTriedAt" TIMESTAMP(3),
    "returnToldAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoursePurchase_pkey" PRIMARY KEY ("paymentId")
);

-- CreateIndex
CREATE INDEX "CoursePurchase_course_idx" ON "CoursePurchase"("course");

-- CreateIndex
CREATE INDEX "CoursePurchase_returnState_idx" ON "CoursePurchase"("returnState");

-- CreateIndex
CREATE INDEX "CoursePurchase_userId_idx" ON "CoursePurchase"("userId");

-- AddForeignKey
ALTER TABLE "CoursePurchase" ADD CONSTRAINT "CoursePurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
