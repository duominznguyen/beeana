-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "reviewDeadlineAt" TIMESTAMP(3),
ADD COLUMN     "reviewReminderSentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Payout" ADD COLUMN     "accountLast4" VARCHAR(4),
ADD COLUMN     "bankName" TEXT;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "respondedAt" TIMESTAMP(3),
ADD COLUMN     "response" TEXT;

-- CreateIndex
CREATE INDEX "Booking_status_reviewDeadlineAt_idx" ON "Booking"("status", "reviewDeadlineAt");

-- Chuyến đi đã hoàn tất từ trước: hạn đánh giá tính từ lúc hoàn tất (review.windowDays mặc định 14 ngày)
UPDATE "Booking"
SET "reviewDeadlineAt" = "completedAt" + interval '14 days'
WHERE "status" = 'COMPLETED' AND "completedAt" IS NOT NULL AND "reviewDeadlineAt" IS NULL;
