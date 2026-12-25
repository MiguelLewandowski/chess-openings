-- CreateEnum
CREATE TYPE "RatingBand" AS ENUM ('UP_TO_1000', 'FROM_1000', 'FROM_1400', 'FROM_1800');

-- CreateTable
CREATE TABLE "PositionFrequency" (
    "key" TEXT NOT NULL,
    "band" "RatingBand" NOT NULL,
    "games" BIGINT NOT NULL,
    "cost" DOUBLE PRECISION,
    "moves" JSONB NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PositionFrequency_pkey" PRIMARY KEY ("key","band")
);

-- CreateTable
CREATE TABLE "PositionAnswer" (
    "key" TEXT NOT NULL,
    "san" TEXT NOT NULL,
    "loss" DOUBLE PRECISION NOT NULL,
    "reply" TEXT,
    "facts" JSONB NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PositionAnswer_pkey" PRIMARY KEY ("key","san")
);

-- CreateIndex
CREATE INDEX "PositionFrequency_band_idx" ON "PositionFrequency"("band");

