'use client';

import {
  Download,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Music,
  Plus,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { CardGridSkeleton } from '@/components/Skeleton';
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
  assignment?: {
    id: number;
    title: string;
    description: string | null;
    deadline: string;
  } | null;
}

function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function MaterialFileIcon({
  fileUrlOrName,
  size = 16,
}: {
  fileUrlOrName: string;
  size?: number;
}) {
  if (
    fileUrlOrName.startsWith('http://') ||
    fileUrlOrName.startsWith('https://')
  ) {
    return <ExternalLink size={size} aria-hidden="true" />;
  }
  const ext = fileUrlOrName.split('.').pop()?.toLowerCase() ?? '';
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return <FileSpreadsheet size={size} aria-hidden="true" />;
  }
  if (['zip', 'rar'].includes(ext)) {
    return <FileArchive size={size} aria-hidden="true" />;
  }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return <ImageIcon size={size} aria-hidden="true" />;
  }
  if (ext === 'mp4') {
    return <Video size={size} aria-hidden="true" />;
  }
  if (ext === 'mp3') {
    return <Music size={size} aria-hidden="true" />;
  }
  return <FileText size={size} aria-hidden="true" />;
}

function MaterialsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const queryClassId = searchParams.get('classId') || 'ALL';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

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
  const [isDragging, setIsDragging] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [assignmentEnabled, setAssignmentEnabled] = useState(false);
  const [hasExistingAssignment, setHasExistingAssignment] = useState(false);
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDescription, setAssignmentDescription] = useState('');
  const [assignmentDeadline, setAssignmentDeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formScrollTick, setFormScrollTick] = useState(0);

  // Confirm modal hapus
  const [deletingMaterial, setDeletingMaterial] =
    useState<MaterialItem | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    if (!canCreate) return;
    setEditingId(null);
    const matchingFilter = manageableClasses.find(
      (c) => String(c.id) === selectedClassFilter,
    );
    setClassId(matchingFilter?.id ?? manageableClasses[0]?.id ?? '');
    setTitle('');
    setUploadMode('FILE');
    setSelectedFile(null);
    setIsDragging(false);
    setExternalUrl('');
    setAssignmentEnabled(false);
    setHasExistingAssignment(false);
    setAssignmentTitle('');
    setAssignmentDescription('');
    setAssignmentDeadline('');
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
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
    setIsDragging(false);
    const assignment = item.assignment;
    setHasExistingAssignment(Boolean(assignment));
    setAssignmentEnabled(Boolean(assignment));
    setAssignmentTitle(assignment?.title ?? '');
    setAssignmentDescription(assignment?.description ?? '');
    setAssignmentDeadline(assignment ? toDateTimeLocal(assignment.deadline) : '');
    setError('');
    setIsFormOpen(true);
    setFormScrollTick((n) => n + 1);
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

    if (assignmentEnabled) {
      if (!assignmentTitle.trim()) {
        setError('Judul tugas wajib diisi.');
        return;
      }
      if (!assignmentDeadline || Number.isNaN(new Date(assignmentDeadline).getTime())) {
        setError('Batas pengumpulan tugas wajib diisi dengan tanggal yang valid.');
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

      if (assignmentEnabled) {
        formData.append('assignmentTitle', assignmentTitle.trim());
        formData.append('assignmentDescription', assignmentDescription.trim());
        formData.append(
          'assignmentDeadline',
          new Date(assignmentDeadline).toISOString(),
        );
      }

      const promise = editingId
        ? request(`/materials/${editingId}`, {
            method: 'PATCH',
            body: formData,
          })
        : request('/materials', {
            method: 'POST',
            body: formData,
          });

      toast.promise(promise, {
        loading: editingId ? 'Memperbarui materi...' : 'Mengunggah materi...',
        success: editingId
          ? 'Materi berhasil diperbarui.'
          : 'Materi berhasil diunggah.',
        error: (err) => errorMessage(err),
      });

      await promise;

      setIsFormOpen(false);
      setSelectedFile(null);
      fetchData();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingMaterial) return;

    setDeleting(true);
    setError('');
    try {
      await request(`/materials/${deletingMaterial.id}`, { method: 'DELETE' });
      toast.success(`Materi "${deletingMaterial.title}" berhasil dihapus.`);
      setDeletingMaterial(null);
      fetchData();
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setDeletingMaterial(null);
    } finally {
      setDeleting(false);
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
            <Plus size={16} aria-hidden="true" />
            <span>Upload Materi</span>
          </button>
        )}
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {/* Form Upload / Edit Materi dengan AnimatePresence */}
      <AnimatePresence initial={false}>
        {isFormOpen && canCreate && (
          <motion.form
            ref={formRef}
            onSubmit={handleSubmit}
            className="panel scroll-mt-6 space-y-4 overflow-hidden"
            initial={{ opacity: 0, height: 0, y: -8 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <h2>
              {editingId ? 'Edit Materi Pembelajaran' : 'Upload Materi Baru'}
            </h2>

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
                  ref={titleInputRef}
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
                  <UploadCloud size={15} aria-hidden="true" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('LINK')}
                  className={uploadMode === 'LINK' ? 'btn btn-primary' : 'btn'}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Tautan URL / Google Drive</span>
                </button>
              </div>

              {uploadMode === 'FILE' ? (
                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.zip,.rar,.png,.jpg,.jpeg,.webp,.mp4,.mp3"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] || null)
                    }
                  />

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) setSelectedFile(dropped);
                    }}
                    className={
                      isDragging ? 'dropzone dropzone-active' : 'dropzone'
                    }
                  >
                    {selectedFile ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 text-left">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e6f4ec] text-[#0f3d33]">
                            <MaterialFileIcon
                              fileUrlOrName={selectedFile.name}
                              size={18}
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {selectedFile.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatFileSize(selectedFile.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Hapus pilihan file"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFile(null);
                            if (fileInputRef.current) {
                              fileInputRef.current.value = '';
                            }
                          }}
                          className="rounded-md p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#e6f4ec] text-[#0f3d33]">
                          <UploadCloud size={20} aria-hidden="true" />
                        </span>
                        <p className="text-sm font-semibold text-slate-800">
                          {isDragging
                            ? 'Lepaskan file di sini'
                            : 'Seret & lepas file di sini, atau klik untuk memilih'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {editingId
                            ? 'Kosongkan jika tidak ingin mengganti file yang sudah ada (maks. 25 MB).'
                            : 'PDF, DOCX, PPTX, XLSX, CSV, ZIP/RAR, gambar, atau MP3/MP4 (maks. 25 MB).'}
                        </p>
                      </div>
                    )}
                  </div>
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

            {/* Tugas Opsional pada Materi */}
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={assignmentEnabled}
                  disabled={hasExistingAssignment}
                  onChange={(e) => setAssignmentEnabled(e.target.checked)}
                />
                <span>
                  {hasExistingAssignment
                    ? 'Materi ini terhubung dengan tugas (dapat diperbarui di bawah)'
                    : 'Tambahkan tugas pada materi ini (opsional)'}
                </span>
              </label>

              {assignmentEnabled && (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <label className="field">
                    <span>Judul Tugas *</span>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={assignmentTitle}
                      onChange={(e) => setAssignmentTitle(e.target.value)}
                      placeholder="Contoh: Latihan REST API Pertemuan 1"
                    />
                  </label>
                  <label className="field">
                    <span>Deskripsi / Instruksi Tugas</span>
                    <textarea
                      rows={3}
                      maxLength={5000}
                      value={assignmentDescription}
                      onChange={(e) => setAssignmentDescription(e.target.value)}
                      placeholder="Jelaskan instruksi dan ketentuan tugas..."
                    />
                  </label>
                  <label className="field">
                    <span>Batas Pengumpulan *</span>
                    <input
                      type="datetime-local"
                      required
                      value={assignmentDeadline}
                      onChange={(e) => setAssignmentDeadline(e.target.value)}
                    />
                  </label>
                </div>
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
          </motion.form>
        )}
      </AnimatePresence>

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
        <CardGridSkeleton count={4} cols={2} />
      ) : filteredMaterials.length === 0 ? (
        <div className="panel empty">
          Belum ada materi pembelajaran yang tersedia.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredMaterials.map((item, idx) => {
            const directOpenUrl = item.fileUrl.startsWith('/uploads/')
              ? `/api/materials/${item.id}/download?inline=1`
              : /^https?:\/\//i.test(item.fileUrl)
                ? item.fileUrl
                : '#';

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(idx * 0.04, 0.2),
                }}
                className="panel flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:border-[#0f3d33]/35 hover:shadow-sm"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/classes/${item.class.id}`}
                      className="badge badge-student hover:underline"
                    >
                      {item.class.name}
                    </Link>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="badge inline-flex items-center gap-1.5">
                        <MaterialFileIcon fileUrlOrName={item.fileUrl} size={13} />
                        <span>{getFileBadge(item.fileUrl)}</span>
                      </span>
                      {item.assignment && (
                        <span className="badge badge-student">Ada Tugas</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f4ec] text-[#0f3d33]">
                      <MaterialFileIcon fileUrlOrName={item.fileUrl} size={16} />
                    </span>
                    <Link
                      href={`/materials/${item.id}`}
                      className="block text-lg font-bold leading-snug text-slate-900 hover:text-[#0f3d33] hover:underline"
                    >
                      {item.title}
                    </Link>
                  </div>

                  {item.assignment && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-sm">
                      <Link
                        href={`/assignments/${item.assignment.id}`}
                        className="font-semibold text-[#0f3d33] hover:underline"
                      >
                        Tugas: {item.assignment.title} &rarr;
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Batas pengumpulan: {formatDateTime(item.assignment.deadline)}
                      </p>
                    </div>
                  )}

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
                      <Download size={14} aria-hidden="true" />
                      <span>Unduh</span>
                    </a>
                    <a
                      href={directOpenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Buka</span>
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
                        onClick={() => setDeletingMaterial(item)}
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
        open={deletingMaterial !== null}
        variant="danger"
        title="Hapus materi pembelajaran?"
        description={
          <>
            Yakin ingin menghapus materi{' '}
            <strong>{deletingMaterial?.title}</strong> dari kelas{' '}
            <strong>{deletingMaterial?.class.name}</strong>?
          </>
        }
        confirmLabel="Ya, Hapus Materi"
        loading={deleting}
        onCancel={() => setDeletingMaterial(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense fallback={<CardGridSkeleton count={4} cols={2} />}>
      <MaterialsContent />
    </Suspense>
  );
}
