-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "submittedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "IdentityVerification" ADD COLUMN     "resumeStay" JSONB;

-- AlterTable
ALTER TABLE "Listing" ADD COLUMN     "checkInInstructions" TEXT;
