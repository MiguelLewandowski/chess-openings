-- CreateEnum
CREATE TYPE "RatingBandSource" AS ENUM ('CHOSEN', 'GAMES');

-- CreateEnum
CREATE TYPE "RepertoireMoveSource" AS ENUM ('SUGGESTED', 'OWN', 'GAMES');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "ratingBand" "RatingBand",
ADD COLUMN     "ratingBandSource" "RatingBandSource";

-- CreateTable
CREATE TABLE "RepertoireMove" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "positionKey" TEXT NOT NULL,
    "nextKey" TEXT NOT NULL,
    "line" TEXT NOT NULL,
    "san" TEXT NOT NULL,
    "source" "RepertoireMoveSource" NOT NULL,
    "chosenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "easinessFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "interval" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "nextReview" TIMESTAMP(3) NOT NULL,
    "servedAt" TIMESTAMP(3),

    CONSTRAINT "RepertoireMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepertoireAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "moveId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "quality" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepertoireAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RepertoireMove_userId_nextReview_idx" ON "RepertoireMove"("userId", "nextReview");

-- CreateIndex
CREATE UNIQUE INDEX "RepertoireMove_userId_color_positionKey_key" ON "RepertoireMove"("userId", "color", "positionKey");

-- CreateIndex
CREATE INDEX "RepertoireAttempt_userId_createdAt_idx" ON "RepertoireAttempt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RepertoireAttempt_userId_attemptId_key" ON "RepertoireAttempt"("userId", "attemptId");

-- AddForeignKey
ALTER TABLE "RepertoireMove" ADD CONSTRAINT "RepertoireMove_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireAttempt" ADD CONSTRAINT "RepertoireAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireAttempt" ADD CONSTRAINT "RepertoireAttempt_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "RepertoireMove"("id") ON DELETE CASCADE ON UPDATE CASCADE;

