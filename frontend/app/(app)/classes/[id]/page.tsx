'use client';

import { Download, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import EnrollmentManager from '@/components/EnrollmentManager';
import { DetailSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';

interface ClassDetail {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
  lecturer: {
    id: number;
    name: string;
    email: string;
  };
  enrollments: {
    id: number;
    student: { id: number; name: string; email: string };
  }[];
  materials: { id: number; title: string; fileUrl: string }[];
  assignments: { id: number; title: string; deadline: string }[];
}

type TabKey = 'overview' | 'students' | 'materials' | 'assignments';

function ClassDetailContent() {
  const { user } = useAuth();
  const params = useParams();
  const id = params.id;
  const [data, setData] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [reloadTick, setReloadTick] = useState(0);

  const refreshClassDetail = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function loadDetail() {
      try {
        const res = await request<ClassDetail>(`/classes/${String(id)}`);
        if (!cancelled) {
          setData(res.data);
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

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [id, reloadTick]);

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  if (loading) {
    return <DetailSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="panel space-y-3">
        <div className="notice notice-danger" role="alert">
          {error || 'Data kelas tidak tersedia'}
        </div>
        <Link href="/classes" className="btn">
          &larr; Kembali ke Daftar Kelas
        </Link>
      </div>
    );
  }

  const enrollments = data.enrollments ?? [];
  const materials = data.materials ?? [];
  const assignments = data.assignments ?? [];
  const canManageClass =
    user?.role === 'ADMIN' ||
    (user?.role === 'LECTURER' && data.lecturer.id === user.id);

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: 'overview', label: 'Ringkasan' },
    { key: 'students', label: 'Peserta', count: enrollments.length },
    { key: 'materials', label: 'Materi', count: materials.length },
    { key: 'assignments', label: 'Tugas', count: assignments.length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/classes" className="text-sm font-medium hover:underline">
          &larr; Kembali ke Daftar Kelas
        </Link>
      </div>

      {/* Kartu Informasi Utama Kelas */}
      <div className="panel space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
          <h1>{data.name}</h1>
          {data.createdAt && (
            <span className="muted small">
              Dibuat {formatDate(data.createdAt)}
            </span>
          )}
        </div>

        <p className="text-sm leading-relaxed text-slate-700">
          {data.description || 'Tidak ada deskripsi kelas.'}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 text-sm text-slate-600">
          <div>
            Dosen Pengampu:{' '}
            <strong className="text-slate-900">{data.lecturer.name}</strong>{' '}
            <span className="text-slate-500">({data.lecturer.email})</span>
          </div>
          <div className="flex gap-4 text-xs font-medium text-slate-600">
            <span>{enrollments.length} Peserta</span>
            <span>{materials.length} Materi</span>
            <span>{assignments.length} Tugas</span>
          </div>
        </div>
      </div>

      {/* Navigasi Tab Modul dengan garis bawah layoutId */}
      <div
        role="tablist"
        aria-label="Tab detail kelas"
        className="flex gap-1 overflow-x-auto border-b border-slate-200"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition ${
                isActive
                  ? 'text-[#0f3d33]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    isActive
                      ? 'bg-[#e6f4ec] text-[#0f3d33]'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {isActive && (
                <motion.span
                  layoutId="class-detail-tab"
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#0f3d33]"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Konten Tab dengan AnimatePresence */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          {activeTab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="panel flex flex-col justify-between gap-4">
                <div>
                  <h2>Peserta ({enrollments.length})</h2>
                  {enrollments.length === 0 ? (
                    <p className="muted small">Belum ada mahasiswa terdaftar.</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {enrollments.slice(0, 5).map((e) => (
                        <li key={e.id}>{e.student.name}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('students')}
                  className="link-btn text-left"
                >
                  Lihat semua peserta &rarr;
                </button>
              </div>

              <div className="panel flex flex-col justify-between gap-4">
                <div>
                  <h2>Materi ({materials.length})</h2>
                  {materials.length === 0 ? (
                    <p className="muted small">Belum ada materi diunggah.</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {materials.slice(0, 5).map((m) => (
                        <li key={m.id}>{m.title}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('materials')}
                  className="link-btn text-left"
                >
                  Lihat semua materi &rarr;
                </button>
              </div>

              <div className="panel flex flex-col justify-between gap-4">
                <div>
                  <h2>Tugas ({assignments.length})</h2>
                  {assignments.length === 0 ? (
                    <p className="muted small">Belum ada tugas dibuat.</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {assignments.slice(0, 5).map((a) => (
                        <li key={a.id}>{a.title}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('assignments')}
                  className="link-btn text-left"
                >
                  Lihat semua tugas &rarr;
                </button>
              </div>
            </div>
          )}

          {activeTab === 'students' && (
            <EnrollmentManager
              key={data.id}
              classId={data.id}
              lecturerId={data.lecturer.id}
              onEnrollmentChanged={refreshClassDetail}
            />
          )}

          {activeTab === 'materials' && (
            <div className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Materi Pembelajaran</h2>
                {canManageClass && (
                  <Link
                    href={`/materials?classId=${data.id}`}
                    className="btn btn-primary"
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Upload / Kelola Materi</span>
                  </Link>
                )}
              </div>

              {materials.length === 0 ? (
                <p className="empty">
                  Belum ada materi yang diunggah untuk kelas ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {materials.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <Link
                        href={`/materials/${m.id}`}
                        className="font-semibold text-slate-900 hover:text-[#0f3d33] hover:underline"
                      >
                        {m.title}
                      </Link>
                      <a
                        href={`/api/materials/${m.id}/download`}
                        className="btn shrink-0"
                      >
                        <Download size={14} aria-hidden="true" />
                        <span>Unduh</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'assignments' && (
            <div className="panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Daftar Tugas</h2>
                <div className="flex flex-wrap gap-2">
                  {canManageClass && (
                    <Link
                      href={`/assignments?classId=${data.id}`}
                      className="btn btn-primary"
                    >
                      + Kelola Tugas
                    </Link>
                  )}
                  <Link href="/grades" className="btn">
                    Buka Penilaian
                  </Link>
                </div>
              </div>

              {assignments.length === 0 ? (
                <p className="empty">
                  Belum ada tugas yang dibuat untuk kelas ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {assignments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <Link
                        href={`/assignments/${a.id}`}
                        className="font-semibold text-slate-900 hover:text-[#0f3d33] hover:underline"
                      >
                        {a.title}
                      </Link>
                      <span className="muted small">
                        Tenggat: {formatDateTime(a.deadline)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export default function ClassDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ClassDetailContent />
    </Suspense>
  );
}
