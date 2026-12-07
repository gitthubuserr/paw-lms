-- AlterTable
ALTER TABLE "users" ADD COLUMN "identity_number" TEXT,
ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "users_identity_number_key" ON "users"("identity_number");
