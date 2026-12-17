try {
  require('dotenv/config');
} catch {
  // Environment variables sudah disuntikkan langsung (mis. container Docker)
}
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'node:fs';
import * as path from 'node:path';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;

function getUploadRoot(): string {
  return path.resolve(
    process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'),
  );
}

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

/**
 * Menghasilkan file PDF 1.4 valid dan ringan di disk agar pratinjau iframe
 * dan tombol unduh benar-benar bekerja saat demo tanpa dependensi tambahan.
 */
function ensureSamplePdf(
  subDir: 'materials' | 'submissions',
  fileName: string,
  title: string,
  lines: string[],
): string {
  const dir = path.join(getUploadRoot(), subDir);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, fileName);

  const streamLines = [
    'BT',
    '/F1 18 Tf',
    '50 760 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    '(PAW LMS - Dokumen Sampel Demo Perkuliahan) Tj',
    '0 -22 Td',
  ];

  for (const line of lines) {
    streamLines.push(`(${escapePdfText(line)}) Tj`);
    streamLines.push('0 -18 Td');
  }
  streamLines.push('ET');

  const contentStream = `${streamLines.join('\n')}\n`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  fs.writeFileSync(filePath, pdf, 'utf8');
  return `/uploads/${subDir}/${fileName}`;
}

async function upsertUser(params: {
  name: string;
  email: string;
  password: string;
  role: Role;
  identityNumber?: string;
  isActive?: boolean;
}) {
  const existing = await prisma.user.findUnique({
    where: { email: params.email },
  });

  if (existing) {
    // Hanya perbaiki akun lama yang password-nya belum berupa hash bcrypt valid
    if (!existing.password.startsWith('$2')) {
      const password = await bcrypt.hash(params.password, BCRYPT_ROUNDS);
      return prisma.user.update({
        where: { id: existing.id },
        data: {
          password,
          ...(params.identityNumber && !existing.identityNumber
            ? { identityNumber: params.identityNumber }
            : {}),
        },
      });
    }
    return existing;
  }

  const password = await bcrypt.hash(params.password, BCRYPT_ROUNDS);
  return prisma.user.create({
    data: {
      name: params.name,
      email: params.email,
      password,
      role: params.role,
      identityNumber: params.identityNumber,
      isActive: params.isActive ?? true,
    },
  });
}

async function ensureClass(params: {
  name: string;
  description: string;
  lecturerId: number;
}) {
  const existing = await prisma.class.findFirst({
    where: { name: params.name, lecturerId: params.lecturerId },
  });
  if (existing) return existing;
  return prisma.class.create({ data: params });
}

async function ensureEnrollment(classId: number, studentId: number) {
  return prisma.enrollment.upsert({
    where: { classId_studentId: { classId, studentId } },
    update: {},
    create: { classId, studentId },
  });
}

async function ensureMaterial(params: {
  classId: number;
  title: string;
  fileUrl: string;
}) {
  const existing = await prisma.material.findFirst({
    where: { classId: params.classId, title: params.title },
  });
  if (existing) {
    if (existing.fileUrl !== params.fileUrl) {
      return prisma.material.update({
        where: { id: existing.id },
        data: { fileUrl: params.fileUrl },
      });
    }
    return existing;
  }
  return prisma.material.create({ data: params });
}

async function ensureAssignment(params: {
  classId: number;
  title: string;
  description: string;
  deadline: Date;
  materialId?: number;
}) {
  const existing = await prisma.assignment.findFirst({
    where: { classId: params.classId, title: params.title },
  });
  if (existing) {
    return prisma.assignment.update({
      where: { id: existing.id },
      data: {
        description: params.description,
        deadline: params.deadline,
        ...(params.materialId !== undefined
          ? { materialId: params.materialId }
          : {}),
      },
    });
  }
  return prisma.assignment.create({
    data: {
      classId: params.classId,
      title: params.title,
      description: params.description,
      deadline: params.deadline,
      materialId: params.materialId ?? null,
    },
  });
}

async function ensureSubmission(params: {
  assignmentId: number;
  studentId: number;
  fileUrl: string;
  submittedAt?: Date;
}) {
  return prisma.submission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: params.assignmentId,
        studentId: params.studentId,
      },
    },
    update: {
      fileUrl: params.fileUrl,
    },
    create: {
      assignmentId: params.assignmentId,
      studentId: params.studentId,
      fileUrl: params.fileUrl,
      ...(params.submittedAt ? { submittedAt: params.submittedAt } : {}),
    },
  });
}

async function ensureGrade(params: {
  submissionId: number;
  score: number;
  feedback: string;
  gradedBy: number;
  gradedAt?: Date;
}) {
  return prisma.grade.upsert({
    where: { submissionId: params.submissionId },
    update: {
      score: params.score,
      feedback: params.feedback,
      gradedBy: params.gradedBy,
    },
    create: {
      submissionId: params.submissionId,
      score: params.score,
      feedback: params.feedback,
      gradedBy: params.gradedBy,
      ...(params.gradedAt ? { gradedAt: params.gradedAt } : {}),
    },
  });
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 3_600_000);
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@lms.test';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345';

  // 1. Akun admin utama (aman untuk semua environment)
  const primaryAdmin = await upsertUser({
    name: 'Administrator',
    email: adminEmail,
    password: adminPassword,
    role: Role.ADMIN,
  });
  console.log(`Admin siap: ${primaryAdmin.email}`);

  // Di produksi, hanya buat data demo jika SEED_DEMO=true diberikan secara eksplisit
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.SEED_DEMO !== 'true'
  ) {
    return;
  }

  // 2. Akun Demo & Sampel (seluruhnya data fiktif)
  const dosenDemo = await upsertUser({
    name: 'Dosen Demo',
    email: 'dosen@lms.test',
    password: 'Dosen12345',
    role: Role.LECTURER,
    identityNumber: '198001012005011001',
  });
  const studentDemo = await upsertUser({
    name: 'Mahasiswa Demo',
    email: 'mahasiswa@lms.test',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050001',
  });

  const admin = await upsertUser({
    name: 'Admin PAW LMS',
    email: 'admin@pawlms.ac.id',
    password: adminPassword,
    role: Role.ADMIN,
  });

  const dosenPaw = await upsertUser({
    name: 'Dr. Budi Santoso',
    email: 'dosen.paw@pawlms.ac.id',
    password: 'Dosen12345',
    role: Role.LECTURER,
    identityNumber: '198102022006011002',
  });

  const dosenLain = await upsertUser({
    name: 'Dr. Sari Wijaya',
    email: 'dosen.lain@pawlms.ac.id',
    password: 'Dosen12345',
    role: Role.LECTURER,
    identityNumber: '198203032007012003',
  });

  const student1 = await upsertUser({
    name: 'Andi Pratama',
    email: 'mahasiswa1@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050002',
  });
  const student2 = await upsertUser({
    name: 'Siti Rahmawati',
    email: 'mahasiswa2@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050003',
  });
  const student3 = await upsertUser({
    name: 'Raka Mahendra',
    email: 'mahasiswa3@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050004',
  });
  const student4 = await upsertUser({
    name: 'Nadia Kusuma',
    email: 'mahasiswa4@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050005',
  });
  const student5 = await upsertUser({
    name: 'Dimas Prasetyo',
    email: 'mahasiswa5@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050006',
  });
  const student6 = await upsertUser({
    name: 'Putri Wulandari',
    email: 'mahasiswa6@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050007',
  });
  const inactiveUser = await upsertUser({
    name: 'Bambang Suryo (Nonaktif)',
    email: 'alumni.nonaktif@pawlms.ac.id',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050099',
    isActive: false,
  });

  // 3. Kelas (4 kelas lintas 3 dosen)
  const pawClass = await ensureClass({
    name: 'Pemrograman Aplikasi Web',
    description:
      'Mata kuliah pengembangan aplikasi web full-stack menggunakan NestJS, Prisma, dan Next.js.',
    lecturerId: dosenPaw.id,
  });

  const secClass = await ensureClass({
    name: 'Keamanan Aplikasi Web',
    description:
      'Analisis celah keamanan OWASP Top 10, autentikasi JWT cookie, RBAC, dan pengamanan upload berkas.',
    lecturerId: dosenPaw.id,
  });

  const dbClass = await ensureClass({
    name: 'Basis Data Lanjut',
    description:
      'Perancangan skema relasional, indexing PostgreSQL, transaksi ACID, dan optimasi query.',
    lecturerId: dosenLain.id,
  });

  const rplClass = await ensureClass({
    name: 'Rekayasa Perangkat Lunak',
    description:
      'Metodologi pengembangan perangkat lunak, arsitektur berlapis, pengujian otomatis, dan kolaborasi Git.',
    lecturerId: dosenDemo.id,
  });

  // 4. Enrollments (mahasiswa@lms.test sengaja tidak masuk kelas PAW untuk demo RBAC)
  for (const s of [student1, student2, student3, student4, student5, student6]) {
    await ensureEnrollment(pawClass.id, s.id);
  }
  for (const s of [student1, student2, student3, student4]) {
    await ensureEnrollment(secClass.id, s.id);
  }
  for (const s of [student1, student2, student5, student6]) {
    await ensureEnrollment(dbClass.id, s.id);
  }
  for (const s of [student1, student3, studentDemo]) {
    await ensureEnrollment(rplClass.id, s.id);
  }

  // 5. Materials (4 file PDF valid di disk + 2 tautan eksternal)
  const matPaw1Url = ensureSamplePdf(
    'materials',
    'modul-1-rest-api-nestjs.pdf',
    'Modul 1: Arsitektur REST API dengan NestJS',
    [
      'Mata Kuliah : Pemrograman Aplikasi Web',
      'Dosen       : Dr. Budi Santoso',
      'Topik       : Controller, Service, DTO class-validator, dan Guard JWT',
      'Ringkasan   : Panduan membangun REST API modular dengan NestJS dan Prisma ORM.',
      'Catatan     : Materi ini terhubung dengan Tugas 1: REST API NestJS.',
    ],
  );
  const matPaw2Url = ensureSamplePdf(
    'materials',
    'modul-2-prisma-nextjs.pdf',
    'Modul 2: Integrasi Prisma ORM & Next.js App Router',
    [
      'Mata Kuliah : Pemrograman Aplikasi Web',
      'Dosen       : Dr. Budi Santoso',
      'Topik       : Relasi Prisma, migrasi database, dan integrasi fetch Next.js',
      'Ringkasan   : Praktik terbaik state loading, error handling, dan cookie auth.',
      'Catatan     : Materi ini terhubung dengan Tugas 2: Integrasi Prisma & Frontend.',
    ],
  );
  const matSec1Url = ensureSamplePdf(
    'materials',
    'modul-keamanan-owasp-jwt.pdf',
    'Modul 1: OWASP Top 10 & Proteksi JWT Cookie',
    [
      'Mata Kuliah : Keamanan Aplikasi Web',
      'Dosen       : Dr. Budi Santoso',
      'Topik       : httpOnly Cookie, SameSite, RBAC, Ownership Check, dan Anti Path Traversal',
      'Ringkasan   : Strategi pertahanan berlapis pada aplikasi web modern.',
    ],
  );
  const matDb1Url = ensureSamplePdf(
    'materials',
    'modul-basis-data-indexing.pdf',
    'Modul 1: Indexing, Transaksi & Optimasi PostgreSQL',
    [
      'Mata Kuliah : Basis Data Lanjut',
      'Dosen       : Dr. Sari Wijaya',
      'Topik       : B-Tree Index, Composite Unique Key, dan Prisma $transaction',
      'Ringkasan   : Cara menganalisis EXPLAIN ANALYZE dan mencegah anomali transaksi.',
    ],
  );

  const matPaw1 = await ensureMaterial({
    classId: pawClass.id,
    title: 'Modul 1: Arsitektur REST API dengan NestJS',
    fileUrl: matPaw1Url,
  });
  const matPaw2 = await ensureMaterial({
    classId: pawClass.id,
    title: 'Modul 2: Integrasi Prisma ORM & Next.js',
    fileUrl: matPaw2Url,
  });
  await ensureMaterial({
    classId: pawClass.id,
    title: 'Referensi Resmi Dokumentasi NestJS',
    fileUrl: 'https://docs.nestjs.com/',
  });
  const matSec1 = await ensureMaterial({
    classId: secClass.id,
    title: 'Modul 1: OWASP Top 10 & Proteksi JWT Cookie',
    fileUrl: matSec1Url,
  });
  const matDb1 = await ensureMaterial({
    classId: dbClass.id,
    title: 'Modul 1: Indexing, Transaksi & Optimasi PostgreSQL',
    fileUrl: matDb1Url,
  });
  await ensureMaterial({
    classId: rplClass.id,
    title: 'Panduan Clean Architecture & Git Flow',
    fileUrl: 'https://git-scm.com/book/en/v2',
  });

  // 6. Assignments (6 tugas: sudah lewat, mendesak < 24 jam, dan aktif beberapa hari lagi)
  const assignment1 = await ensureAssignment({
    classId: pawClass.id,
    title: 'Tugas 1: REST API NestJS',
    description:
      'Implementasikan endpoint CRUD lengkap dengan validasi DTO menggunakan NestJS dan Prisma.',
    deadline: daysFromNow(-2),
    materialId: matPaw1.id,
  });

  const assignment2 = await ensureAssignment({
    classId: pawClass.id,
    title: 'Tugas 2: Integrasi Prisma & Frontend',
    description:
      'Hubungkan halaman Next.js dengan API backend beserta penanganan error, skeleton loading, dan modal konfirmasi.',
    deadline: daysFromNow(5),
    materialId: matPaw2.id,
  });

  await ensureAssignment({
    classId: pawClass.id,
    title: 'Tugas 3: Pengujian Unit & Keamanan Endpoint',
    description:
      'Tulis unit test Jest untuk pengecekan RBAC dan ownership pada controller serta service utama.',
    deadline: hoursFromNow(14),
  });

  const assignmentSec = await ensureAssignment({
    classId: secClass.id,
    title: 'Audit RBAC & Proteksi Upload File',
    description:
      'Lakukan audit keamanan endpoint upload/download dan dokumentasikan mitigasi path traversal.',
    deadline: daysFromNow(4),
    materialId: matSec1.id,
  });

  const assignmentDb = await ensureAssignment({
    classId: dbClass.id,
    title: 'Optimasi Query & Indexing PostgreSQL',
    description:
      'Bandingkan performa query sebelum dan sesudah penambahan composite index menggunakan EXPLAIN ANALYZE.',
    deadline: daysFromNow(6),
    materialId: matDb1.id,
  });

  const assignmentRpl = await ensureAssignment({
    classId: rplClass.id,
    title: 'Rancangan Arsitektur & Diagram Sequence',
    description:
      'Susun dokumen arsitektur berlapis dan diagram sequence untuk alur autentikasi serta pengumpulan tugas.',
    deadline: daysFromNow(7),
  });

  // 7. Submissions (berkas PDF valid nyata di UPLOAD_DIR/submissions + tautan https)
  const subPdf = (fileName: string, studentName: string, taskTitle: string) =>
    ensureSamplePdf('submissions', fileName, `Pengumpulan: ${taskTitle}`, [
      `Mahasiswa : ${studentName}`,
      `Tugas     : ${taskTitle}`,
      'Status    : Berkas PDF sampel valid untuk demonstrasi unduh & pratinjau.',
      'Ringkasan : Seluruh kriteria penilaian dan implementasi telah dilampirkan.',
    ]);

  // Tugas 1 PAW (6 pengumpulan: 5 dinilai dengan sebaran A, A-, B+, C+, D + 1 menunggu nilai)
  const subPaw1S1 = await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student1.id,
    fileUrl: subPdf('tugas1-andi-pratama.pdf', student1.name, assignment1.title),
    submittedAt: daysFromNow(-4),
  });
  const subPaw1S2 = await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student2.id,
    fileUrl: subPdf('tugas1-siti-rahmawati.pdf', student2.name, assignment1.title),
    submittedAt: daysFromNow(-4),
  });
  const subPaw1S3 = await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student3.id,
    fileUrl: subPdf('tugas1-raka-mahendra.pdf', student3.name, assignment1.title),
    submittedAt: daysFromNow(-3),
  });
  const subPaw1S4 = await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student4.id,
    fileUrl: subPdf('tugas1-nadia-kusuma.pdf', student4.name, assignment1.title),
    submittedAt: daysFromNow(-3),
  });
  const subPaw1S5 = await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student5.id,
    fileUrl: subPdf('tugas1-dimas-prasetyo.pdf', student5.name, assignment1.title),
    submittedAt: daysFromNow(-3),
  });
  await ensureSubmission({
    assignmentId: assignment1.id,
    studentId: student6.id,
    fileUrl: subPdf('tugas1-putri-wulandari.pdf', student6.name, assignment1.title),
    submittedAt: daysFromNow(-2),
  });

  // Tugas 2 PAW (3 pengumpulan: 1 dinilai, 2 menunggu nilai; sisanya belum kumpul untuk live demo)
  const subPaw2S1 = await ensureSubmission({
    assignmentId: assignment2.id,
    studentId: student1.id,
    fileUrl: subPdf('tugas2-andi-pratama.pdf', student1.name, assignment2.title),
    submittedAt: daysFromNow(-1),
  });
  await ensureSubmission({
    assignmentId: assignment2.id,
    studentId: student2.id,
    fileUrl: 'https://github.com/gitthubuserr/paw-lms',
    submittedAt: hoursFromNow(-10),
  });
  await ensureSubmission({
    assignmentId: assignment2.id,
    studentId: student3.id,
    fileUrl: subPdf('tugas2-raka-mahendra.pdf', student3.name, assignment2.title),
    submittedAt: hoursFromNow(-6),
  });

  // Tugas Keamanan Aplikasi Web (1 dinilai, 1 menunggu nilai)
  const subSecS1 = await ensureSubmission({
    assignmentId: assignmentSec.id,
    studentId: student1.id,
    fileUrl: subPdf('audit-keamanan-andi.pdf', student1.name, assignmentSec.title),
    submittedAt: daysFromNow(-2),
  });
  await ensureSubmission({
    assignmentId: assignmentSec.id,
    studentId: student2.id,
    fileUrl: subPdf('audit-keamanan-siti.pdf', student2.name, assignmentSec.title),
    submittedAt: hoursFromNow(-8),
  });

  // Tugas Basis Data Lanjut (2 dinilai)
  const subDbS1 = await ensureSubmission({
    assignmentId: assignmentDb.id,
    studentId: student1.id,
    fileUrl: subPdf('indexing-pg-andi.pdf', student1.name, assignmentDb.title),
    submittedAt: daysFromNow(-5),
  });
  const subDbS2 = await ensureSubmission({
    assignmentId: assignmentDb.id,
    studentId: student2.id,
    fileUrl: subPdf('indexing-pg-siti.pdf', student2.name, assignmentDb.title),
    submittedAt: daysFromNow(-4),
  });

  // Tugas RPL (1 dinilai, 1 menunggu nilai)
  const subRplS1 = await ensureSubmission({
    assignmentId: assignmentRpl.id,
    studentId: student1.id,
    fileUrl: subPdf('arsitektur-rpl-andi.pdf', student1.name, assignmentRpl.title),
    submittedAt: daysFromNow(-3),
  });
  await ensureSubmission({
    assignmentId: assignmentRpl.id,
    studentId: student3.id,
    fileUrl: subPdf('arsitektur-rpl-raka.pdf', student3.name, assignmentRpl.title),
    submittedAt: hoursFromNow(-5),
  });

  // 8. Grades (sebaran nilai A, A-, B+, C+, D + 5 titik tren nilai untuk student1)
  await ensureGrade({
    submissionId: subDbS1.id,
    score: 79,
    feedback: 'Analisis EXPLAIN ANALYZE baik, tambahkan perbandingan ukuran index.',
    gradedBy: dosenLain.id,
    gradedAt: daysFromNow(-4),
  });
  await ensureGrade({
    submissionId: subRplS1.id,
    score: 84,
    feedback: 'Diagram sequence jelas dan selaras dengan lapisan controller-service.',
    gradedBy: dosenDemo.id,
    gradedAt: daysFromNow(-3),
  });
  await ensureGrade({
    submissionId: subPaw1S1.id,
    score: 88.5,
    feedback:
      'Struktur REST API sudah rapi, validasi DTO berjalan baik, dan penanganan error jelas.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-2),
  });
  await ensureGrade({
    submissionId: subPaw1S2.id,
    score: 82,
    feedback: 'Implementasi CRUD lengkap, perhatikan konsistensi kode status HTTP.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-2),
  });
  await ensureGrade({
    submissionId: subPaw1S3.id,
    score: 76,
    feedback: 'Fungsionalitas utama berjalan, validasi edge-case masih bisa diperkuat.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-2),
  });
  await ensureGrade({
    submissionId: subPaw1S4.id,
    score: 63,
    feedback: 'Endpoint dasar jalan namun beberapa DTO belum divalidasi dengan ketat.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-2),
  });
  await ensureGrade({
    submissionId: subPaw1S5.id,
    score: 50,
    feedback: 'Beberapa endpoint masih mengembalikan 500 saat input kosong, perlu perbaikan.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-2),
  });
  await ensureGrade({
    submissionId: subPaw2S1.id,
    score: 91.5,
    feedback: 'Integrasi Next.js sangat mulus, UX loading & error handling rapi.',
    gradedBy: dosenPaw.id,
    gradedAt: daysFromNow(-1),
  });
  await ensureGrade({
    submissionId: subSecS1.id,
    score: 94,
    feedback: 'Audit keamanan sangat menyeluruh, mitigasi path traversal & RBAC tepat.',
    gradedBy: dosenPaw.id,
    gradedAt: hoursFromNow(-12),
  });
  await ensureGrade({
    submissionId: subDbS2.id,
    score: 86,
    feedback: 'Optimasi query signifikan dan dokumentasi benchmark rapi.',
    gradedBy: dosenLain.id,
    gradedAt: daysFromNow(-3),
  });

  console.log('Seed demo PAW LMS lengkap berhasil dijalankan:', {
    users: {
      primaryAdmin: primaryAdmin.email,
      admin: admin.email,
      lecturers: [dosenPaw.email, dosenLain.email, dosenDemo.email],
      students: [
        student1.email,
        student2.email,
        student3.email,
        student4.email,
        student5.email,
        student6.email,
        studentDemo.email,
      ],
      inactive: inactiveUser.email,
    },
    classes: [pawClass.name, secClass.name, dbClass.name, rplClass.name],
    materials: 6,
    assignments: 6,
    submissions: 15,
    grades: 10,
  });
}

main()
  .catch((error: unknown) => {
    console.error('Gagal menjalankan seed database:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
