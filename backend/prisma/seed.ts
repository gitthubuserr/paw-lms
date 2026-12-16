try {
  require('dotenv/config');
} catch {
  // Environment variables sudah disuntikkan langsung (mis. container Docker)
}
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;

async function upsertUser(params: {
  name: string;
  email: string;
  password: string;
  role: Role;
  identityNumber?: string;
}) {
  const password = await bcrypt.hash(params.password, BCRYPT_ROUNDS);
  return prisma.user.upsert({
    where: { email: params.email },
    // update kosong agar seed idempoten tanpa menimpa perubahan password/profil
    update: {},
    create: {
      name: params.name,
      email: params.email,
      password,
      role: params.role,
      identityNumber: params.identityNumber,
    },
  });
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

  if (process.env.NODE_ENV === 'production') {
    return;
  }

  // 2. Akun demo Auth & Users
  await upsertUser({
    name: 'Dosen Demo',
    email: 'dosen@lms.test',
    password: 'Dosen12345',
    role: Role.LECTURER,
    identityNumber: '198001012005011001',
  });
  await upsertUser({
    name: 'Mahasiswa Demo',
    email: 'mahasiswa@lms.test',
    password: 'Mahasiswa12345',
    role: Role.STUDENT,
    identityNumber: '1237050001',
  });

  // 3. Data sampel PAW LMS (classes, enrollments, assignments, submissions, grades)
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

  // 4. Class (idempoten via findFirst)
  let pawClass = await prisma.class.findFirst({
    where: {
      name: 'Pemrograman Aplikasi Web',
      lecturerId: dosenPaw.id,
    },
  });

  if (!pawClass) {
    pawClass = await prisma.class.create({
      data: {
        name: 'Pemrograman Aplikasi Web',
        description:
          'Mata kuliah pengembangan aplikasi web full-stack menggunakan NestJS, Prisma, dan Next.js.',
        lecturerId: dosenPaw.id,
      },
    });
  }

  // 5. Enrollments untuk kedua student (idempoten via unique classId_studentId)
  await prisma.enrollment.upsert({
    where: {
      classId_studentId: {
        classId: pawClass.id,
        studentId: student1.id,
      },
    },
    update: {},
    create: {
      classId: pawClass.id,
      studentId: student1.id,
    },
  });

  await prisma.enrollment.upsert({
    where: {
      classId_studentId: {
        classId: pawClass.id,
        studentId: student2.id,
      },
    },
    update: {},
    create: {
      classId: pawClass.id,
      studentId: student2.id,
    },
  });

  // 6. Assignments: 2 Tugas (idempoten via findFirst)
  let assignment1 = await prisma.assignment.findFirst({
    where: {
      classId: pawClass.id,
      title: 'Tugas 1: REST API NestJS',
    },
  });

  if (!assignment1) {
    assignment1 = await prisma.assignment.create({
      data: {
        classId: pawClass.id,
        title: 'Tugas 1: REST API NestJS',
        description:
          'Implementasikan endpoint CRUD lengkap dengan validasi DTO menggunakan NestJS dan Prisma.',
        deadline: new Date('2026-12-15T23:59:00.000Z'),
      },
    });
  }

  let assignment2 = await prisma.assignment.findFirst({
    where: {
      classId: pawClass.id,
      title: 'Tugas 2: Integrasi Prisma & Frontend',
    },
  });

  if (!assignment2) {
    assignment2 = await prisma.assignment.create({
      data: {
        classId: pawClass.id,
        title: 'Tugas 2: Integrasi Prisma & Frontend',
        description:
          'Hubungkan halaman Next.js dengan API backend beserta penanganan error dan loading state.',
        deadline: new Date('2026-12-22T23:59:00.000Z'),
      },
    });
  }

  // 7. Submissions: 3 Pengumpulan (idempoten via unique assignmentId_studentId)
  const submission1 = await prisma.submission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment1.id,
        studentId: student1.id,
      },
    },
    update: {
      fileUrl: '/uploads/tugas1-andi-pratama.pdf',
    },
    create: {
      assignmentId: assignment1.id,
      studentId: student1.id,
      fileUrl: '/uploads/tugas1-andi-pratama.pdf',
    },
  });

  const submission2 = await prisma.submission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment1.id,
        studentId: student2.id,
      },
    },
    update: {
      fileUrl: '/uploads/tugas1-siti-rahmawati.pdf',
    },
    create: {
      assignmentId: assignment1.id,
      studentId: student2.id,
      fileUrl: '/uploads/tugas1-siti-rahmawati.pdf',
    },
  });

  const submission3 = await prisma.submission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: assignment2.id,
        studentId: student1.id,
      },
    },
    update: {
      fileUrl: '/uploads/tugas2-andi-pratama.pdf',
    },
    create: {
      assignmentId: assignment2.id,
      studentId: student1.id,
      fileUrl: '/uploads/tugas2-andi-pratama.pdf',
    },
  });

  // 8. Grade awal: 1 nilai untuk submission1 (idempoten via unique submissionId)
  const grade1 = await prisma.grade.upsert({
    where: { submissionId: submission1.id },
    update: {
      score: 88.5,
      feedback:
        'Struktur REST API sudah rapi, validasi DTO berjalan baik, dan penanganan error jelas.',
      gradedBy: dosenPaw.id,
    },
    create: {
      submissionId: submission1.id,
      score: 88.5,
      feedback:
        'Struktur REST API sudah rapi, validasi DTO berjalan baik, dan penanganan error jelas.',
      gradedBy: dosenPaw.id,
    },
  });

  console.log('Seed PAW LMS berhasil dijalankan:', {
    users: {
      primaryAdmin: primaryAdmin.email,
      admin: admin.email,
      dosenPaw: dosenPaw.email,
      dosenLain: dosenLain.email,
      student1: student1.email,
      student2: student2.email,
    },
    class: { id: pawClass.id, name: pawClass.name },
    assignments: [
      { id: assignment1.id, title: assignment1.title },
      { id: assignment2.id, title: assignment2.title },
    ],
    submissions: [submission1.id, submission2.id, submission3.id],
    initialGrade: {
      id: grade1.id,
      submissionId: grade1.submissionId,
      score: grade1.score,
    },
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
