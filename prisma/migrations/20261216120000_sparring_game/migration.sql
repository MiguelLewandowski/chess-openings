-- CreateTable
CREATE TABLE "SparringGame" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "startFen" TEXT NOT NULL,
    "moves" TEXT[],
    "player" TEXT NOT NULL,
    "level" TEXT,
    "ending" TEXT NOT NULL,
    "studentMoves" INTEGER NOT NULL,
    "xpEarned" INTEGER NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "reviewXp" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SparringGame_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SparringGame_userId_createdAt_idx" ON "SparringGame"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SparringGame_userId_gameId_key" ON "SparringGame"("userId", "gameId");

-- AddForeignKey
ALTER TABLE "SparringGame" ADD CONSTRAINT "SparringGame_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

