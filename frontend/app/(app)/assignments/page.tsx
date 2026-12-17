'use client';

import { ClipboardList, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { CardGridSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';
import { AssignmentItem, assignmentsService } from '@/services/assignments';

interface ClassOption {
  id: number;
  name: string;
  lecturerId: number;
}

interface EnrollmentClassOption {
  id: number;
  class: ClassOption;
}

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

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

function AssignmentsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialClassId = searchParams.get('classId') ?? 'ALL';

  const isAdmin = user?.role === 'ADMIN';
  const isLecturer = user?.role === 'LECTURER';
  const isStudent = user?.role === 'STUDENT';
  const canManage = isAdmin || isLecturer;

  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState(initialClassId);

  // Form buat / edit tugas
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formClassId, setFormClassId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formScrollTick, setFormScrollTick] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // Modal konfirmasi hapus
  const [deletingAssignment, setDeletingAssignment] =
    useState<AssignmentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let ignore = false;

    async function loadData() {
      setLoading(true);
      try {
        const classesPromise =
          user?.role === 'STUDENT'
            ? request<EnrollmentClassOption[]>('/enrollments/my-classes').then(
                (res) => (res.data ?? []).map((e) => e.class),
              )
            : request<ClassOption[]>('/classes').then((res) => {
                const list = res.data ?? [];
                return user?.role === 'LECTURER'
                  ? list.filter((c) => c.lecturerId === user.id)
                  : list;
              });

        const [assignmentList, classList] = await Promise.all([
          assignmentsService.list(),
          classesPromise,
        ]);

        if (ignore) return;
        setAssignments(assignmentList ?? []);
        setClasses(classList);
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

    void loadData();
    return () => {
      ignore = true;
    };
  }, [user, refreshKey]);

  useEffect(() => {
    if (!isFormOpen) return;

    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        titleInputRef.current?.focus({ preventScroll: true });
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      if (frame2) cancelAnimationFrame(frame2);
    };
  }, [isFormOpen, formScrollTick]);

  const openCreateForm = () => {
    if (!canManage) return;
    const defaultClass =
      selectedClassFilter !== 'ALL'
        ? selectedClassFilter
        : classes[0]
          ? String(classes[0].id)
          : '';
    setEditingId(null);
    setFormClassId(defaultClass);
    setTitle('');
    setDescription('');
    setDeadline('');
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
  };

  const openEditForm = (item: AssignmentItem) => {
    if (!canManage) return;
    setEditingId(item.id);
    setFormClassId(String(item.classId));
    setTitle(item.title);
    setDescription(item.description ?? '');
    setDeadline(toDateTimeLocalValue(item.deadline));
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;

    if (!title.trim() || !deadline) {
      setError('Judul tugas dan batas pengumpulan wajib diisi.');
      return;
    }

    const parsedDate = new Date(deadline);
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Format tanggal batas pengumpulan tidak valid.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      if (editingId) {
        await assignmentsService.update(editingId, {
          title: title.trim(),
          description: description.trim(),
          deadline: parsedDate.toISOString(),
        });
        toast.success(`Tugas "${title.trim()}" berhasil diperbarui.`);
      } else {
        if (!formClassId) {
          setError('Pilih kelas terlebih dahulu.');
          setSubmitting(false);
          return;
        }
        await assignmentsService.create({
          classId: Number(formClassId),
          title: title.trim(),
          description: description.trim() || undefined,
          deadline: parsedDate.toISOString(),
        });
        toast.success(`Tugas "${title.trim()}" berhasil dibuat.`);
      }

      setIsFormOpen(false);
      setRefreshKey((n) => n + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!canManage || !deletingAssignment) return;

    setDeleting(true);
    setError('');
    try {
      await assignmentsService.remove(deletingAssignment.id);
      toast.success(`Tugas "${deletingAssignment.title}" berhasil dihapus.`);
      setDeletingAssignment(null);
      setRefreshKey((n) => n + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setDeletingAssignment(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = assignments.filter((item) => {
    const matchesClass =
      selectedClassFilter === 'ALL' ||
      String(item.classId) === selectedClassFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.description ?? '').toLowerCase().includes(q) ||
      item.class.name.toLowerCase().includes(q);
    return matchesClass && matchesSearch;
  });

  const now = new Date();

  return (
    <div className="space-y-6">
      <div className="page-head">
        <div>
          <h1>Daftar Tugas</h1>
          <p className="muted">
            {isStudent
              ? 'Pantau tenggat waktu dan kumpulkan jawaban tugas pada kelas yang Anda ikuti.'
              : 'Buat, perbarui, dan pantau pengumpulan tugas mahasiswa pada kelas Anda.'}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateForm}
            disabled={classes.length === 0}
            className="btn btn-primary"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Buat Tugas</span>
          </button>
        )}
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      <AnimatePresence initial={false}>
        {canManage && isFormOpen && (
          <motion.form
            ref={formRef}
            key="assignment-form"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleSubmit}
            className="panel scroll-mt-6 space-y-4"
          >
            <h2>{editingId ? 'Edit Tugas' : 'Buat Tugas Baru'}</h2>

            {!editingId && (
              <label className="field">
                <span>Kelas *</span>
                <select
                  required
                  value={formClassId}
                  onChange={(e) => setFormClassId(e.target.value)}
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={String(cls.id)}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field">
              <span>Judul Tugas *</span>
              <input
                ref={titleInputRef}
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Tugas 2: Implementasi Autentikasi JWT"
              />
            </label>

            <label className="field">
              <span>Deskripsi / Instruksi</span>
              <textarea
                rows={3}
                maxLength={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan ketentuan, format file, atau rubrik penilaian..."
              />
            </label>

            <label className="field">
              <span>Batas Pengumpulan *</span>
              <input
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                disabled={submitting}
                className="btn"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
              >
                {submitting
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan'
                    : 'Simpan Tugas'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="panel flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari judul tugas, deskripsi, atau kelas..."
          className="flex-1"
        />

        <select
          value={selectedClassFilter}
          onChange={(e) => setSelectedClassFilter(e.target.value)}
          className="sm:w-64"
        >
          <option value="ALL">Semua Kelas</option>
          {classes.map((cls) => (
            <option key={cls.id} value={String(cls.id)}>
              {cls.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <CardGridSkeleton count={4} cols={2} />
      ) : filtered.length === 0 ? (
        <div className="panel empty">
          {assignments.length === 0
            ? 'Belum ada tugas yang tersedia.'
            : 'Tidak ada tugas yang sesuai dengan filter pencarian.'}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item, idx) => {
            const isPastDeadline = new Date(item.deadline) < now;
            const mySub = item.mySubmission;
            const isOwnClass =
              isAdmin || (isLecturer && item.class.lecturerId === user?.id);

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
                className="panel flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:border-[#0f3d33]/35 hover:shadow-sm"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/classes/${item.class.id}`}
                      className="text-xs font-semibold text-[#0f3d33] hover:underline"
                    >
                      {item.class.name}
                    </Link>

                    {isStudent ? (
                      mySub?.grade ? (
                        <span className="badge badge-student">
                          Dinilai: {mySub.grade.score}
                        </span>
                      ) : mySub ? (
                        <span className="badge badge-student">
                          Sudah Dikumpulkan
                        </span>
                      ) : isPastDeadline ? (
                        <span className="badge badge-admin">
                          Tenggat Terlewat
                        </span>
                      ) : (
                        <span className="badge">Belum Dikumpulkan</span>
                      )
                    ) : (
                      <span className="badge">
                        {item._count.submissions} Pengumpulan
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f4ec] text-[#0f3d33]">
                      <ClipboardList size={16} aria-hidden="true" />
                    </span>
                    <Link
                      href={`/assignments/${item.id}`}
                      className="block text-lg font-bold leading-snug text-slate-900 hover:text-[#0f3d33] hover:underline"
                    >
                      {item.title}
                    </Link>
                  </div>

                  {item.description && (
                    <p className="line-clamp-2 text-sm text-slate-600">
                      {item.description}
                    </p>
                  )}

                  <div className="space-y-0.5 text-xs text-slate-500">
                    <p>
                      Batas Pengumpulan:{' '}
                      <strong
                        className={
                          isPastDeadline ? 'text-red-700' : 'text-slate-800'
                        }
                      >
                        {formatDateTime(item.deadline)}
                      </strong>
                    </p>
                    {item.material && (
                      <p>
                        Materi Terkait:{' '}
                        <Link
                          href={`/materials/${item.material.id}`}
                          className="text-[#0f3d33] hover:underline"
                        >
                          {item.material.title}
                        </Link>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                  <Link
                    href={`/assignments/${item.id}`}
                    className="btn btn-primary"
                  >
                    {isStudent
                      ? mySub
                        ? 'Lihat / Ubah Pengumpulan'
                        : 'Kumpulkan Tugas'
                      : 'Lihat Pengumpulan'}
                  </Link>

                  {isOwnClass && (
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
                        onClick={() => setDeletingAssignment(item)}
                        className="link-btn danger"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={deletingAssignment !== null}
        variant="danger"
        title="Hapus tugas permanen?"
        description={
          <>
            Yakin ingin menghapus tugas{' '}
            <strong>{deletingAssignment?.title}</strong>? Seluruh pengumpulan
            dan nilai untuk tugas ini akan ikut terhapus permanen.
          </>
        }
        confirmLabel="Ya, Hapus Tugas"
        loading={deleting}
        onCancel={() => setDeletingAssignment(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default function AssignmentsPage() {
  return (
    <Suspense fallback={<CardGridSkeleton count={4} cols={2} />}>
      <AssignmentsContent />
    </Suspense>
  );
}
