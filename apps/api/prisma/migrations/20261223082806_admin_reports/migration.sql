-- CreateEnum
CREATE TYPE "ReportAction" AS ENUM ('CONTENT_HIDDEN', 'USER_SUSPENDED');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "cancellationRule" JSONB;

-- Chốt quy tắc hủy vào booking đã có: lấy quy tắc hiện hành trong SystemSetting (chưa seed thì dùng mặc định
-- của setting-defaults.ts), nên hoàn tiền của các booking này không đổi.
UPDATE "Booking" AS b
SET "cancellationRule" = COALESCE(
  (SELECT s."value" -> b."cancellationPolicy"::text FROM "SystemSetting" AS s WHERE s."key" = 'cancellation.policies'),
  '{
    "FLEXIBLE": {"tiers": [{"minHoursBeforeCheckIn": 24, "refundPercent": 100}, {"minHoursBeforeCheckIn": 0, "refundPercent": 100, "excludeFirstNight": true}]},
    "MODERATE": {"tiers": [{"minHoursBeforeCheckIn": 120, "refundPercent": 100}, {"minHoursBeforeCheckIn": 0, "refundPercent": 50}]},
    "FIRM": {"tiers": [{"minHoursBeforeCheckIn": 720, "refundPercent": 100}, {"minHoursBeforeCheckIn": 168, "refundPercent": 50}, {"minHoursBeforeCheckIn": 0, "refundPercent": 0}]},
    "STRICT": {"gracePeriod": {"hoursAfterBooking": 48, "minDaysBeforeCheckIn": 14}, "tiers": [{"minHoursBeforeCheckIn": 168, "refundPercent": 50}, {"minHoursBeforeCheckIn": 0, "refundPercent": 0}]}
  }'::jsonb -> b."cancellationPolicy"::text
);

ALTER TABLE "Booking" ALTER COLUMN "cancellationRule" SET NOT NULL;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "hiddenAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "action" "ReportAction";

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "hiddenAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Report_one_open_per_reporter_target" ON "Report"("reporterId", "targetType", "targetId") WHERE ("status" = 'OPEN');
