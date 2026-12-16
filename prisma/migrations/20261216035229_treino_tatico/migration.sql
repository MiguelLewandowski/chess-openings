-- Puzzle: o modelo existia vazio (o importador antigo foi removido). Temas e aberturas passam de
-- texto separado por espaço a lista; a conversão preserva qualquer linha que exista.
ALTER TABLE "Puzzle" ADD COLUMN     "nbPlays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "popularity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ratingDeviation" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "seed" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "openingTags" SET DATA TYPE TEXT[] USING COALESCE(string_to_array(NULLIF("openingTags", ''), ' '), ARRAY[]::TEXT[]),
ALTER COLUMN "themes" SET DATA TYPE TEXT[] USING COALESCE(string_to_array(NULLIF("themes", ''), ' '), ARRAY[]::TEXT[]);

-- CreateTable
CREATE TABLE "PuzzleProfile" (
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "ratedAttempts" INTEGER NOT NULL DEFAULT 0,
    "rushBest" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PuzzleProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PuzzleAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "rated" BOOLEAN NOT NULL,
    "ratingBefore" INTEGER NOT NULL,
    "ratingAfter" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "comboBonus" INTEGER NOT NULL DEFAULT 0,
    "solvedInARow" INTEGER NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PuzzleAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzleRushRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "best" INTEGER NOT NULL,
    "newBest" BOOLEAN NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PuzzleRushRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PuzzleAttempt_userId_createdAt_idx" ON "PuzzleAttempt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_userId_puzzleId_idx" ON "PuzzleAttempt"("userId", "puzzleId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleAttempt_userId_attemptId_key" ON "PuzzleAttempt"("userId", "attemptId");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleRushRun_userId_attemptId_key" ON "PuzzleRushRun"("userId", "attemptId");

-- CreateIndex
CREATE INDEX "Puzzle_seed_idx" ON "Puzzle"("seed");

-- CreateIndex
CREATE INDEX "Puzzle_rating_idx" ON "Puzzle"("rating");

-- CreateIndex
CREATE INDEX "Puzzle_themes_idx" ON "Puzzle" USING GIN ("themes");

-- CreateIndex
CREATE INDEX "Puzzle_openingTags_idx" ON "Puzzle" USING GIN ("openingTags");

-- AddForeignKey
ALTER TABLE "PuzzleProfile" ADD CONSTRAINT "PuzzleProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleRushRun" ADD CONSTRAINT "PuzzleRushRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
