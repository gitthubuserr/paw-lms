'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RoleGate } from '@/components/RoleGate';
import { CardGridSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';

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

function MyClassesContent() {
  const [items, setItems] = useState<EnrolledClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function fetchMyClasses() {
      setLoading(true);
      setError('');
      try {
        const res = await request<EnrolledClassItem[]>(
          '/enrollments/my-classes',
        );
        if (!cancelled) {
          setItems(res.data ?? []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setItems([]);
          setError(errorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchMyClasses();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="page-head">
        <div>
          <h1>Kelas Saya</h1>
          <p className="muted">
            Daftar mata kuliah yang sedang Anda ikuti sebagai mahasiswa.
          </p>
        </div>
        <Link href="/classes" className="btn">
          Lihat Semua Kelas
        </Link>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={4} cols={2} />
      ) : items.length === 0 ? (
        <div className="panel empty space-y-2">
          <p className="font-semibold text-slate-800">
            Anda belum terdaftar di kelas mana pun.
          </p>
          <p className="muted small">
            Hubungi dosen pengampu atau administrator untuk mendaftarkan akun Anda ke kelas.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
              className="panel flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:border-[#0f3d33]/35 hover:shadow-sm"
            >
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  {item.class.name}
                </h2>
                <p className="line-clamp-2 text-sm text-slate-600">
                  {item.class.description || 'Tidak ada deskripsi kelas.'}
                </p>
                <p className="text-xs text-slate-500">
                  Dosen:{' '}
                  <strong className="text-slate-800">
                    {item.class.lecturer.name}
                  </strong>{' '}
                  • {item.class._count.enrollments} Peserta
                </p>
              </div>

              <Link
                href={`/classes/${item.class.id}`}
                className="btn btn-primary text-center"
              >
                Masuk Kelas &rarr;
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MyClassesPage() {
  return (
    <RoleGate roles={['STUDENT']}>
      <MyClassesContent />
    </RoleGate>
  );
}
