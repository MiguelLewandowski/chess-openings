-- AlterTable
ALTER TABLE "PuzzleServe" ADD COLUMN "source" TEXT;

-- CreateIndex
CREATE INDEX "PuzzleServe_userId_source_servedAt_idx" ON "PuzzleServe"("userId", "source", "servedAt");
