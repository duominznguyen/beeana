-- DropIndex
DROP INDEX "Listing_status_latitude_longitude_idx";

-- CreateIndex
CREATE INDEX "Listing_status_approxLatitude_approxLongitude_idx" ON "Listing"("status", "approxLatitude", "approxLongitude");
