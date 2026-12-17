-- AlterTable
ALTER TABLE "assignments" ADD COLUMN "material_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "assignments_material_id_key" ON "assignments"("material_id");

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;
