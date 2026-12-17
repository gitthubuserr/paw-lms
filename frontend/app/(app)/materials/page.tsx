'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import { useAuth } from '@/components/AuthProvider';
import { errorMessage, request } from '@/services/api';

interface ClassOption {
  id: number;
  name: string;
  lecturerId?: number;
  lecturer?: {
    id: number;
    name: string;
    email: string;
  };
}

interface EnrolledClassResponse {
  id: number;
  class: {
    id: number;
    name: string;
    lecturer: {
      id: number;
      name: string;
      email: string;
    };
  };
}

interface MaterialAssignment {
  id: number;
  title: string;
  description: string | null;
  deadline: string;
}

interface MaterialItem {
  id: number;
  classId: number;
  title: string;
  fileUrl: string;
  uploadedAt: string;

  assignment?: MaterialAssignment | null;

  class: {
    id: number;
    name: string;
    lecturerId: number;
    lecturer: {
      id: number;
      name: string;
      email: string;
    };
  };
}

function toDateTimeLocal(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000,
  );

  return localDate.toISOString().slice(0, 16);
}

function MaterialsContent() {
  const { user } = useAuth();

  const searchParams = useSearchParams();

  const queryClassId = searchParams.get('classId') || 'ALL';

  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ============================================================
  // FILTER DAN PENCARIAN
  // ============================================================

  const [selectedClassFilter, setSelectedClassFilter] =
    useState<string>(queryClassId);

  const [searchQuery, setSearchQuery] = useState('');

  // ============================================================
  // FORM MATERI
  // ============================================================

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [classId, setClassId] = useState<number | ''>('');
  const [title, setTitle] = useState('');

  const [uploadMode, setUploadMode] = useState<'FILE' | 'LINK'>('FILE');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);

  // ============================================================
  // FORM TUGAS
  // ============================================================

  const [assignmentEnabled, setAssignmentEnabled] = useState(false);

  const [hasExistingAssignment, setHasExistingAssignment] =
    useState(false);

  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDescription, setAssignmentDescription] =
    useState('');

  const [assignmentDeadline, setAssignmentDeadline] = useState('');

  // ============================================================
  // RELOAD DATA
  // ============================================================

  const [reloadTick, setReloadTick] = useState(0);

  const fetchData = () => setReloadTick((n) => n + 1);

  // ============================================================
  // PERMISSIONS
  // ============================================================

  const manageableClasses = classes.filter(
    (c) =>
      user?.role === 'ADMIN' ||
      (user?.role === 'LECTURER' && c.lecturerId === user.id),
  );

  const canCreate =
    user?.role === 'ADMIN' ||
    (user?.role === 'LECTURER' && manageableClasses.length > 0);

  const canManageMaterial = (item: MaterialItem) =>
    user?.role === 'ADMIN' ||
    (user?.role === 'LECTURER' && item.class.lecturerId === user.id);

  // ============================================================
  // LOAD DATA
  // ============================================================

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    async function load() {
      try {
        setLoading(true);

        if (user?.role === 'STUDENT') {
          const [materialsRes, enrolledRes] = await Promise.all([
            request<MaterialItem[]>('/materials'),
            request<EnrolledClassResponse[]>('/enrollments/my-classes'),
          ]);

          if (!cancelled) {
            setMaterials(materialsRes.data ?? []);

            setClasses(
              (enrolledRes.data ?? []).map((enrollment) => ({
                id: enrollment.class.id,
                name: enrollment.class.name,
                lecturerId: enrollment.class.lecturer.id,
                lecturer: enrollment.class.lecturer,
              })),
            );

            setError('');
          }
        } else {
          const [materialsRes, classesRes] = await Promise.all([
            request<MaterialItem[]>('/materials'),
            request<ClassOption[]>('/classes'),
          ]);

          if (!cancelled) {
            const allClasses = classesRes.data ?? [];

            const scopedClasses =
              user?.role === 'LECTURER'
                ? allClasses.filter((c) => c.lecturerId === user.id)
                : allClasses;

            setMaterials(materialsRes.data ?? []);
            setClasses(scopedClasses);

            setError('');
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(errorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [user, reloadTick]);

  // ============================================================
  // OPEN CREATE FORM
  // ============================================================

  const openCreateForm = () => {
    if (!canCreate) return;

    setEditingId(null);

    const matchingFilter = manageableClasses.find(
      (c) => String(c.id) === selectedClassFilter,
    );

    setClassId(
      matchingFilter?.id ?? manageableClasses[0]?.id ?? '',
    );

    setTitle('');

    setUploadMode('FILE');
    setSelectedFile(null);
    setExternalUrl('');

    // Reset form tugas.
    setAssignmentEnabled(false);
    setHasExistingAssignment(false);

    setAssignmentTitle('');
    setAssignmentDescription('');
    setAssignmentDeadline('');

    setError('');
    setIsFormOpen(true);
  };

  // ============================================================
  // OPEN EDIT FORM
  // ============================================================

  const openEditForm = (item: MaterialItem) => {
    if (!canManageMaterial(item)) return;

    setEditingId(item.id);

    setClassId(item.classId);
    setTitle(item.title);

    if (
      item.fileUrl.startsWith('http://') ||
      item.fileUrl.startsWith('https://')
    ) {
      setUploadMode('LINK');
      setExternalUrl(item.fileUrl);
    } else {
      setUploadMode('FILE');
      setExternalUrl('');
    }

    setSelectedFile(null);

    // Muat data tugas yang sudah terhubung dengan materi.
    const assignment = item.assignment;

    setHasExistingAssignment(Boolean(assignment));
    setAssignmentEnabled(Boolean(assignment));

    setAssignmentTitle(assignment?.title ?? '');

    setAssignmentDescription(
      assignment?.description ?? '',
    );

    setAssignmentDeadline(
      assignment
        ? toDateTimeLocal(assignment.deadline)
        : '',
    );

    setError('');
    setIsFormOpen(true);
  };

  // ============================================================
  // SUBMIT FORM
  // ============================================================

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !classId) {
      return;
    }

    // Validasi file atau URL hanya ketika membuat materi baru.
    if (!editingId) {
      if (uploadMode === 'FILE' && !selectedFile) {
        setError('Silakan pilih file materi terlebih dahulu.');
        return;
      }

      if (uploadMode === 'LINK' && !externalUrl.trim()) {
        setError('Silakan masukkan tautan materi terlebih dahulu.');
        return;
      }
    }

    // Validasi tugas.
    if (assignmentEnabled) {
      if (!assignmentTitle.trim()) {
        setError('Judul tugas wajib diisi.');
        return;
      }

      if (!assignmentDeadline) {
        setError('Batas pengumpulan tugas wajib diisi.');
        return;
      }

      if (
        Number.isNaN(new Date(assignmentDeadline).getTime())
      ) {
        setError('Tanggal batas pengumpulan tidak valid.');
        return;
      }
    }

    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();

      formData.append('classId', String(classId));
      formData.append('title', title.trim());

      // File atau URL materi.
      if (uploadMode === 'FILE' && selectedFile) {
        formData.append('file', selectedFile);
      } else if (uploadMode === 'LINK' && externalUrl.trim()) {
        formData.append('fileUrl', externalUrl.trim());
      }

      // Data tugas hanya dikirim jika fitur tugas diaktifkan.
      if (assignmentEnabled) {
        formData.append(
          'assignmentTitle',
          assignmentTitle.trim(),
        );

        formData.append(
          'assignmentDescription',
          assignmentDescription.trim(),
        );

        formData.append(
          'assignmentDeadline',
          new Date(assignmentDeadline).toISOString(),
        );
      }

      if (editingId) {
        await request(`/materials/${editingId}`, {
          method: 'PATCH',
          body: formData,
        });
      } else {
        await request('/materials', {
          method: 'POST',
          body: formData,
        });
      }

      setIsFormOpen(false);

      fetchData();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================================
  // DELETE MATERIAL
  // ============================================================

  const handleDelete = async (item: MaterialItem) => {
    if (!canManageMaterial(item)) return;

    const confirmed = window.confirm(
      `Yakin ingin menghapus materi "${item.title}" dari kelas ${item.class.name}?`,
    );

    if (!confirmed) return;

    setError('');

    try {
      await request(`/materials/${item.id}`, {
        method: 'DELETE',
      });

      fetchData();
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  // ============================================================
  // HELPERS
  // ============================================================

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const getFileBadge = (fileUrl: string) => {
    if (
      fileUrl.startsWith('http://') ||
      fileUrl.startsWith('https://')
    ) {
      return 'Tautan Eksternal';
    }

    const ext = fileUrl.split('.').pop()?.toUpperCase();

    return ext ? `File ${ext}` : 'Dokumen';
  };

  // ============================================================
  // FILTER MATERIALS
  // ============================================================

  const filteredMaterials = materials.filter((item) => {
    const matchesClass =
      selectedClassFilter === 'ALL' ||
      item.classId === Number(selectedClassFilter);

    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.class.name.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesClass && matchesSearch;
  });

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}

      <div className="page-head">
        <div>
          <h1>Materi Pembelajaran</h1>

          <p className="muted">
            {canCreate
              ? 'Unggah, kelola, dan unduh modul perkuliahan berdasarkan kelas.'
              : 'Akses dan unduh modul perkuliahan berdasarkan kelas.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateForm}
            className="btn btn-primary"
          >
            + Upload Materi
          </button>
        )}
      </div>

      {/* ERROR */}

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {/* CREATE / EDIT FORM */}

      {isFormOpen && canCreate && (
        <form onSubmit={handleSubmit} className="panel space-y-4">
          <h2>
            {editingId
              ? 'Edit Materi Pembelajaran'
              : 'Upload Materi Baru'}
          </h2>

          {/* KELAS DAN JUDUL MATERI */}

          <div className="field-row">
            <label className="field">
              <span>Kelas Mata Kuliah *</span>

              <select
                required
                value={classId}
                onChange={(e) =>
                  setClassId(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
              >
                <option value="">-- Pilih Kelas --</option>

                {manageableClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Judul Materi *</span>

              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pertemuan 1 - Pengenalan REST API"
              />
            </label>
          </div>

          {/* SUMBER MATERI */}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">
                Sumber Materi:
              </span>

              <button
                type="button"
                onClick={() => setUploadMode('FILE')}
                className={
                  uploadMode === 'FILE'
                    ? 'btn btn-primary'
                    : 'btn'
                }
              >
                Upload File (PDF / PPT / DOCX)
              </button>

              <button
                type="button"
                onClick={() => setUploadMode('LINK')}
                className={
                  uploadMode === 'LINK'
                    ? 'btn btn-primary'
                    : 'btn'
                }
              >
                Tautan URL / Google Drive
              </button>
            </div>

            {uploadMode === 'FILE' ? (
              <div className="space-y-1">
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.zip,.rar,.png,.jpg,.jpeg,.webp,.mp4,.mp3"
                  onChange={(e) =>
                    setSelectedFile(
                      e.target.files?.[0] || null,
                    )
                  }
                />

                <p className="muted small">
                  {editingId
                    ? 'Kosongkan jika tidak ingin mengganti file yang sudah ada (maks. 25 MB).'
                    : 'Mendukung PDF, Office, teks/CSV, arsip ZIP/RAR, gambar, atau media MP3/MP4 (maks. 25 MB).'}
                </p>
              </div>
            ) : (
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
              />
            )}
          </div>

          {/* FORM TUGAS */}

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div>
              <h3 className="font-semibold text-slate-900">
                Tugas Materi
              </h3>

              <p className="muted small">
                Tambahkan tugas yang berkaitan dengan materi ini.
              </p>
            </div>

            {!hasExistingAssignment && (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={assignmentEnabled}
                  onChange={(e) =>
                    setAssignmentEnabled(e.target.checked)
                  }
                />

                Tambahkan tugas untuk materi ini
              </label>
            )}

            {hasExistingAssignment && (
              <div className="notice notice-success">
                Materi ini sudah memiliki tugas. Kamu dapat
                memperbarui informasi tugas di bawah ini.
              </div>
            )}

            {assignmentEnabled && (
              <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                <label className="field">
                  <span>Judul Tugas *</span>

                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={assignmentTitle}
                    onChange={(e) =>
                      setAssignmentTitle(e.target.value)
                    }
                    placeholder="Contoh: Praktik Membuat REST API"
                  />
                </label>

                <label className="field">
                  <span>Deskripsi Tugas</span>

                  <textarea
                    rows={4}
                    maxLength={5000}
                    value={assignmentDescription}
                    onChange={(e) =>
                      setAssignmentDescription(e.target.value)
                    }
                    placeholder="Jelaskan instruksi dan ketentuan tugas..."
                  />
                </label>

                <label className="field">
                  <span>Batas Pengumpulan *</span>

                  <input
                    type="datetime-local"
                    required
                    value={assignmentDeadline}
                    onChange={(e) =>
                      setAssignmentDeadline(e.target.value)
                    }
                  />
                </label>
              </div>
            )}
          </div>

          {/* BUTTONS */}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="btn"
              disabled={submitting}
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
                  : 'Simpan Materi'}
            </button>
          </div>
        </form>
      )}

      {/* FILTER KELAS DAN PENCARIAN */}

      <div className="panel flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari judul materi atau nama kelas..."
          className="flex-1"
        />

        <select
          value={selectedClassFilter}
          onChange={(e) =>
            setSelectedClassFilter(e.target.value)
          }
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

      {/* DAFTAR MATERI */}

      {loading ? (
        <p className="muted">Memuat daftar materi...</p>
      ) : filteredMaterials.length === 0 ? (
        <div className="panel empty">
          Belum ada materi pembelajaran yang tersedia.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredMaterials.map((item) => {
            const directOpenUrl = item.fileUrl.startsWith('/uploads/')
              ? `/api/materials/${item.id}/download?inline=1`
              : /^https?:\/\//i.test(item.fileUrl)
                ? item.fileUrl
                : '#';

            return (
              <div
                key={item.id}
                className="panel flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/classes/${item.class.id}`}
                      className="badge badge-student hover:underline"
                    >
                      {item.class.name}
                    </Link>

                    <div className="flex flex-wrap gap-2">
                      <span className="badge">
                        {getFileBadge(item.fileUrl)}
                      </span>

                      {item.assignment && (
                        <span className="badge badge-student">
                          Ada Tugas
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/materials/${item.id}`}
                    className="block text-lg font-bold text-slate-900 hover:text-[#0f3d33] hover:underline"
                  >
                    {item.title}
                  </Link>

                  {item.assignment && (
                    <div className="rounded-md bg-slate-50 p-3 text-sm">
                      <Link
                        href={`/assignments/${item.assignment.id}`}
                        className="font-semibold text-[#0f3d33] hover:underline"
                      >
                        Tugas: {item.assignment.title} &rarr;
                      </Link>

                      <p className="mt-1 text-xs text-slate-500">
                        Batas pengumpulan:{' '}
                        {formatDateTime(item.assignment.deadline)}
                      </p>
                    </div>
                  )}

                  <div className="space-y-0.5 text-xs text-slate-500">
                    <p>Dosen: {item.class.lecturer?.name}</p>

                    <p>
                      Diunggah: {formatDateTime(item.uploadedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                  <div className="flex gap-2">
                    <a
                      href={`/api/materials/${item.id}/download`}
                      className="btn btn-primary"
                    >
                      Unduh
                    </a>

                    <a
                      href={directOpenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn"
                    >
                      Buka
                    </a>
                  </div>

                  {canManageMaterial(item) && (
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
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense
      fallback={<p className="muted">Memuat halaman materi...</p>}
    >
      <MaterialsContent />
    </Suspense>
  );
}