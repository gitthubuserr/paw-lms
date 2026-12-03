export class CreateEnrollmentDto {
  classId: number;
  studentId?: number;
  studentEmail?: string; // Opsional: dosen bisa tambah pakai ID atau email mahasiswa
}