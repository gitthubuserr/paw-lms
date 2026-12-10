'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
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

interface MaterialItem {
  id: number;
  classId: number;
  title: string;
  fileUrl: string;
  uploadedAt: string;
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

function MaterialsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const queryClassId = searchParams.get('classId') || 'ALL';

  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter & Pencarian
  const [selectedClassFilter, setSelectedClassFilter] =
    useState<string>(queryClassId);
  const [searchQuery, setSearchQuery] = useState('');

  // Form Upload / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [classId, setClassId] = useState<number | ''>('');
  const [title, setTitle] = useState('');
  const [uploadMode, setUploadMode] = useState<'FILE' | 'LINK'>('FILE');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);
  const fetchData = () => setReloadTick((n) => n + 1);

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
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user, reloadTick]);

  const openCreateForm = () => {
    if (!canCreate) return;
    setEditingId(null);
    const matchingFilter = manageableClasses.find(
      (c) => String(c.id) === selectedClassFilter,
    );
    setClassId(matchingFilter?.id ?? manageableClasses[0]?.id ?? '');
    setTitle('');
    setUploadMode('FILE');
    setSelectedFile(null);
    setExternalUrl('');
    setError('');
    setIsFormOpen(true);
  };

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
    setError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !classId) return;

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

    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('classId', String(classId));
      formData.append('title', title.trim());

      if (uploadMode === 'FILE' && selectedFile) {
        formData.append('file', selectedFile);
      } else if (uploadMode === 'LINK' && externalUrl.trim()) {
        formData.append('fileUrl', externalUrl.trim());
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

  const handleDelete = async (item: MaterialItem) => {
    if (!canManageMaterial(item)) return;
    const confirmed = window.confirm(
      `Yakin ingin menghapus materi "${item.title}" dari kelas ${item.class.name}?`,
    );
    if (!confirmed) return;

    setError('');
    try {
      await request(`/materials/${item.id}`, { method: 'DELETE' });
      fetchData();
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const getFileBadge = (fileUrl: string) => {
    if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
      return 'Tautan Eksternal';
    }
    const ext = fileUrl.split('.').pop()?.toUpperCase();
    return ext ? `File ${ext}` : 'Dokumen';
  };

  const filteredMaterials = materials.filter((item) => {
    const matchesClass =
      selectedClassFilter === 'ALL' ||
      item.classId === Number(selectedClassFilter);
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.class.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesClass && matchesSearch;
  });

  return (
    <div className="space-y-6">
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

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {isFormOpen && canCreate && (
        <form onSubmit={handleSubmit} className="panel space-y-4">
          <h2>{editingId ? 'Edit Materi Pembelajaran' : 'Upload Materi Baru'}</h2>

          <div className="field-row">
            <label className="field">
              <span>Kelas Mata Kuliah *</span>
              <select
                required
                value={classId}
                onChange={(e) =>
                  setClassId(e.target.value ? Number(e.target.value) : '')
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
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pertemuan 1 - Pengenalan REST API"
              />
            </label>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">
                Sumber Materi:
              </span>
              <button
                type="button"
                onClick={() => setUploadMode('FILE')}
                className={uploadMode === 'FILE' ? 'btn btn-primary' : 'btn'}
              >
                Upload File (PDF / PPT / DOCX)
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('LINK')}
                className={uploadMode === 'LINK' ? 'btn btn-primary' : 'btn'}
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
                    setSelectedFile(e.target.files?.[0] || null)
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
              {submitting ? 'Mengunggah...' : 'Simpan Materi'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Kelas & Search */}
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

      {/* Daftar Materi */}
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
                    <span className="badge">{getFileBadge(item.fileUrl)}</span>
                  </div>

                  <Link
                    href={`/materials/${item.id}`}
                    className="block text-lg font-bold text-slate-900 hover:text-[#0f3d33] hover:underline"
                  >
                    {item.title}
                  </Link>

                  <div className="space-y-0.5 text-xs text-slate-500">
                    <p>Dosen: {item.class.lecturer?.name}</p>
                    <p>Diunggah: {formatDateTime(item.uploadedAt)}</p>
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
    <Suspense fallback={<p className="muted">Memuat halaman materi...</p>}>
      <MaterialsContent />
    </Suspense>
  );
}
