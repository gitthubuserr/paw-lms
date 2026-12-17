'use client';

import {
  Award,
  BookOpen,
  ClipboardList,
  Download,
  FileText,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useAuth } from '@/components/AuthProvider';
import { CardGridSkeleton, StatSkeleton } from '@/components/Skeleton';
import { errorMessage } from '@/services/api';
import {
  dashboardService,
  LecturerDashboardData,
} from '@/services/dashboard';

function formatDateTime(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export default function LecturerHome() {
  const { user } = useAuth();
  const [data, setData] = useState<LecturerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await dashboardService.lecturer();
        if (!cancelled) {
          setData(res);
          setError('');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(errorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const totalSubmissions = data?.stats.totalSubmissionsCount ?? 0;
  const gradedSubmissions = data?.stats.gradedSubmissionsCount ?? 0;
  const hasSubmissions = totalSubmissions > 0;
  const completionPct = hasSubmissions
    ? Math.round((gradedSubmissions / totalSubmissions) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <header className="page-head">
        <div>
          <h1>Selamat datang, {user?.name}</h1>
          <p className="muted">
            Ringkasan kelas yang Anda ampu, antrean penilaian, dan materi terbaru.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/classes" className="btn btn-primary">
            <BookOpen size={16} aria-hidden="true" />
            <span>Kelola Kelas</span>
          </Link>
          <Link href="/materials" className="btn">
            <FileText size={16} aria-hidden="true" />
            <span>Materi</span>
          </Link>
          <Link href="/assignments" className="btn">
            <ClipboardList size={16} aria-hidden="true" />
            <span>Tugas</span>
          </Link>
          <Link href="/grades" className="btn">
            <Award size={16} aria-hidden="true" />
            <span>Penilaian</span>
          </Link>
        </div>
      </header>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <StatSkeleton count={4} />
          <CardGridSkeleton count={4} cols={2} />
        </div>
      ) : !data ? null : (
        <>
          {/* 4 Kartu Statistik */}
          <dl className="stats">
            {[
              { label: 'Kelas Diampu', value: data.stats.totalClasses },
              { label: 'Total Mahasiswa', value: data.stats.totalStudents },
              { label: 'Total Materi', value: data.stats.totalMaterials },
              { label: 'Perlu Dinilai', value: data.stats.pendingGradingCount },
            ].map((s, idx) => (
              <motion.div
                key={s.label}
                className="stat"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.05 }}
              >
                <dd>
                  <AnimatedNumber value={s.value} />
                </dd>
                <dt>{s.label}</dt>
              </motion.div>
            ))}
          </dl>

          {/* Tugas Perlu Dinilai */}
          <motion.section
            className="panel space-y-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.1 }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>Tugas Perlu Dinilai</h2>
                <p className="muted small">
                  Pengumpulan tugas mahasiswa yang menunggu skor dan umpan balik.
                </p>
              </div>
              <Link href="/grades" className="btn btn-primary">
                Buka Penilaian
              </Link>
            </div>

            {/* Progress Bar Rasio Status Penilaian */}
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {!hasSubmissions
                    ? 'Belum ada pengumpulan tugas'
                    : data.stats.pendingGradingCount === 0
                      ? `Seluruh ${totalSubmissions} pengumpulan tugas sudah dinilai`
                      : `${gradedSubmissions} dari ${totalSubmissions} pengumpulan dinilai (${data.stats.pendingGradingCount} menunggu)`}
                </span>
                {hasSubmissions && (
                  <span className="font-bold text-[#0f3d33]">
                    {completionPct}% selesai
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    backgroundColor: !hasSubmissions
                      ? '#cbd5e1'
                      : data.stats.pendingGradingCount === 0
                        ? '#1d7a4f'
                        : '#e3a008',
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: `${completionPct}%` }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              </div>
            </div>

            {data.pendingSubmissions.length === 0 ? (
              <p className="empty">
                {!hasSubmissions
                  ? 'Belum ada pengumpulan tugas dari mahasiswa.'
                  : 'Semua pengumpulan tugas mahasiswa sudah dinilai.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.pendingSubmissions.map((item, idx) => (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: idx * 0.04 }}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900">
                        {item.student.name}{' '}
                        <span className="font-normal text-slate-500">
                          ({item.student.email})
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-[#0f3d33]">
                          {item.assignment.class.name}
                        </span>{' '}
                        · {item.assignment.title}
                      </div>
                      <div className="muted small">
                        Dikumpulkan {formatDateTime(item.submittedAt)}
                      </div>
                    </div>
                    <Link
                      href={`/grades?classId=${item.assignment.class.id}&assignmentId=${item.assignment.id}`}
                      className="btn"
                    >
                      Nilai Sekarang &rarr;
                    </Link>
                  </motion.li>
                ))}
              </ul>
            )}
          </motion.section>

          <div className="two-col">
            {/* Kelas yang Anda Ampu */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Kelas yang Anda Ampu</h2>
                <Link
                  href="/classes"
                  className="text-sm font-medium hover:underline"
                >
                  Lihat semua &rarr;
                </Link>
              </div>

              {data.classes.length === 0 ? (
                <p className="empty">
                  Anda belum mengampu kelas mana pun. Hubungi administrator untuk penugasan mata kuliah.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.classes.map((cls, idx) => (
                    <motion.div
                      key={cls.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.04 }}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 transition hover:-translate-y-0.5 hover:border-[#0f3d33]/40 hover:shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/classes/${cls.id}`}
                          className="font-bold text-[#0f3d33] hover:underline"
                        >
                          {cls.name}
                        </Link>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {cls.description || 'Tidak ada deskripsi kelas.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                        <span>{cls._count.enrollments} Mahasiswa</span>
                        <span>{cls._count.materials} Materi</span>
                        <span>{cls._count.assignments} Tugas</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </section>

            {/* Materi Terbaru */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Materi Terbaru</h2>
                <Link
                  href="/materials"
                  className="text-sm font-medium hover:underline"
                >
                  Kelola materi &rarr;
                </Link>
              </div>

              {data.recentMaterials.length === 0 ? (
                <p className="empty">
                  Belum ada materi yang diunggah pada kelas Anda.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.recentMaterials.map((material, idx) => (
                    <motion.li
                      key={material.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: idx * 0.04 }}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <Link
                          href={`/materials/${material.id}`}
                          className="block truncate font-semibold text-slate-900 hover:text-[#0f3d33] hover:underline"
                        >
                          {material.title}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {material.class.name} ·{' '}
                          {formatDateTime(material.uploadedAt)}
                        </div>
                      </div>
                      <a
                        href={`/api/materials/${material.id}/download`}
                        className="btn shrink-0"
                      >
                        <Download size={14} aria-hidden="true" />
                        <span>Unduh</span>
                      </a>
                    </motion.li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
