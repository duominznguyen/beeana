-- Đổi Google Maps sang OpenStreetMap: giữ dữ liệu, chỉ đổi tên cột.
-- Google Place ID cũ không còn ý nghĩa với OSM, nên xóa đi.
ALTER TABLE "Listing" RENAME COLUMN "googlePlaceId" TO "osmPlaceId";
UPDATE "Listing" SET "osmPlaceId" = NULL WHERE "osmPlaceId" IS NOT NULL;
