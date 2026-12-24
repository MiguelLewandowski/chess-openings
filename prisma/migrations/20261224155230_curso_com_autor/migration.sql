-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "videoUrl" TEXT;

-- CreateTable
CREATE TABLE "CourseOffer" (
    "course" TEXT NOT NULL,
    "authorName" TEXT,
    "authorPhoto" TEXT,
    "authorBio" TEXT,
    "authorLinks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "buyUrl" TEXT,
    "priceText" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseOffer_pkey" PRIMARY KEY ("course")
);
