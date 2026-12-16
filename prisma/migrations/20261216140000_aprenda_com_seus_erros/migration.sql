-- CreateTable
CREATE TABLE "GameMistake" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "gameUrl" TEXT,
    "ply" INTEGER NOT NULL,
    "fen" TEXT NOT NULL,
    "playedMove" TEXT NOT NULL,
    "playedSan" TEXT NOT NULL,
    "bestMove" TEXT NOT NULL,
    "bestSan" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "piece" TEXT,
    "easinessFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "interval" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "nextReview" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "servedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameMistake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameMistakeAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "mistakeId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "quality" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameMistakeAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GameMistake_userId_nextReview_idx" ON "GameMistake"("userId", "nextReview");

-- CreateIndex
CREATE UNIQUE INDEX "GameMistake_userId_platform_gameId_ply_key" ON "GameMistake"("userId", "platform", "gameId", "ply");

-- CreateIndex
CREATE INDEX "GameMistakeAttempt_userId_createdAt_idx" ON "GameMistakeAttempt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GameMistakeAttempt_userId_attemptId_key" ON "GameMistakeAttempt"("userId", "attemptId");

-- AddForeignKey
ALTER TABLE "GameMistake" ADD CONSTRAINT "GameMistake_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameMistakeAttempt" ADD CONSTRAINT "GameMistakeAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameMistakeAttempt" ADD CONSTRAINT "GameMistakeAttempt_mistakeId_fkey" FOREIGN KEY ("mistakeId") REFERENCES "GameMistake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
