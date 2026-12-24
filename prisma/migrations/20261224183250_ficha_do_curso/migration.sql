-- AlterTable
ALTER TABLE "Opening" ADD COLUMN     "audience" TEXT,
ADD COLUMN     "coverLine" TEXT,
ADD COLUMN     "outcomes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- The importer's placeholder was never a description.
UPDATE "Opening" SET "description" = NULL WHERE lower("description") = 'auto-imported';
