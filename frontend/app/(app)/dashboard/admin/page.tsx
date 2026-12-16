'use client';

import { Users } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { StatSkeleton } from '@/components/Skeleton';
import { errorMessage } from '@/services/api';
import { usersService } from '@/services/users';

interface Counts {
  students: number;
  lecturers: number;
  admins: number;
  inactive: number;
}

const CHART_COLORS = ['#0f3d33', '#1d7a4f', '#e3a008', '#94a3b8'];

export default function AdminHome() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      usersService.list({ role: 'STUDENT', isActive: true, limit: 1 }),
      usersService.list({ role: 'LECTURER', isActive: true, limit: 1 }),
      usersService.list({ role: 'ADMIN', isActive: true, limit: 1 }),
      usersService.list({ isActive: false, limit: 1 }),
    ])
      .then(([s, l, a, i]) => {
        if (!cancelled) {
          setCounts({
            students: s.meta.total,
            lecturers: l.meta.total,
            admins: a.meta.total,
            inactive: i.meta.total,
          });
        }
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = counts
    ? [
        { label: 'Mahasiswa Aktif', value: counts.students, color: CHART_COLORS[0] },
        { label: 'Dosen Aktif', value: counts.lecturers, color: CHART_COLORS[1] },
        { label: 'Administrator Aktif', value: counts.admins, color: CHART_COLORS[2] },
        { label: 'Akun Nonaktif', value: counts.inactive, color: CHART_COLORS[3] },
      ]
    : [];

  const totalChart = stats.reduce((acc, s) => acc + s.value, 0);
  const chartData = stats.filter((s) => s.value > 0);

  return (
    <div className="space-y-6">
      <header className="page-head">
        <div>
          <h1>Beranda administrator</h1>
          <p className="muted">
            Ringkasan komposisi akun pengguna dan status keaktifan sistem.
          </p>
        </div>
        <Link href="/dashboard/admin/users" className="btn btn-primary">
          <Users size={16} aria-hidden="true" />
          <span>Kelola pengguna</span>
        </Link>
      </header>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {!counts && !error ? (
        <div className="space-y-6">
          <StatSkeleton count={4} />
          <div className="panel space-y-3">
            <div className="skeleton-box h-5 w-48" />
            <div className="skeleton-box h-64 w-full" />
          </div>
        </div>
      ) : counts ? (
        <>
          <dl className="stats">
            {stats.map((s, idx) => (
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

          <motion.section
            className="panel space-y-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.12 }}
          >
            <div>
              <h2>Komposisi Pengguna</h2>
              <p className="muted small">
                Distribusi peran aktif serta akun nonaktif di PAW LMS.
              </p>
            </div>

            {totalChart === 0 ? (
              <p className="empty">Belum ada data pengguna untuk ditampilkan.</p>
            ) : (
              <div className="grid items-center gap-6 md:grid-cols-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="value"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={3}
                      >
                        {chartData.map((entry) => (
                          <Cell key={entry.label} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [`${value} akun`, 'Jumlah']}
                        contentStyle={{
                          borderRadius: '8px',
                          borderColor: '#d5dedb',
                          fontSize: '0.85rem',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <ul className="space-y-3">
                  {stats.map((item) => {
                    const pct =
                      totalChart > 0
                        ? Math.round((item.value / totalChart) * 100)
                        : 0;
                    return (
                      <li
                        key={item.label}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-800">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          <strong className="text-sm text-slate-900">
                            {item.value}
                          </strong>
                          <span>({pct}%)</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </motion.section>
        </>
      ) : null}
    </div>
  );
}
