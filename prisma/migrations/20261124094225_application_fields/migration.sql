-- AlterTable
ALTER TABLE "Applicant" ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "cvPath" TEXT,
ADD COLUMN "cvType" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Applicant_jobId_email_key" ON "Applicant"("jobId", "email");
