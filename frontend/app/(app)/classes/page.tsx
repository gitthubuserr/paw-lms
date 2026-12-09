'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { errorMessage, request } from '@/services/api';

interface Lecturer {
  id: number;
  name: string;
  email: string;
  role?: string;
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
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canCreate = user?.role === 'ADMIN' || user?.role === 'LECTURER';

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pencarian & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState<string>('ALL');

  // Form Tambah / Edit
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
      setLoading(true);
      try {
        const [classesRes, lecturersRes] = await Promise.all([
          request<ClassItem[]>('/classes'),
          request<Lecturer[]>('/classes/lecturers'),
        ]);
        if (ignore) return;
        setClasses(classesRes.data ?? []);
        setLecturers(lecturersRes.data ?? []);
        setError('');
      } catch (err: unknown) {
        if (!ignore) {
          setError(errorMessage(err));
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

  const canManageClass = (item: ClassItem) =>
    user?.role === 'ADMIN' ||
    (user?.role === 'LECTURER' && item.lecturerId === user.id);

  const openCreateForm = () => {
    if (!canCreate) return;
    setEditingId(null);
    setName('');
    setDescription('');
    setLecturerId(
      user?.role === 'LECTURER' ? user.id : (lecturers[0]?.id ?? ''),
    );
    setError('');
    setIsFormOpen(true);
  };

  const openEditForm = (item: ClassItem) => {
    if (!canManageClass(item)) return;
    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || '');
    setLecturerId(item.lecturerId);
    setError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (isAdmin && !lecturerId) return;

    setSubmitting(true);
    setError('');
    try {
      const payload: {
        name: string;
        description: string;
        lecturerId?: number;
      } = {
        name: name.trim(),
        description: description.trim(),
      };

      if (isAdmin && lecturerId) {
        payload.lecturerId = Number(lecturerId);
      }

      if (editingId) {
        await request(`/classes/${editingId}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        await request('/classes', {
          method: 'POST',
          body: payload,
        });
      }

      setIsFormOpen(false);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: ClassItem) => {
    if (!canManageClass(item)) return;
    const confirmed = window.confirm(
      `Yakin ingin menghapus kelas "${item.name}"?\n\nPERINGATAN: Seluruh peserta, materi, tugas, dan nilai di dalam kelas ini akan ikut terhapus permanen.`,
    );
    if (!confirmed) return;

    setError('');
    try {
      await request(`/classes/${item.id}`, { method: 'DELETE' });
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  const filteredClasses = classes.filter((item) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      Boolean(item.description && item.description.toLowerCase().includes(query));
    const matchesLecturer =
      lecturerFilter === 'ALL' || item.lecturerId === Number(lecturerFilter);

    return matchesSearch && matchesLecturer;
  });

  const isFiltering = searchQuery.trim() !== '' || lecturerFilter !== 'ALL';

  return (
    <div className="space-y-6">
      <div className="page-head">
        <div>
          <h1>Daftar Kelas</h1>
          <p className="muted">
            {canCreate
              ? 'Kelola daftar mata kuliah dan dosen pengampu.'
              : 'Jelajahi daftar mata kuliah yang tersedia.'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreateForm}
            className="btn btn-primary"
          >
            + Tambah Kelas
          </button>
        )}
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {isFormOpen && canCreate && (
        <form onSubmit={handleSubmit} className="panel space-y-4">
          <h2>{editingId ? 'Edit Informasi Kelas' : 'Buat Kelas Baru'}</h2>

          <label className="field">
            <span>Nama Kelas *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Pemrograman Aplikasi Web"
            />
          </label>

          <label className="field">
            <span>Deskripsi</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat mata kuliah (opsional)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
            />
          </label>

          {isAdmin ? (
            <label className="field">
              <span>Dosen Pengampu *</span>
              <select
                required
                value={lecturerId}
                onChange={(e) =>
                  setLecturerId(e.target.value ? Number(e.target.value) : '')
                }
              >
                <option value="">-- Pilih Dosen --</option>
                {lecturers.map((dosen) => (
                  <option key={dosen.id} value={dosen.id}>
                    {dosen.name} ({dosen.email})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="muted small">
              Dosen pengampu: <strong>{user?.name}</strong> ({user?.email})
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Kelas'}
            </button>
          </div>
        </form>
      )}

      {/* Bar Pencarian & Filter */}
      <div className="panel flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama atau deskripsi kelas..."
          className="flex-1"
        />

        <select
          value={lecturerFilter}
          onChange={(e) => setLecturerFilter(e.target.value)}
          className="sm:w-64"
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
            className="btn"
          >
            Reset
          </button>
        )}
      </div>

      {/* Daftar Kelas */}
      {loading ? (
        <p className="muted">Memuat data kelas...</p>
      ) : classes.length === 0 ? (
        <div className="panel empty">
          Belum ada kelas.
          {canCreate && ' Klik tombol "+ Tambah Kelas" untuk memulai.'}
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="panel empty">
          Tidak ada kelas yang sesuai dengan pencarian atau filter dosen.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredClasses.map((item) => (
            <div
              key={item.id}
              className="panel flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <Link
                  href={`/classes/${item.id}`}
                  className="text-lg font-bold text-[#0f3d33] hover:underline"
                >
                  {item.name}
                </Link>
                <p className="line-clamp-2 text-sm text-slate-600">
                  {item.description || 'Tidak ada deskripsi.'}
                </p>
                <p className="text-xs text-slate-500">
                  Dosen:{' '}
                  <span className="font-semibold text-slate-800">
                    {item.lecturer?.name}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
                <div className="flex gap-3">
                  <span>{item._count?.enrollments ?? 0} Mahasiswa</span>
                  <span>{item._count?.materials ?? 0} Materi</span>
                  <span>{item._count?.assignments ?? 0} Tugas</span>
                </div>
                {canManageClass(item) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="link-btn"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="link-btn danger"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
