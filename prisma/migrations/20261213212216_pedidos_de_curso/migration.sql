-- CreateTable
CREATE TABLE "CourseRequest" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "familyKey" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "userId" TEXT,
    "requester" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseRequest_familyKey_color_idx" ON "CourseRequest"("familyKey", "color");

-- CreateIndex
CREATE UNIQUE INDEX "CourseRequest_requester_familyKey_color_day_key" ON "CourseRequest"("requester", "familyKey", "color", "day");

-- AddForeignKey
ALTER TABLE "CourseRequest" ADD CONSTRAINT "CourseRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
