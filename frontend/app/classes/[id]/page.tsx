'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import EnrollmentManager from '@/app/Enrollments/EnrollmentManager';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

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
  const params = useParams();
  const id = params.id;
  const [data, setData] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  useEffect(() => {
    if (!id) return;
    fetch(`${API_URL}/classes/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Kelas tidak ditemukan');
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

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
    return (
      <div className="min-h-screen bg-slate-950 p-6 text-sm text-slate-400">
        Memuat detail kelas...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 space-y-3">
        <p className="text-sm text-red-400">{error || 'Data tidak tersedia'}</p>
        <Link
          href="/classes"
          className="text-sm text-emerald-400 hover:underline"
        >
          &larr; Kembali ke Daftar Kelas
        </Link>
      </div>
    );
  }

  const enrollments = data.enrollments ?? [];
  const materials = data.materials ?? [];
  const assignments = data.assignments ?? [];

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: 'overview', label: 'Ringkasan' },
    { key: 'students', label: 'Peserta', count: enrollments.length },
    { key: 'materials', label: 'Materi', count: materials.length },
    { key: 'assignments', label: 'Tugas', count: assignments.length },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="text-base font-semibold tracking-tight text-white">
              PAW LMS
            </span>
          </Link>
          <nav className="flex items-center gap-6 text-sm text-slate-300">
            <Link href="/" className="transition hover:text-white">
              Beranda
            </Link>
            <Link href="/classes" className="font-medium text-white">
              Daftar Kelas
            </Link>
            <Link href="/my-classes" className="transition hover:text-white">
              Kelas Saya
            </Link>
            <Link href="/materials" className="transition hover:text-white">
              Materi
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
        <Link
          href="/classes"
          className="inline-block text-sm text-emerald-400 transition hover:text-emerald-300 hover:underline"
        >
          &larr; Kembali ke Daftar Kelas
        </Link>

        {/* Kartu Informasi Utama Kelas */}
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
            <h1 className="text-2xl font-bold text-white">{data.name}</h1>
            {data.createdAt && (
              <span className="text-xs text-slate-400">
                Dibuat {formatDate(data.createdAt)}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-slate-300">
            {data.description || 'Tidak ada deskripsi kelas.'}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4 text-sm text-slate-400">
            <div>
              Dosen Pengampu:{' '}
              <span className="font-semibold text-white">
                {data.lecturer.name}
              </span>{' '}
              <span className="text-slate-500">({data.lecturer.email})</span>
            </div>
            <div className="flex gap-4 text-xs">
              <span>{enrollments.length} Peserta</span>
              <span>{materials.length} Materi</span>
              <span>{assignments.length} Tugas</span>
            </div>
          </div>
        </div>

        {/* Navigasi Tab Modul */}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-px">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'border-emerald-400 text-emerald-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Konten Tab: Ringkasan */}
        {activeTab === 'overview' && (
          <div className="grid gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div>
                <h2 className="mb-2 font-semibold text-white">
                  Peserta ({enrollments.length})
                </h2>
                {enrollments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Belum ada mahasiswa terdaftar.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-slate-300">
                    {enrollments.slice(0, 5).map((e) => (
                      <li key={e.id}>{e.student.name}</li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                onClick={() => setActiveTab('students')}
                className="mt-4 text-left text-xs text-emerald-400 hover:underline"
              >
                Lihat semua peserta &rarr;
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div>
                <h2 className="mb-2 font-semibold text-white">
                  Materi ({materials.length})
                </h2>
                {materials.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Belum ada materi diunggah.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-slate-300">
                    {materials.slice(0, 5).map((m) => (
                      <li key={m.id}>{m.title}</li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                onClick={() => setActiveTab('materials')}
                className="mt-4 text-left text-xs text-emerald-400 hover:underline"
              >
                Lihat semua materi &rarr;
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div>
                <h2 className="mb-2 font-semibold text-white">
                  Tugas ({assignments.length})
                </h2>
                {assignments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Belum ada tugas dibuat.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-slate-300">
                    {assignments.slice(0, 5).map((a) => (
                      <li key={a.id}>{a.title}</li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                onClick={() => setActiveTab('assignments')}
                className="mt-4 text-left text-xs text-emerald-400 hover:underline"
              >
                Lihat semua tugas &rarr;
              </button>
            </div>
          </div>
        )}

        {/* Konten Tab: Peserta (Slot Integrasi Modul Enrollment - Orang 3) */}
        {activeTab === 'students' && (
          <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Daftar Mahasiswa Terdaftar
              </h2>
              <span className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-400">
                Modul Enrollment
              </span>
            </div>

            {enrollments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Belum ada mahasiswa yang ditambahkan ke kelas ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {enrollments.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center justify-between py-3 text-sm"
                  >
                    <span className="font-medium text-slate-200">
                      {e.student.name}
                    </span>
                    <span className="text-xs text-slate-400">
                      {e.student.email}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Konten Tab: Materi (Terhubung ke Modul Materials - Orang 4) */}
        {activeTab === 'materials' && (
          <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Materi Pembelajaran
              </h2>
              <Link
                href={`/materials?classId=${data.id}`}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                + Upload / Kelola Materi
              </Link>
            </div>

            {materials.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Belum ada materi yang diunggah untuk kelas ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {materials.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between py-3 text-sm"
                  >
                    <Link
                      href={`/materials/${m.id}`}
                      className="font-medium text-slate-200 transition hover:text-emerald-400 hover:underline"
                    >
                      {m.title}
                    </Link>
                    <a
                      href={`${API_URL}/materials/${m.id}/download`}
                      className="text-xs font-medium text-emerald-400 hover:underline"
                    >
                      Unduh Materi
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Konten Tab: Tugas (Slot Integrasi Modul Assignments - Orang 5) */}
        {activeTab === 'assignments' && (
          <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Daftar Tugas
              </h2>
              <span className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-400">
                Modul Tugas
              </span>
            </div>

            {assignments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Belum ada tugas yang dibuat untuk kelas ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {assignments.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between py-3 text-sm"
                  >
                    <span className="font-medium text-slate-200">{a.title}</span>
                    <span className="text-xs text-slate-400">
                      Tenggat: {formatDateTime(a.deadline)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function ClassDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-6 text-sm text-slate-400">
          Memuat detail kelas...
        </div>
      }
    >
      <ClassDetailContent />
    </Suspense>
  );
}