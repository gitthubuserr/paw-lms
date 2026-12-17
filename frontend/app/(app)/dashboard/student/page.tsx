'use client';

import {
  Award,
  ClipboardList,
  Clock,
  Download,
  FileText,
  GraduationCap,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useAuth } from '@/components/AuthProvider';
import { CardGridSkeleton, StatSkeleton } from '@/components/Skeleton';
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

function getRelativeCountdown(
  deadlineStr: string,
  nowMs: number,
): { label: string; urgent: boolean } | null {
  if (!nowMs) return null;
  const diffMs = new Date(deadlineStr).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs < 0) return null;

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return { label: `Sisa ${mins} menit`, urgent: true };
  }
  if (hours < 24) {
    return { label: `Sisa ${hours} jam`, urgent: true };
  }
  const days = Math.ceil(hours / 24);
  return { label: `Sisa ${days} hari`, urgent: false };
}

export default function StudentHome() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loadedAt, setLoadedAt] = useState<number>(0);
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
          setLoadedAt(Date.now());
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

  const gradeTrendData = data
    ? [...data.recentGrades]
        .reverse()
        .map((g, idx) => ({
          name:
            g.submission.assignment.title.length > 16
              ? `${g.submission.assignment.title.slice(0, 15)}…`
              : g.submission.assignment.title,
          fullTitle: g.submission.assignment.title,
          className: g.submission.assignment.class.name,
          score: g.score,
          idx: idx + 1,
        }))
    : [];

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
            <GraduationCap size={16} aria-hidden="true" />
            <span>Kelas Saya</span>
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
            <span>Rekap Nilai</span>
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
            <motion.div
              className="stat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0 }}
            >
              <dd>
                <AnimatedNumber value={data.stats.enrolledClassesCount} />
              </dd>
              <dt>Kelas Diikuti</dt>
            </motion.div>
            <motion.div
              className="stat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.05 }}
            >
              <dd>
                <AnimatedNumber value={data.stats.pendingAssignmentsCount} />
              </dd>
              <dt>Tugas Belum Dikumpulkan</dt>
            </motion.div>
            <motion.div
              className="stat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.1 }}
            >
              <dd>
                <AnimatedNumber value={data.stats.gradedCount} />
              </dd>
              <dt>Tugas Dinilai</dt>
            </motion.div>
            <motion.div
              className="stat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.15 }}
            >
              <dd>
                {data.stats.averageScore !== null ? (
                  <AnimatedNumber value={data.stats.averageScore} decimals={2} />
                ) : (
                  '–'
                )}
              </dd>
              <dt>Rata-rata Nilai</dt>
            </motion.div>
          </dl>

          {/* Area Chart Tren Nilai Terbaru */}
          {gradeTrendData.length > 0 && (
            <motion.section
              className="panel space-y-4"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.1 }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2>Tren Nilai Terbaru</h2>
                  <p className="muted small">
                    Perkembangan skor dari {gradeTrendData.length} tugas terakhir yang telah dinilai.
                  </p>
                </div>
                <Link
                  href="/grades"
                  className="text-sm font-medium hover:underline"
                >
                  Lihat rekap lengkap &rarr;
                </Link>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={gradeTrendData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="studentScoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0f3d33" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#0f3d33" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: '#5b6b66' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 12, fill: '#5b6b66' }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        borderColor: '#d5dedb',
                        fontSize: '0.85rem',
                      }}
                      formatter={(value) => [`${value} / 100`, 'Skor']}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as
                          | { fullTitle?: string; className?: string }
                          | undefined;
                        return row?.fullTitle
                          ? `${row.fullTitle} (${row.className ?? ''})`
                          : String(_label ?? '');
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="#0f3d33"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#studentScoreFill)"
                      activeDot={{ r: 6, fill: '#e3a008', stroke: '#0f3d33', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.section>
          )}

          <div className="two-col">
            {/* Tugas dengan Tenggat Terdekat */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Tugas dengan Tenggat Terdekat</h2>
                <Link
                  href="/assignments"
                  className="text-sm font-medium hover:underline"
                >
                  Semua tugas &rarr;
                </Link>
              </div>

              {data.upcomingAssignments.length === 0 ? (
                <p className="empty">
                  Tidak ada tugas aktif dengan tenggat mendatang saat ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.upcomingAssignments.map((item, idx) => {
                    const countdown = getRelativeCountdown(
                      item.deadline,
                      loadedAt,
                    );
                    const isUrgent = Boolean(
                      countdown?.urgent && !item.submitted,
                    );

                    return (
                      <motion.li
                        key={item.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: idx * 0.04 }}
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
                        <div className="flex flex-col items-end gap-1.5">
                          <span
                            className={`badge ${
                              item.submitted ? 'badge-student' : ''
                            }`}
                          >
                            {item.submitted
                              ? 'Sudah dikumpulkan'
                              : 'Belum dikumpulkan'}
                          </span>
                          {countdown && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                isUrgent
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                              }`}
                            >
                              {isUrgent ? (
                                <span
                                  className="h-2 w-2 animate-pulse rounded-full bg-red-500"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock size={12} aria-hidden="true" />
                              )}
                              {countdown.label}
                            </span>
                          )}
                          {item.score !== null && (
                            <span className="text-xs font-semibold text-[#0f3d33]">
                              Skor: {item.score}
                            </span>
                          )}
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Nilai Terbaru */}
            <section className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Nilai Terbaru</h2>
                <Link
                  href="/grades"
                  className="text-sm font-medium hover:underline"
                >
                  Lihat semua nilai &rarr;
                </Link>
              </div>

              {data.recentGrades.length === 0 ? (
                <p className="empty">
                  Belum ada tugas yang dinilai oleh dosen.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.recentGrades.map((grade, idx) => (
                    <motion.li
                      key={grade.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: idx * 0.04 }}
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
                    </motion.li>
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
                <Link
                  href="/my-classes"
                  className="text-sm font-medium hover:underline"
                >
                  Lihat semua &rarr;
                </Link>
              </div>

              {data.classes.length === 0 ? (
                <p className="empty">
                  Anda belum terdaftar di kelas mana pun.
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
                  Semua materi &rarr;
                </Link>
              </div>

              {data.recentMaterials.length === 0 ? (
                <p className="empty">
                  Belum ada materi pembelajaran di kelas yang Anda ikuti.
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
