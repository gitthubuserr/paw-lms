'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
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
            Kelola Kelas
          </Link>
          <Link href="/materials" className="btn">
            Materi
          </Link>
          <Link href="/assignments" className="btn">
            Tugas
          </Link>
          <Link href="/grades" className="btn">
            Penilaian
          </Link>
        </div>
      </header>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="muted">Memuat ringkasan beranda dosen...</p>
      ) : !data ? null : (
        <>
          {/* 4 Kartu Statistik */}
          <dl className="stats">
            <div className="stat">
              <dd>{data.stats.totalClasses}</dd>
              <dt>Kelas Diampu</dt>
            </div>
            <div className="stat">
              <dd>{data.stats.totalStudents}</dd>
              <dt>Total Mahasiswa</dt>
            </div>
            <div className="stat">
              <dd>{data.stats.totalMaterials}</dd>
              <dt>Total Materi</dt>
            </div>
            <div className="stat">
              <dd>{data.stats.pendingGradingCount}</dd>
              <dt>Perlu Dinilai</dt>
            </div>
          </dl>

          {/* Tugas Perlu Dinilai */}
          <section className="panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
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

            {data.pendingSubmissions.length === 0 ? (
              <p className="empty">
                Semua pengumpulan tugas mahasiswa sudah dinilai.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {data.pendingSubmissions.map((item) => (
                  <li
                    key={item.id}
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
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="two-col">
            {/* Kelas yang Anda Ampu */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Kelas yang Anda Ampu</h2>
                <Link href="/classes" className="text-sm font-medium hover:underline">
                  Lihat semua &rarr;
                </Link>
              </div>

              {data.classes.length === 0 ? (
                <p className="empty">
                  Anda belum mengampu kelas mana pun. Hubungi administrator untuk penugasan mata kuliah.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 transition hover:border-[#0f3d33]/40"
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
                  Kelola materi &rarr;
                </Link>
              </div>

              {data.recentMaterials.length === 0 ? (
                <p className="empty">
                  Belum ada materi yang diunggah pada kelas Anda.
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
