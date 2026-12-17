'use client';

import { Plus, UserPlus, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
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

interface Student {
  id: number;
  name: string;
  email: string;
  identityNumber?: string | null;
}

interface Enrollment {
  id: number;
  studentId: number;
  classId: number;
  enrolledAt: string;
  student: Student;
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

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pencarian dan filter
  const [searchQuery, setSearchQuery] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState<string>('ALL');

  // Form tambah dan edit kelas (ADMIN)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lecturerId, setLecturerId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);
  const [formScrollTick, setFormScrollTick] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  // Pengelolaan peserta kelas (ADMIN)
  const [enrollmentClass, setEnrollmentClass] = useState<ClassItem | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<number[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);
  const [enrollmentSubmitting, setEnrollmentSubmitting] = useState(false);
  const [enrollmentScrollTick, setEnrollmentScrollTick] = useState(0);
  const enrollmentPanelRef = useRef<HTMLDivElement | null>(null);

  // Modal konfirmasi hapus kelas & keluarkan mahasiswa
  const [deletingClass, setDeletingClass] = useState<ClassItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [removingEnrollment, setRemovingEnrollment] = useState<Enrollment | null>(null);
  const [removingStudent, setRemovingStudent] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  // Mengambil data kelas dan dosen
  useEffect(() => {
    let ignore = false;

    async function loadClasses() {
      setLoading(true);

      try {
        const classesPromise = request<ClassItem[]>('/classes');
        const lecturersPromise = isAdmin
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
  }, [refreshKey, isAdmin]);

  useEffect(() => {
    if (!isFormOpen) return;

    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        nameInputRef.current?.focus({ preventScroll: true });
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      if (frame2) cancelAnimationFrame(frame2);
    };
  }, [isFormOpen, formScrollTick]);

  useEffect(() => {
    if (!enrollmentClass || enrollmentScrollTick === 0) return;

    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        enrollmentPanelRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      if (frame2) cancelAnimationFrame(frame2);
    };
  }, [enrollmentClass, enrollmentScrollTick]);

  const openCreateForm = () => {
    if (!isAdmin) return;

    setEditingId(null);
    setName('');
    setDescription('');
    setLecturerId(lecturers[0]?.id ?? '');
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
  };

  const openEditForm = (item: ClassItem) => {
    if (!isAdmin) return;

    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || '');
    setLecturerId(item.lecturerId);
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAdmin) return;
    if (!name.trim()) return;
    if (!lecturerId) return;

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        lecturerId: Number(lecturerId),
      };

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
    if (!isAdmin || !deletingClass) return;

    setDeleting(true);
    setError('');

    try {
      await request(`/classes/${deletingClass.id}`, {
        method: 'DELETE',
      });
      toast.success(`Kelas "${deletingClass.name}" berhasil dihapus.`);
      if (enrollmentClass?.id === deletingClass.id) {
        setEnrollmentClass(null);
      }
      setDeletingClass(null);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const openEnrollment = async (item: ClassItem, shouldScroll = true) => {
    if (!isAdmin) return;

    setEnrollmentClass(item);
    if (shouldScroll) {
      setEnrollmentScrollTick((n) => n + 1);
    }
    setEnrollments([]);
    setStudents([]);
    setSelectedStudents([]);
    setStudentSearch('');
    setEnrollmentLoading(true);
    setError('');

    try {
      const [enrollmentRes, studentRes] = await Promise.all([
        request<Enrollment[]>(`/classes/${item.id}/enrollments`),
        request<Student[]>(`/enrollments/class/${item.id}/available-students`),
      ]);

      setEnrollments(enrollmentRes.data ?? []);
      setStudents(studentRes.data ?? []);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setEnrollmentLoading(false);
    }
  };

  const toggleStudent = (studentId: number) => {
    if (!isAdmin) return;

    setSelectedStudents((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId],
    );
  };

  const handleEnroll = async () => {
    if (!isAdmin || !enrollmentClass) return;
    if (selectedStudents.length === 0) return;

    const count = selectedStudents.length;
    setEnrollmentSubmitting(true);
    setError('');

    try {
      await request(`/classes/${enrollmentClass.id}/enrollments`, {
        method: 'POST',
        body: {
          studentIds: selectedStudents,
        },
      });

      toast.success(
        `${count} mahasiswa berhasil didaftarkan ke "${enrollmentClass.name}".`,
      );
      await openEnrollment(enrollmentClass, false);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setEnrollmentSubmitting(false);
    }
  };

  const confirmRemoveStudent = async () => {
    if (!isAdmin || !enrollmentClass || !removingEnrollment) return;

    setRemovingStudent(true);
    setError('');

    try {
      await request(
        `/classes/${enrollmentClass.id}/enrollments/${removingEnrollment.studentId}`,
        {
          method: 'DELETE',
        },
      );

      toast.success(
        `${removingEnrollment.student.name} dikeluarkan dari "${enrollmentClass.name}".`,
      );
      setRemovingEnrollment(null);
      await openEnrollment(enrollmentClass, false);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setRemovingStudent(false);
    }
  };

  // Filter kelas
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

  // Filter mahasiswa kandidat
  const enrolledIds = enrollments.map((item) => item.studentId);

  const availableStudents = students.filter((student) => {
    const query = studentSearch.toLowerCase().trim();

    const matchesSearch =
      student.name.toLowerCase().includes(query) ||
      student.email.toLowerCase().includes(query) ||
      (student.identityNumber ?? '').toLowerCase().includes(query);

    return matchesSearch && !enrolledIds.includes(student.id);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="page-head">
        <div>
          {isAdmin ? (
            <>
              <h1>Daftar Kelas</h1>
              <p className="muted">
                Kelola mata kuliah, dosen, dan peserta kelas.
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

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateForm}
            className="btn btn-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Kelas</span>
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {/* Form kelas hanya untuk ADMIN */}
      <AnimatePresence initial={false}>
        {isAdmin && isFormOpen && (
          <motion.form
            ref={formRef}
            key="class-form"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleSubmit}
            className="panel scroll-mt-6 space-y-4"
          >
            <h2>{editingId ? 'Edit Informasi Kelas' : 'Buat Kelas Baru'}</h2>

            <label className="field">
              <span>Nama Kelas *</span>
              <input
                ref={nameInputRef}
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
                placeholder="Deskripsi singkat mata kuliah"
              />
            </label>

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

      {/* Panel pengelolaan peserta hanya untuk ADMIN */}
      <AnimatePresence initial={false}>
        {enrollmentClass && isAdmin && (
          <motion.div
            ref={enrollmentPanelRef}
            key={`enrollment-panel-${enrollmentClass.id}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="panel scroll-mt-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users
                  className="h-5 w-5 text-[#0f3d33]"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-lg font-bold">Kelola Peserta Kelas</h2>
                  <p className="muted">{enrollmentClass.name}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEnrollmentClass(null)}
                className="btn"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Tutup</span>
              </button>
            </div>

            {enrollmentLoading ? (
              <p className="muted">Memuat data mahasiswa...</p>
            ) : (
              <>
                <div className="space-y-3">
                  <h3 className="font-semibold">
                    Mahasiswa Terdaftar ({enrollments.length})
                  </h3>

                  {enrollments.length === 0 ? (
                    <p className="muted">
                      Belum ada mahasiswa yang terdaftar.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {enrollments.map((enrollment) => (
                        <div
                          key={enrollment.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                        >
                          <div>
                            <p className="font-medium">
                              {enrollment.student.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {enrollment.student.email}
                              {enrollment.student.identityNumber
                                ? ` • ${enrollment.student.identityNumber}`
                                : ''}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setRemovingEnrollment(enrollment)}
                            className="link-btn danger"
                          >
                            Keluarkan
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <h3 className="font-semibold">Tambahkan Mahasiswa</h3>

                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama, email, atau NIM..."
                    className="w-full"
                  />

                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {availableStudents.length === 0 ? (
                      <p className="muted">
                        Tidak ada mahasiswa yang tersedia.
                      </p>
                    ) : (
                      availableStudents.map((student) => (
                        <label
                          key={student.id}
                          className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 p-3 transition hover:border-[#0f3d33]/40 hover:bg-slate-50/70"
                        >
                          <input
                            type="checkbox"
                            checked={selectedStudents.includes(student.id)}
                            onChange={() => toggleStudent(student.id)}
                          />

                          <div>
                            <p className="font-medium">{student.name}</p>
                            <p className="text-xs text-slate-500">
                              {student.email}
                              {student.identityNumber
                                ? ` • ${student.identityNumber}`
                                : ''}
                            </p>
                          </div>
                        </label>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleEnroll}
                    disabled={
                      enrollmentSubmitting || selectedStudents.length === 0
                    }
                    className="btn btn-primary w-full"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {enrollmentSubmitting
                        ? 'Mendaftarkan...'
                        : `Daftarkan ${selectedStudents.length} Mahasiswa`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </motion.div>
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

          {isAdmin && !isFiltering && (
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
                <div className="flex flex-wrap gap-3">
                  <span>{item._count?.enrollments ?? 0} Mahasiswa</span>
                  <span>{item._count?.materials ?? 0} Materi</span>
                  <span>{item._count?.assignments ?? 0} Tugas</span>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEnrollment(item)}
                      className="link-btn"
                    >
                      Kelola Mahasiswa
                    </button>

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

      <ConfirmModal
        open={removingEnrollment !== null}
        variant="danger"
        title="Keluarkan mahasiswa dari kelas?"
        description={
          <>
            Yakin ingin mengeluarkan{' '}
            <strong>{removingEnrollment?.student.name}</strong> dari kelas{' '}
            <strong>{enrollmentClass?.name}</strong>?
          </>
        }
        confirmLabel="Ya, Keluarkan"
        loading={removingStudent}
        onCancel={() => setRemovingEnrollment(null)}
        onConfirm={confirmRemoveStudent}
      />
    </div>
  );
}
