'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { errorMessage } from '@/services/api';
import { dashboardService, StudentDashboardData } from '@/services/dashboard';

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

export default function StudentHome() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const res = await dashboardService.student();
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

  return (
    <div className="space-y-6">
      <header className="page-head">
        <div>
          <h1>Halo, {user?.name}</h1>
          <p className="muted">
            Ringkasan kelas yang Anda ikuti, tenggat tugas terdekat, dan nilai terbaru.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/my-classes" className="btn btn-primary">
            Kelas Saya
          </Link>
          <Link href="/materials" className="btn">
            Materi
          </Link>
          <Link href="/assignments" className="btn">
            Tugas
          </Link>
          <Link href="/grades" className="btn">
            Rekap Nilai
          </Link>
        </div>
      </header>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="muted">Memuat ringkasan beranda mahasiswa...</p>
      ) : !data ? null : (
        <>
          {/* 4 Kartu Statistik */}
          <dl className="stats">
            <div className="stat">
              <dd>{data.stats.enrolledClassesCount}</dd>
              <dt>Kelas Diikuti</dt>
            </div>
            <div className="stat">
              <dd>{data.stats.pendingAssignmentsCount}</dd>
              <dt>Tugas Belum Dikumpulkan</dt>
            </div>
            <div className="stat">
              <dd>{data.stats.gradedCount}</dd>
              <dt>Tugas Dinilai</dt>
            </div>
            <div className="stat">
              <dd>
                {data.stats.averageScore !== null
                  ? data.stats.averageScore.toFixed(2)
                  : '–'}
              </dd>
              <dt>Rata-rata Nilai</dt>
            </div>
          </dl>

          <div className="two-col">
            {/* Tugas dengan Tenggat Terdekat */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Tugas dengan Tenggat Terdekat</h2>
                <Link href="/assignments" className="text-sm font-medium hover:underline">
                  Semua tugas &rarr;
                </Link>
              </div>

              {data.upcomingAssignments.length === 0 ? (
                <p className="empty">
                  Tidak ada tugas aktif dengan tenggat mendatang saat ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.upcomingAssignments.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
                    >
                      <div className="space-y-1">
                        <Link
                          href={`/assignments/${item.id}`}
                          className="font-semibold text-slate-900 hover:text-[#0f3d33] hover:underline"
                        >
                          {item.title}
                        </Link>
                        <div className="text-xs text-slate-600">
                          {item.class.name}
                        </div>
                        <div className="muted small">
                          Tenggat: {formatDateTime(item.deadline)}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`badge ${
                            item.submitted ? 'badge-student' : ''
                          }`}
                        >
                          {item.submitted
                            ? 'Sudah dikumpulkan'
                            : 'Belum dikumpulkan'}
                        </span>
                        {item.score !== null && (
                          <span className="text-xs font-semibold text-[#0f3d33]">
                            Skor: {item.score}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Nilai Terbaru */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Nilai Terbaru</h2>
                <Link href="/grades" className="text-sm font-medium hover:underline">
                  Lihat semua nilai &rarr;
                </Link>
              </div>

              {data.recentGrades.length === 0 ? (
                <p className="empty">
                  Belum ada tugas yang dinilai oleh dosen.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.recentGrades.map((grade) => (
                    <li
                      key={grade.id}
                      className="flex items-start justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <Link
                          href={`/classes/${grade.submission.assignment.class.id}`}
                          className="text-xs font-semibold text-[#0f3d33] hover:underline"
                        >
                          {grade.submission.assignment.class.name}
                        </Link>
                        <div className="font-semibold text-slate-900">
                          {grade.submission.assignment.title}
                        </div>
                        {grade.feedback && (
                          <p className="line-clamp-2 text-xs text-slate-600">
                            &ldquo;{grade.feedback}&rdquo;
                          </p>
                        )}
                        <div className="muted small">
                          Dinilai oleh {grade.grader.name} ·{' '}
                          {formatDateTime(grade.gradedAt)}
                        </div>
                      </div>
                      <span className="badge badge-student shrink-0 text-sm">
                        {grade.score}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="two-col">
            {/* Kelas yang Diikuti */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Kelas yang Diikuti</h2>
                <Link href="/my-classes" className="text-sm font-medium hover:underline">
                  Lihat semua &rarr;
                </Link>
              </div>

              {data.classes.length === 0 ? (
                <p className="empty">
                  Anda belum terdaftar di kelas mana pun.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 transition hover:border-[#0f3d33]/40"
                    >
                      <Link
                        href={`/classes/${cls.id}`}
                        className="font-bold text-[#0f3d33] hover:underline"
                      >
                        {cls.name}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {cls.description || 'Tidak ada deskripsi kelas.'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                        <span>Dosen: {cls.lecturer.name}</span>
                        <span>{cls._count.materials} Materi</span>
                        <span>{cls._count.assignments} Tugas</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Materi Terbaru */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Materi Terbaru</h2>
                <Link href="/materials" className="text-sm font-medium hover:underline">
                  Semua materi &rarr;
                </Link>
              </div>

              {data.recentMaterials.length === 0 ? (
                <p className="empty">
                  Belum ada materi pembelajaran di kelas yang Anda ikuti.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.recentMaterials.map((material) => (
                    <li
                      key={material.id}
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
                        Unduh
                      </a>
                    </li>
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
