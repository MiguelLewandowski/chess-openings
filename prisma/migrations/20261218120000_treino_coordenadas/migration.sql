-- CreateTable
CREATE TABLE "CoordinateRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "bestCombo" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoordinateRound_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoordinateRound_userId_createdAt_idx" ON "CoordinateRound"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoordinateRound_userId_roundId_key" ON "CoordinateRound"("userId", "roundId");

-- AddForeignKey
ALTER TABLE "CoordinateRound" ADD CONSTRAINT "CoordinateRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
