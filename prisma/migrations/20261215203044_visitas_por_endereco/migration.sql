-- DropIndex
DROP INDEX "ProductEvent_type_day_idx";

-- AlterTable
ALTER TABLE "ProductEvent" ADD COLUMN     "address" TEXT;

-- CreateIndex
CREATE INDEX "ProductEvent_type_day_address_idx" ON "ProductEvent"("type", "day", "address");
