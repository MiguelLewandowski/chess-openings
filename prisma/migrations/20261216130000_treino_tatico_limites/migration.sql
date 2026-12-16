-- Limites do treino tático (revisão do #107): a corrida do modo rápido passa a ser aberta e
-- fechada pela API (a tabela nunca foi ao ar com dados), o "servido em" de cada puzzle e o
-- histórico de tentativas protegido (RESTRICT em vez de CASCADE).
-- DropForeignKey
ALTER TABLE "PuzzleAttempt" DROP CONSTRAINT "PuzzleAttempt_puzzleId_fkey";

-- DropIndex
DROP INDEX "PuzzleRushRun_userId_attemptId_key";

-- AlterTable
ALTER TABLE "PuzzleRushRun" DROP COLUMN "attemptId",
DROP COLUMN "createdAt",
ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "puzzleIds" TEXT[],
ADD COLUMN     "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "score" DROP NOT NULL,
ALTER COLUMN "best" DROP NOT NULL,
ALTER COLUMN "newBest" DROP NOT NULL,
ALTER COLUMN "xpEarned" SET DEFAULT 0;

-- CreateTable
CREATE TABLE "PuzzleServe" (
    "userId" TEXT NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "servedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PuzzleServe_pkey" PRIMARY KEY ("userId","puzzleId")
);

-- CreateIndex
CREATE INDEX "PuzzleRushRun_userId_finishedAt_idx" ON "PuzzleRushRun"("userId", "finishedAt");

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleServe" ADD CONSTRAINT "PuzzleServe_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleServe" ADD CONSTRAINT "PuzzleServe_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
