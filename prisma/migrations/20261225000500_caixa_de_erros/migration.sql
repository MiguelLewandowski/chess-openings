-- CreateTable
CREATE TABLE "AppError" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "trace" TEXT,
    "version" TEXT,
    "total" INTEGER NOT NULL DEFAULT 0,
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "toldAt" TIMESTAMP(3),
    "solvedAt" TIMESTAMP(3),
    "solvedIn" TEXT,
    "returnedAt" TIMESTAMP(3),

    CONSTRAINT "AppError_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppErrorDay" (
    "errorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "times" INTEGER NOT NULL,

    CONSTRAINT "AppErrorDay_pkey" PRIMARY KEY ("errorId","day")
);

-- CreateTable
CREATE TABLE "AppErrorPerson" (
    "errorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "person" TEXT NOT NULL,

    CONSTRAINT "AppErrorPerson_pkey" PRIMARY KEY ("errorId","day","person")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppError_fingerprint_key" ON "AppError"("fingerprint");

-- CreateIndex
CREATE INDEX "AppError_lastSeenAt_idx" ON "AppError"("lastSeenAt");

-- CreateIndex
CREATE INDEX "AppError_firstSeenAt_idx" ON "AppError"("firstSeenAt");

-- AddForeignKey
ALTER TABLE "AppErrorDay" ADD CONSTRAINT "AppErrorDay_errorId_fkey" FOREIGN KEY ("errorId") REFERENCES "AppError"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppErrorPerson" ADD CONSTRAINT "AppErrorPerson_errorId_fkey" FOREIGN KEY ("errorId") REFERENCES "AppError"("id") ON DELETE CASCADE ON UPDATE CASCADE;

