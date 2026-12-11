'use client';

import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { CardGridSkeleton } from '@/components/Skeleton';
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
  const isLecturer = user?.role === 'LECTURER';
  const canCreate = isAdmin;

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pencarian dan filter
  const [searchQuery, setSearchQuery] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState<string>('ALL');

  // Form tambah dan edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lecturerId, setLecturerId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);

  // Modal konfirmasi hapus
  const [deletingClass, setDeletingClass] = useState<ClassItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  // Mengambil data kelas
  useEffect(() => {
    let ignore = false;

    async function loadClasses() {
      setLoading(true);

      try {
        const classesPromise = request<ClassItem[]>('/classes');

        const lecturersPromise =
          user?.role === 'ADMIN'
            ? request<Lecturer[]>('/classes/lecturers')
            : Promise.resolve({ data: [] as Lecturer[] });

        const [classesRes, lecturersRes] = await Promise.all([
          classesPromise,
          lecturersPromise,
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
  }, [refreshKey, user?.role]);

  const canManageClass = (item: ClassItem) =>
    isAdmin || (isLecturer && item.lecturerId === user?.id);

  const openCreateForm = () => {
    if (!canCreate) return;

    setEditingId(null);
    setName('');
    setDescription('');
    setLecturerId(lecturers[0]?.id ?? '');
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
    if (!editingId && !canCreate) return;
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
        toast.success(`Kelas "${payload.name}" berhasil diperbarui.`);
      } else {
        await request('/classes', {
          method: 'POST',
          body: payload,
        });
        toast.success(`Kelas "${payload.name}" berhasil dibuat.`);
      }

      setIsFormOpen(false);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingClass) return;

    setDeleting(true);
    setError('');

    try {
      await request(`/classes/${deletingClass.id}`, {
        method: 'DELETE',
      });
      toast.success(`Kelas "${deletingClass.name}" berhasil dihapus.`);
      setDeletingClass(null);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setDeletingClass(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredClasses = classes.filter((item) => {
    if (isLecturer && item.lecturerId !== user?.id) {
      return false;
    }

    const query = searchQuery.toLowerCase().trim();

    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      Boolean(
        item.description && item.description.toLowerCase().includes(query),
      );

    const matchesLecturer =
      !isAdmin ||
      lecturerFilter === 'ALL' ||
      item.lecturerId === Number(lecturerFilter);

    return matchesSearch && matchesLecturer;
  });

  const isFiltering =
    searchQuery.trim() !== '' || (isAdmin && lecturerFilter !== 'ALL');

  return (
    <div className="space-y-6">
      {/* Header halaman */}
      <div className="page-head">
        <div>
          {isAdmin ? (
            <>
              <h1>Daftar Kelas</h1>
              <p className="muted">
                Kelola daftar mata kuliah dan dosen pengampu.
              </p>
            </>
          ) : isLecturer ? (
            <>
              <h1>Mata Kuliah yang Diampu</h1>
              <p className="muted">
                Daftar mata kuliah yang menjadi tanggung jawab Anda.
              </p>
            </>
          ) : (
            <>
              <h1>Daftar Mata Kuliah</h1>
              <p className="muted">
                Jelajahi daftar mata kuliah yang tersedia.
              </p>
            </>
          )}
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateForm}
            className="btn btn-primary"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Tambah Kelas</span>
          </button>
        )}
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {/* Form tambah dan edit dengan AnimatePresence */}
      <AnimatePresence initial={false}>
        {isFormOpen && (canCreate || editingId !== null) && (
          <motion.form
            onSubmit={handleSubmit}
            className="panel space-y-4 overflow-hidden"
            initial={{ opacity: 0, height: 0, y: -8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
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

            {isAdmin && (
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
          </motion.form>
        )}
      </AnimatePresence>

      {/* Pencarian dan filter */}
      <div className="panel flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama atau deskripsi mata kuliah..."
          className="flex-1"
        />

        {isAdmin && (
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
        )}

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

      {/* Daftar mata kuliah */}
      {loading ? (
        <CardGridSkeleton count={4} cols={2} />
      ) : filteredClasses.length === 0 ? (
        <div className="panel empty">
          {isLecturer
            ? 'Anda belum memiliki mata kuliah yang diampu.'
            : isFiltering
              ? 'Tidak ada mata kuliah yang sesuai dengan pencarian atau filter.'
              : 'Belum ada mata kuliah.'}

          {canCreate && !isFiltering && (
            <p className="mt-1">
              Klik tombol &quot;Tambah Kelas&quot; untuk melanjutkan.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredClasses.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
              className="panel flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:border-[#0f3d33]/35 hover:shadow-sm"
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
                      onClick={() => setDeletingClass(item)}
                      className="link-btn danger"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={deletingClass !== null}
        variant="danger"
        title="Hapus kelas permanen?"
        description={
          <>
            Yakin ingin menghapus kelas{' '}
            <strong>{deletingClass?.name}</strong>? Seluruh peserta, materi,
            tugas, dan nilai di dalam kelas ini akan ikut terhapus permanen.
          </>
        }
        confirmLabel="Ya, Hapus Kelas"
        loading={deleting}
        onCancel={() => setDeletingClass(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
