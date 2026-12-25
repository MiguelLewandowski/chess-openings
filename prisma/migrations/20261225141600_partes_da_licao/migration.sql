-- CreateEnum
CREATE TYPE "LessonPart" AS ENUM ('START', 'LINES', 'MIDDLEGAME', 'ENDGAMES', 'GAMES');

-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "part" "LessonPart" NOT NULL DEFAULT 'LINES';
