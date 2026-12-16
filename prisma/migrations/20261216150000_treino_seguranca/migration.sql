-- CreateTable
CREATE TABLE "SafetyCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "easinessFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "interval" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "nextReview" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "servedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "quality" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "squares" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SafetyCard_userId_nextReview_idx" ON "SafetyCard"("userId", "nextReview");

-- CreateIndex
CREATE UNIQUE INDEX "SafetyCard_userId_puzzleId_kind_key" ON "SafetyCard"("userId", "puzzleId", "kind");

-- CreateIndex
CREATE INDEX "SafetyAttempt_userId_createdAt_idx" ON "SafetyAttempt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SafetyAttempt_userId_attemptId_key" ON "SafetyAttempt"("userId", "attemptId");

-- AddForeignKey
ALTER TABLE "SafetyCard" ADD CONSTRAINT "SafetyCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyCard" ADD CONSTRAINT "SafetyCard_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAttempt" ADD CONSTRAINT "SafetyAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAttempt" ADD CONSTRAINT "SafetyAttempt_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "SafetyCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
