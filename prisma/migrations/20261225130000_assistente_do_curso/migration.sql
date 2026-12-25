-- CreateEnum
CREATE TYPE "AssistantQuestionOrigin" AS ENUM ('lecture', 'engine', 'both', 'general', 'refused');

-- CreateTable
CREATE TABLE "CourseAssistant" (
    "course" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "ceilingCents" INTEGER NOT NULL DEFAULT 500,
    "instructionsVersion" TEXT NOT NULL DEFAULT 'v1',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseAssistant_pkey" PRIMARY KEY ("course")
);

-- CreateTable
CREATE TABLE "LessonEngineNote" (
    "position" TEXT NOT NULL,
    "lines" JSONB NOT NULL,

    CONSTRAINT "LessonEngineNote_pkey" PRIMARY KEY ("position")
);

-- CreateTable
CREATE TABLE "LectureExcerpt" (
    "id" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "startsAt" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "boards" TEXT[],
    "words" JSONB NOT NULL,

    CONSTRAINT "LectureExcerpt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssistantUsage" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "AssistantUsage_pkey" PRIMARY KEY ("userId","day")
);

-- CreateTable
CREATE TABLE "AssistantQuestion" (
    "id" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "fen" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "origin" "AssistantQuestionOrigin" NOT NULL,
    "excerptIds" TEXT[],
    "barredRules" TEXT[],
    "durationMs" INTEGER NOT NULL,
    "costMicros" INTEGER NOT NULL,

    CONSTRAINT "AssistantQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LectureExcerpt_course_key_key" ON "LectureExcerpt"("course", "key");

-- CreateIndex
CREATE INDEX "AssistantQuestion_course_day_idx" ON "AssistantQuestion"("course", "day");

-- AddForeignKey
ALTER TABLE "AssistantUsage" ADD CONSTRAINT "AssistantUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
