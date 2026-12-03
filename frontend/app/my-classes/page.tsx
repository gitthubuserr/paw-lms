'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

interface EnrolledClassItem {
  id: number;
  enrolledAt: string;
  class: {
    id: number;
    name: string;
    description: string | null;
    lecturer: {
      id: number;
      name: string;
      email: string;
    };
    _count: {
      enrollments: number;
    };
  };
}

export default function MyClassesPage() {
  const [studentId, setStudentId] = useState<number>(2);
  const [items, setItems] = useState<EnrolledClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMyClasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/enrollments/my-classes`, {
        headers: {
          'x-user-id': String(studentId),
          'x-user-role': 'STUDENT',
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal memuat kelas saya');
      setItems(data);
    } catch (err: any) {
      setItems([]);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchMyClasses();
  }, [fetchMyClasses]);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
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
            <Link href="/classes" className="transition hover:text-white">
              Daftar Kelas
            </Link>
            <Link href="/my-classes" className="font-medium text-white">
              Kelas Saya
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-5xl space-y-6 px-6 py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-white">Kelas Saya</h1>
            <p className="text-sm text-slate-400">
              Daftar mata kuliah yang sedang kamu ikuti sebagai mahasiswa
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
            <span>Simulasi ID Mahasiswa:</span>
            <input
              type="number"
              min={1}
              value={studentId}
              onChange={(e) => setStudentId(Number(e.target.value))}
              className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">Memuat daftar kelas...</p>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center space-y-2">
            <p className="font-medium text-slate-200">
              Kamu belum terdaftar di kelas manapun.
            </p>
            <p className="text-xs text-slate-400">
              Tambahkan mahasiswa ini terlebih dahulu melalui tab Peserta di menu Daftar Kelas.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-white">
                    {item.class.name}
                  </h2>
                  <p className="line-clamp-2 text-sm text-slate-400">
                    {item.class.description || 'Tidak ada deskripsi kelas.'}
                  </p>
                  <p className="pt-1 text-xs text-slate-400">
                    Dosen:{' '}
                    <span className="font-medium text-slate-200">
                      {item.class.lecturer.name}
                    </span>{' '}
                    • {item.class._count.enrollments} Peserta
                  </p>
                </div>

                <Link
                  href={`/classes/${item.class.id}`}
                  className="inline-block w-full rounded-lg bg-emerald-500 px-4 py-2 text-center text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  Masuk Kelas →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}