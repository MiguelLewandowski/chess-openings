-- AlterTable
ALTER TABLE "User" ADD COLUMN     "studyReminders" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "StudyReminderSent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyReminderSent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudyReminderSent_userId_day_key" ON "StudyReminderSent"("userId", "day");

-- AddForeignKey
ALTER TABLE "StudyReminderSent" ADD CONSTRAINT "StudyReminderSent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
