'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/, '');

interface ClassOption {
  id: number;
  name: string;
  lecturerId: number;
  lecturer?: {
    id: number;
    name: string;
    email: string;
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
  const searchParams = useSearchParams();
  const initialClassId = searchParams.get('classId') || 'ALL';

  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter & Pencarian
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>(initialClassId);
  const [searchQuery, setSearchQuery] = useState('');

  // State Form Upload / Edit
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

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const [resMaterials, resClasses] = await Promise.all([
          fetch(`${API_URL}/materials`),
          fetch(`${API_URL}/classes`),
        ]);
        if (!resMaterials.ok) throw new Error('Gagal memuat daftar materi');
        const materialsData = (await resMaterials.json()) as MaterialItem[];
        const classesData = resClasses.ok
          ? ((await resClasses.json()) as ClassOption[])
          : null;
        if (!cancelled) {
          setMaterials(materialsData);
          if (classesData) setClasses(classesData);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Terjadi kesalahan saat memuat materi';
          setError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const openCreateForm = () => {
    setEditingId(null);
    const defaultClass =
      selectedClassFilter !== 'ALL'
        ? Number(selectedClassFilter)
        : classes[0]?.id || '';
    setClassId(defaultClass);
    setTitle('');
    setUploadMode('FILE');
    setSelectedFile(null);
    setExternalUrl('');
    setError('');
    setIsFormOpen(true);
  };

  const openEditForm = (item: MaterialItem) => {
    setEditingId(item.id);
    setClassId(item.classId);
    setTitle(item.title);
    if (item.fileUrl.startsWith('http://') || item.fileUrl.startsWith('https://')) {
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

      const targetClass = classes.find((c) => c.id === Number(classId));
      if (targetClass?.lecturerId) {
        formData.append('lecturerId', String(targetClass.lecturerId));
      }

      if (uploadMode === 'FILE' && selectedFile) {
        formData.append('file', selectedFile);
      } else if (uploadMode === 'LINK' && externalUrl.trim()) {
        formData.append('fileUrl', externalUrl.trim());
      }

      const url = editingId
        ? `${API_URL}/materials/${editingId}`
        : `${API_URL}/materials`;
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Gagal menyimpan materi');
      }

      setIsFormOpen(false);
      fetchData();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan materi';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: MaterialItem) => {
    const confirmed = window.confirm(
      `Yakin ingin menghapus materi "${item.title}" dari kelas ${item.class.name}?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`${API_URL}/materials/${item.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Gagal menghapus materi');
      fetchData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus materi');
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
            <Link href="/classes" className="transition hover:text-white">
              Daftar Kelas
            </Link>
            <Link href="/materials" className="font-medium text-white">
              Materi
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Materi Pembelajaran
            </h1>
            <p className="text-sm text-slate-400">
              Unggah, kelola, dan unduh modul perkuliahan berdasarkan kelas
            </p>
          </div>
          <button
            onClick={openCreateForm}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            + Upload Materi
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Form Upload / Edit Materi */}
        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
          >
            <h2 className="text-lg font-semibold text-white">
              {editingId ? 'Edit Materi Pembelajaran' : 'Upload Materi Baru'}
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-300">
                  Kelas Mata Kuliah *
                </label>
                <select
                  required
                  value={classId}
                  onChange={(e) =>
                    setClassId(e.target.value ? Number(e.target.value) : '')
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-300">
                  Judul Materi *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Pertemuan 1 - Pengenalan REST API"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Pilihan Sumber Materi */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-slate-300">
                  Sumber Materi:
                </span>
                <button
                  type="button"
                  onClick={() => setUploadMode('FILE')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    uploadMode === 'FILE'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Upload File (PDF / PPT / DOCX)
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('LINK')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    uploadMode === 'LINK'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Tautan URL / Google Drive
                </button>
              </div>

              {uploadMode === 'FILE' ? (
                <div>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.txt,.png,.jpg,.jpeg"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] || null)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300 file:mr-3 file:rounded file:border-0 file:bg-emerald-500/20 file:px-3 file:py-1 file:text-xs file:font-medium file:text-emerald-300 hover:file:bg-emerald-500/30"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {editingId
                      ? 'Kosongkan jika tidak ingin mengganti file yang sudah ada (maks. 25 MB).'
                      : 'Mendukung PDF, DOCX, PPTX, ZIP, atau gambar (maks. 25 MB).'}
                  </p>
                </div>
              ) : (
                <div>
                  <input
                    type="url"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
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
                {submitting ? 'Mengunggah...' : 'Simpan Materi'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Kelas & Search */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul materi atau nama kelas..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <select
            value={selectedClassFilter}
            onChange={(e) => setSelectedClassFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none sm:w-64"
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
          <p className="text-sm text-slate-400">Memuat daftar materi...</p>
        ) : filteredMaterials.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center text-sm text-slate-400">
            Belum ada materi pembelajaran yang tersedia.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredMaterials.map((item) => {
              const directOpenUrl = item.fileUrl.startsWith('/uploads/')
                ? `${BACKEND_ORIGIN}${item.fileUrl}`
                : item.fileUrl;

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-slate-700"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/classes/${item.class.id}`}
                        className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400 hover:underline"
                      >
                        {item.class.name}
                      </Link>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
                        {getFileBadge(item.fileUrl)}
                      </span>
                    </div>

                    <Link
                      href={`/materials/${item.id}`}
                      className="block text-lg font-semibold text-white transition hover:text-emerald-400 hover:underline"
                    >
                      {item.title}
                    </Link>

                    <div className="space-y-0.5 text-xs text-slate-400">
                      <p>Dosen: {item.class.lecturer?.name}</p>
                      <p>Diunggah: {formatDateTime(item.uploadedAt)}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs">
                    <div className="flex gap-2">
                      <a
                        href={`${API_URL}/materials/${item.id}/download`}
                        className="rounded-lg bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-400 transition hover:bg-emerald-500/25"
                      >
                        Unduh
                      </a>
                      <a
                        href={directOpenUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
                      >
                        Buka
                      </a>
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
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-6 text-sm text-slate-400">
          Memuat halaman materi...
        </div>
      }
    >
      <MaterialsContent />
    </Suspense>
  );
}