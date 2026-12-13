-- CreateEnum
CREATE TYPE "Language" AS ENUM ('pt', 'en', 'es');

-- AlterTable
ALTER TABLE "Opening" ADD COLUMN     "language" "Language" NOT NULL DEFAULT 'pt';
