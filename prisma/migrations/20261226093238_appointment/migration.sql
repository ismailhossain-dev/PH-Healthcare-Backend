-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refundReason" TEXT,
ALTER COLUMN "refundAmount" DROP NOT NULL;
