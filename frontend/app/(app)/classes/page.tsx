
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

  // Hak akses berdasarkan role
  const isAdmin = user?.role === 'ADMIN';
  const isLecturer = user?.role === 'LECTURER';
  const isStudent = user?.role === 'STUDENT';

  // Hanya admin yang boleh mengelola mata kuliah
  const canCreate = isAdmin;

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pencarian dan filter
  const [searchQuery, setSearchQuery] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState('ALL');

  // Form tambah dan edit kelas
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lecturerId, setLecturerId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);

  // Pengelolaan peserta kelas
  const [enrollmentClass, setEnrollmentClass] =
    useState<ClassItem | null>(null);

  const [enrollments, setEnrollments] =
    useState<Enrollment[]>([]);

  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudents, setSelectedStudents] =
    useState<number[]>([]);

  const [studentSearch, setStudentSearch] = useState('');
  const [enrollmentLoading, setEnrollmentLoading] =
    useState(false);

  const [enrollmentSubmitting, setEnrollmentSubmitting] =
    useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  // Mengambil data kelas dan dosen
  useEffect(() => {
    let ignore = false;

    async function loadClasses() {
      setLoading(true);

      try {
        const classesPromise =
          request<ClassItem[]>('/classes');

        const lecturersPromise = isAdmin
          ? request<Lecturer[]>('/classes/lecturers')
          : Promise.resolve({
              data: [] as Lecturer[],
            });

        const [classesRes, lecturersRes] =
          await Promise.all([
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

  // Hak akses: hanya ADMIN yang dapat mengelola kelas
  const canManageClass = () => isAdmin;

  // Membuka form tambah kelas
  const openCreateForm = () => {
    if (!isAdmin) return;

    setEditingId(null);
    setName('');
    setDescription('');
    setLecturerId(lecturers[0]?.id ?? '');
    setError('');
    setIsFormOpen(true);
  };

  // Membuka form edit kelas
  const openEditForm = (item: ClassItem) => {
    if (!isAdmin) return;

    setEditingId(item.id);
    setName(item.name);
    setDescription(item.description || '');
    setLecturerId(item.lecturerId);
    setError('');
    setIsFormOpen(true);
  };

  // Menyimpan kelas
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Hanya ADMIN yang boleh menyimpan perubahan kelas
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

  // Menghapus kelas
  const handleDelete = async (item: ClassItem) => {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      `Yakin ingin menghapus kelas "${item.name}"?\n\nSeluruh peserta, materi, tugas, dan nilai akan ikut terhapus permanen.`,
    );

    if (!confirmed) return;

    setError('');

    try {
      await request(`/classes/${item.id}`, {
        method: 'DELETE',
      });

      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  // Membuka pengelolaan mahasiswa
  const openEnrollment = async (item: ClassItem) => {
    if (!isAdmin) return;

    setEnrollmentClass(item);
    setEnrollments([]);
    setStudents([]);
    setSelectedStudents([]);
    setStudentSearch('');
    setEnrollmentLoading(true);
    setError('');

    try {
      const [enrollmentRes, studentRes] =
        await Promise.all([
          request<Enrollment[]>(
            `/classes/${item.id}/enrollments`,
          ),
          request<Student[]>('/users/lookup', {
            query: {
              role: 'STUDENT',
            },
          }),
        ]);

      setEnrollments(enrollmentRes.data ?? []);
      setStudents(studentRes.data ?? []);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setEnrollmentLoading(false);
    }
  };

  // Memilih mahasiswa
  const toggleStudent = (studentId: number) => {
    if (!isAdmin) return;

    setSelectedStudents((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId],
    );
  };

  // Mendaftarkan mahasiswa
  const handleEnroll = async () => {
    if (!isAdmin || !enrollmentClass) return;
    if (selectedStudents.length === 0) return;

    setEnrollmentSubmitting(true);
    setError('');

    try {
      await request(
        `/classes/${enrollmentClass.id}/enrollments`,
        {
          method: 'POST',
          body: {
            studentIds: selectedStudents,
          },
        },
      );

      await openEnrollment(enrollmentClass);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setEnrollmentSubmitting(false);
    }
  };

  // Mengeluarkan mahasiswa dari kelas
  const handleRemoveStudent = async (
    enrollment: Enrollment,
  ) => {
    if (!isAdmin || !enrollmentClass) return;

    const confirmed = window.confirm(
      `Keluarkan ${enrollment.student.name} dari kelas ${enrollmentClass.name}?`,
    );

    if (!confirmed) return;

    setError('');

    try {
      await request(
        `/classes/${enrollmentClass.id}/enrollments/${enrollment.studentId}`,
        {
          method: 'DELETE',
        },
      );

      await openEnrollment(enrollmentClass);
      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  // Filter kelas
  const filteredClasses = classes.filter((item) => {
    // Dosen hanya melihat mata kuliah yang diampunya
    if (
      isLecturer &&
      item.lecturerId !== user?.id
    ) {
      return false;
    }

    const query = searchQuery.toLowerCase().trim();

    const matchesSearch =
      item.name.toLowerCase().includes(query) ||
      Boolean(
        item.description &&
        item.description.toLowerCase().includes(query)
      );

    const matchesLecturer =
      !isAdmin ||
      lecturerFilter === 'ALL' ||
      item.lecturerId === Number(lecturerFilter);

    return matchesSearch && matchesLecturer;
  });

  const isFiltering =
    searchQuery.trim() !== '' ||
    (isAdmin && lecturerFilter !== 'ALL');

  // Filter mahasiswa
  const enrolledIds = enrollments.map(
    (item) => item.studentId,
  );

  const availableStudents = students.filter((student) => {
    const query = studentSearch.toLowerCase().trim();

    const matchesSearch =
      student.name.toLowerCase().includes(query) ||
      student.email.toLowerCase().includes(query) ||
      (student.identityNumber ?? '')
        .toLowerCase()
        .includes(query);

    return (
      matchesSearch &&
      !enrolledIds.includes(student.id)
    );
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

        {/* Tambah kelas hanya untuk ADMIN */}
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateForm}
            className="btn btn-primary"
          >
            + Tambah Kelas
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
      {isAdmin && isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="panel space-y-4"
        >
          <h2>
            {editingId
              ? 'Edit Informasi Kelas'
              : 'Buat Kelas Baru'}
          </h2>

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
              placeholder="Deskripsi singkat mata kuliah"
            />
          </label>

          <label className="field">
            <span>Dosen Pengampu *</span>
            <select
              required
              value={lecturerId}
              onChange={(e) =>
                setLecturerId(
                  e.target.value
                    ? Number(e.target.value)
                    : '',
                )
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
        </form>
      )}

      {/* Modal pengelolaan peserta hanya untuk ADMIN */}
      {enrollmentClass && isAdmin && (
        <div className="panel space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">
                Kelola Peserta Kelas
              </h2>
              <p className="muted">
                {enrollmentClass.name}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setEnrollmentClass(null)}
              className="btn"
            >
              Tutup
            </button>
          </div>

          {enrollmentLoading ? (
            <p className="muted">
              Memuat data mahasiswa...
            </p>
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
                        className="flex items-center justify-between gap-3 rounded-lg border p-3"
                      >
                        <div>
                          <p className="font-medium">
                            {enrollment.student.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {enrollment.student.email}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveStudent(enrollment)
                          }
                          className="link-btn danger"
                        >
                          Keluarkan
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t pt-4 space-y-3">
                <h3 className="font-semibold">
                  Tambahkan Mahasiswa
                </h3>

                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) =>
                    setStudentSearch(e.target.value)
                  }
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
                        className="flex cursor-pointer items-center gap-3 rounded-lg border p-3"
                      >
                        <input
                          type="checkbox"
                          checked={selectedStudents.includes(
                            student.id,
                          )}
                          onChange={() =>
                            toggleStudent(student.id)
                          }
                        />

                        <div>
                          <p className="font-medium">
                            {student.name}
                          </p>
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
                    enrollmentSubmitting ||
                    selectedStudents.length === 0
                  }
                  className="btn btn-primary w-full"
                >
                  {enrollmentSubmitting
                    ? 'Mendaftarkan...'
                    : `Daftarkan ${selectedStudents.length} Mahasiswa`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Pencarian dan filter kelas */}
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
            onChange={(e) =>
              setLecturerFilter(e.target.value)
            }
            className="sm:w-64"
          >
            <option value="ALL">
              Semua Dosen Pengampu
            </option>

            {lecturers.map((dosen) => (
              <option
                key={dosen.id}
                value={String(dosen.id)}
              >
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

      {/* Daftar kelas */}
      {loading ? (
        <p className="muted">
          Memuat data mata kuliah...
        </p>
      ) : filteredClasses.length === 0 ? (
        <div className="panel empty">
          {isLecturer
            ? 'Anda belum memiliki mata kuliah yang diampu.'
            : isFiltering
              ? 'Tidak ada mata kuliah yang sesuai dengan pencarian atau filter.'
              : 'Belum ada mata kuliah.'}

          {isAdmin && !isFiltering && (
            <p>
              Klik tombol Tambah Kelas untuk melanjutkan.
            </p>
          )}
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
                  {item.description ||
                    'Tidak ada deskripsi.'}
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
                  <span>
                    {item._count?.enrollments ?? 0} Mahasiswa
                  </span>

                  <span>
                    {item._count?.materials ?? 0} Materi
                  </span>

                  <span>
                    {item._count?.assignments ?? 0} Tugas
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {/* Hanya ADMIN yang bisa mengelola peserta */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openEnrollment(item)}
                      className="link-btn"
                    >
                      Kelola Mahasiswa
                    </button>
                  )}

                  {/* Tombol edit dan hapus hanya ADMIN */}
                  {isAdmin && canManageClass() && (
                    <>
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
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
