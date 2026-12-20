/*
  Warnings:

  - Made the column `lastMessageAt` on table `Conversation` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "HostResponseKind" AS ENUM ('INQUIRY', 'BOOKING_REQUEST');

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "lastGuestMessageAt" TIMESTAMP(3),
ADD COLUMN     "lastHostMessageAt" TIMESTAMP(3),
ALTER COLUMN "lastMessageAt" SET NOT NULL;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "data" JSONB;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "emailDueAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "HostResponse" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "hostId" UUID NOT NULL,
    "kind" "HostResponseKind" NOT NULL,
    "bookingId" UUID,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HostResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HostResponse_bookingId_key" ON "HostResponse"("bookingId");

-- CreateIndex
CREATE INDEX "HostResponse_hostId_requestedAt_idx" ON "HostResponse"("hostId", "requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "HostResponse_one_inquiry_per_conversation" ON "HostResponse"("conversationId") WHERE ("kind" = 'INQUIRY');

-- CreateIndex
CREATE INDEX "Notification_emailDueAt_idx" ON "Notification"("emailDueAt");

-- AddForeignKey
ALTER TABLE "HostResponse" ADD CONSTRAINT "HostResponse_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostResponse" ADD CONSTRAINT "HostResponse_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostResponse" ADD CONSTRAINT "HostResponse_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;
