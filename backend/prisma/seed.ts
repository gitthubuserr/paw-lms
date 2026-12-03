import * as dotenv from 'dotenv';
import { PrismaClient, Role } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  // 1. Users: 1 Admin, 2 Lecturer, 2 Student (idempoten via upsert email)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@pawlms.ac.id' },
    update: { name: 'Admin PAW LMS', role: Role.ADMIN },
    create: {
      name: 'Admin PAW LMS',
      email: 'admin@pawlms.ac.id',
      password: 'seeded-dev-password',
      role: Role.ADMIN,
    },
  });

  const dosenPaw = await prisma.user.upsert({
    where: { email: 'dosen.paw@pawlms.ac.id' },
    update: { name: 'Dr. Budi Santoso', role: Role.LECTURER },
    create: {
      name: 'Dr. Budi Santoso',
      email: 'dosen.paw@pawlms.ac.id',
      password: 'seeded-dev-password',
      role: Role.LECTURER,
    },
  });

  const dosenLain = await prisma.user.upsert({
    where: { email: 'dosen.lain@pawlms.ac.id' },
    update: { name: 'Dr. Sari Wijaya', role: Role.LECTURER },
    create: {
      name: 'Dr. Sari Wijaya',
      email: 'dosen.lain@pawlms.ac.id',
      password: 'seeded-dev-password',
      role: Role.LECTURER,
    },
  });

  const student1 = await prisma.user.upsert({
    where: { email: 'mahasiswa1@pawlms.ac.id' },
    update: { name: 'Andi Pratama', role: Role.STUDENT },
    create: {
      name: 'Andi Pratama',
      email: 'mahasiswa1@pawlms.ac.id',
      password: 'seeded-dev-password',
      role: Role.STUDENT,
    },
  });

  const student2 = await prisma.user.upsert({
    where: { email: 'mahasiswa2@pawlms.ac.id' },
    update: { name: 'Siti Rahmawati', role: Role.STUDENT },
    create: {
      name: 'Siti Rahmawati',
      email: 'mahasiswa2@pawlms.ac.id',
      password: 'seeded-dev-password',
      role: Role.STUDENT,
    },
  });

  // 2. Class (idempoten via findFirst)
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

  // 3. Enrollments untuk kedua student (idempoten via unique classId_studentId)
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

  // 4. Assignments: 2 Tugas (idempoten via findFirst)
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

  // 5. Submissions: 3 Pengumpulan (idempoten via unique assignmentId_studentId)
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

  // 6. Grade awal: 1 nilai untuk submission1 (idempoten via unique submissionId)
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
