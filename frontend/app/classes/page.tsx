'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

interface Lecturer {
  id: number;
  name: string;
  email: string;
}

interface ClassItem {
  id: number;
  name: string;
  description: string | null;
  lecturerId: number;
  lecturer: Lecturer;
  _count?: {
    enrollments: number;
    assignments: number;
    materials: number;
  };
}

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // State Pencarian & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState<string>('ALL');

  // State Form Tambah / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lecturerId, setLecturerId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function loadClasses() {
      try {
        const [resClasses, resLecturers] = await Promise.all([
          fetch(`${API_URL}/classes`),
          fetch(`${API_URL}/classes/lecturers`),
        ]);
        if (!resClasses.ok) throw new Error('Gagal memuat daftar kelas');
        const classesData: ClassItem[] = await resClasses.json();
        const lecturersData: Lecturer[] = resLecturers.ok
          ? await resLecturers.json()
          : [];
        if (ignore) return;
        setClasses(classesData);
        setLecturers(lecturersData);
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : 'Terjadi kesalahan');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    void loadClasses();

    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  const openCreateForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setLecturerId(lecturers[0]?.id || '');
    setIsFormOpen(true);
  };

  const openEditForm = (item: ClassItem) => {
    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || '');
    setLecturerId(item.lecturerId);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !lecturerId) return;

    setSubmitting(true);
    setError('');
    try {
      const url = editingId
        ? `${API_URL}/classes/${editingId}`
        : `${API_URL}/classes`;
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          lecturerId: Number(lecturerId),
        }),
      });

      if (!res.ok) {
        const errData: { message?: string | string[] } = await res.json();
        const msg = Array.isArray(errData.message)
          ? errData.message.join(', ')
          : errData.message;
        throw new Error(msg || 'Gagal menyimpan data kelas');
      }

      setIsFormOpen(false);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data kelas',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: ClassItem) => {
    const confirmed = window.confirm(
      `Yakin ingin menghapus kelas "${item.name}"?\n\nPERINGATAN: Seluruh peserta, materi, tugas, dan nilai di dalam kelas ini akan ikut terhapus permanen.`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`${API_URL}/classes/${item.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Gagal menghapus kelas');
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kelas');
    }
  };

  // Filter daftar kelas berdasarkan kata kunci & dosen pengampu
  const filteredClasses = classes.filter((item) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      (item.description && item.description.toLowerCase().includes(query));
    const matchesLecturer =
      lecturerFilter === 'ALL' || item.lecturerId === Number(lecturerFilter);

    return matchesSearch && matchesLecturer;
  });

  const isFiltering = searchQuery.trim() !== '' || lecturerFilter !== 'ALL';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Navbar */}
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
            <Link href="/classes" className="font-medium text-white">
              Daftar Kelas
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        {/* Header Halaman */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Manajemen Kelas</h1>
            <p className="text-sm text-slate-400">
              Kelola daftar mata kuliah dan dosen pengampu
            </p>
          </div>
          <button
            onClick={openCreateForm}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            + Tambah Kelas
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Form Tambah / Edit Kelas */}
        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
          >
            <h2 className="text-lg font-semibold text-white">
              {editingId ? 'Edit Informasi Kelas' : 'Buat Kelas Baru'}
            </h2>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-300">
                Nama Kelas *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Pemrograman Aplikasi Web"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-300">
                Deskripsi
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi singkat mata kuliah (opsional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-300">
                Dosen Pengampu *
              </label>
              <select
                required
                value={lecturerId}
                onChange={(e) =>
                  setLecturerId(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="">-- Pilih Dosen --</option>
                {lecturers.map((dosen) => (
                  <option key={dosen.id} value={dosen.id}>
                    {dosen.name} ({dosen.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Kelas'}
              </button>
            </div>
          </form>
        )}

        {/* Bar Pencarian & Filter */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau deskripsi kelas..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <select
            value={lecturerFilter}
            onChange={(e) => setLecturerFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none sm:w-64"
          >
            <option value="ALL">Semua Dosen Pengampu</option>
            {lecturers.map((dosen) => (
              <option key={dosen.id} value={String(dosen.id)}>
                {dosen.name}
              </option>
            ))}
          </select>

          {isFiltering && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setLecturerFilter('ALL');
              }}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
            >
              Reset
            </button>
          )}
        </div>

        {/* Daftar Kelas */}
        {loading ? (
          <p className="text-sm text-slate-400">Memuat data kelas...</p>
        ) : classes.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            Belum ada kelas. Klik tombol{' '}
            <strong className="text-white">+ Tambah Kelas</strong> untuk memulai.
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            Tidak ada kelas yang sesuai dengan pencarian atau filter dosen.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredClasses.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-slate-700"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/classes/${item.id}`}
                      className="text-lg font-semibold text-emerald-400 transition hover:text-emerald-300 hover:underline"
                    >
                      {item.name}
                    </Link>
                  </div>
                  <p className="line-clamp-2 text-sm text-slate-400">
                    {item.description || 'Tidak ada deskripsi.'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Dosen:{' '}
                    <span className="font-medium text-slate-200">
                      {item.lecturer?.name}
                    </span>
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <div className="flex gap-3">
                    <span>{item._count?.enrollments ?? 0} Mahasiswa</span>
                    <span>{item._count?.materials ?? 0} Materi</span>
                    <span>{item._count?.assignments ?? 0} Tugas</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEditForm(item)}
                      className="rounded border border-slate-700 px-2.5 py-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
                      className="rounded border border-red-500/30 px-2.5 py-1 text-red-400 transition hover:bg-red-500/10"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}