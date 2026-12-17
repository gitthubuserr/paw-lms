'use client';

import { Download, ExternalLink, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { DetailSkeleton } from '@/components/Skeleton';
import { errorMessage } from '@/services/api';
import { AssignmentDetail, assignmentsService } from '@/services/assignments';
import {
  getSubmissionDownloadHref,
  getSubmissionOpenHref,
  submissionsService,
} from '@/services/submissions';

function formatDateTime(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

function AssignmentDetailContent() {
  const { user } = useAuth();
  const params = useParams();
  const id = params.id;

  const isStudent = user?.role === 'STUDENT';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'LECTURER';

  const [data, setData] = useState<AssignmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form pengumpulan mahasiswa
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'file' | 'url'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function fetchDetail() {
      try {
        const detail = await assignmentsService.detail(String(id));
        if (!cancelled) {
          setData(detail);
          setError('');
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

    void fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [id, reloadTick]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !isStudent) return;

    setError('');

    if (mode === 'file' && !file) {
      setError('Silakan pilih berkas tugas terlebih dahulu.');
      return;
    }

    if (mode === 'url' && !/^https?:\/\//i.test(externalUrl.trim())) {
      setError(
        'Masukkan URL tautan yang valid (diawali http:// atau https://).',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'file' && file) {
        await submissionsService.submitFile(data.id, file);
      } else {
        await submissionsService.submitUrl(data.id, externalUrl.trim());
      }
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setExternalUrl('');
      toast.success(
        data.mySubmission
          ? 'Pengumpulan tugas berhasil diperbarui.'
          : 'Tugas berhasil dikumpulkan.',
      );
      setReloadTick((n) => n + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancelSubmission = async () => {
    if (!data?.mySubmission) return;

    setCancelling(true);
    setError('');
    try {
      await submissionsService.remove(data.mySubmission.id);
      toast.success('Pengumpulan tugas berhasil dibatalkan.');
      setConfirmCancelOpen(false);
      setReloadTick((n) => n + 1);
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setConfirmCancelOpen(false);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <DetailSkeleton />;
  }

  if (!data) {
    return (
      <div className="panel space-y-3">
        <div className="notice notice-danger" role="alert">
          {error || 'Tugas tidak ditemukan'}
        </div>
        <Link href="/assignments" className="btn">
          &larr; Kembali ke Daftar Tugas
        </Link>
      </div>
    );
  }

  const isPastDeadline = new Date(data.deadline) < new Date();
  const mySub = data.mySubmission;
  const canStudentModify = isStudent && !isPastDeadline && !mySub?.grade;

  const myOpenHref = mySub
    ? getSubmissionOpenHref(mySub.id, mySub.fileUrl, true)
    : null;
  const myDownloadHref = mySub
    ? getSubmissionDownloadHref(mySub.id, mySub.fileUrl)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link href="/assignments" className="font-medium hover:underline">
          &larr; Daftar Tugas
        </Link>
        <span className="text-slate-400">|</span>
        <Link
          href={`/classes/${data.class.id}`}
          className="text-slate-600 hover:underline"
        >
          Ke Kelas {data.class.name}
        </Link>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {/* Informasi Tugas */}
      <section className="panel space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="badge badge-student">{data.class.name}</span>
            <h1>{data.title}</h1>
          </div>
          <span className={`badge ${isPastDeadline ? 'badge-admin' : ''}`}>
            {isPastDeadline ? 'Tenggat Terlewat' : 'Aktif'}
          </span>
        </div>

        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {data.description || 'Tidak ada instruksi tambahan untuk tugas ini.'}
        </p>

        <div className="grid gap-3 border-t border-slate-200 pt-4 text-sm text-slate-600 sm:grid-cols-2">
          <div>
            Dosen Pengampu:{' '}
            <strong className="text-slate-900">
              {data.class.lecturer.name}
            </strong>
          </div>
          <div>
            Batas Pengumpulan:{' '}
            <strong
              className={isPastDeadline ? 'text-red-700' : 'text-slate-900'}
            >
              {formatDateTime(data.deadline)}
            </strong>
          </div>
          {data.material && (
            <div className="sm:col-span-2">
              Materi Terkait:{' '}
              <Link
                href={`/materials/${data.material.id}`}
                className="font-semibold text-[#0f3d33] hover:underline"
              >
                {data.material.title} &rarr;
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Bagian Mahasiswa: Status & Form Pengumpulan */}
      {isStudent && (
        <section className="panel space-y-5">
          <h2>Pengumpulan Anda</h2>

          {mySub ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="badge badge-student">Sudah Dikumpulkan</span>
                <span className="text-xs text-slate-500">
                  Dikumpulkan {formatDateTime(mySub.submittedAt)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {myDownloadHref && (
                  <a href={myDownloadHref} className="btn btn-primary">
                    <Download size={15} aria-hidden="true" />
                    <span>Unduh Berkas Saya</span>
                  </a>
                )}
                {myOpenHref && (
                  <a
                    href={myOpenHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                  >
                    <ExternalLink size={15} aria-hidden="true" />
                    <span>Buka di Tab Baru</span>
                  </a>
                )}
                {canStudentModify && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    disabled={cancelling}
                    className="btn btn-danger"
                  >
                    Batalkan Pengumpulan
                  </button>
                )}
              </div>

              {mySub.grade ? (
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800">Nilai:</span>
                    <span className="badge badge-student text-sm">
                      {mySub.grade.score}
                    </span>
                  </div>
                  {mySub.grade.feedback && (
                    <p className="text-xs text-slate-600">
                      Umpan balik: &ldquo;{mySub.grade.feedback}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Status penilaian: Menunggu penilaian dari dosen.
                </p>
              )}
            </div>
          ) : (
            <p className="muted small">
              Anda belum mengumpulkan jawaban untuk tugas ini.
            </p>
          )}

          {canStudentModify ? (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 border-t border-slate-200 pt-4"
            >
              <h3 className="text-base font-semibold">
                {mySub ? 'Perbarui Jawaban Tugas' : 'Unggah Jawaban Tugas'}
              </h3>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('file')}
                  className={mode === 'file' ? 'btn btn-primary' : 'btn'}
                >
                  <UploadCloud size={15} aria-hidden="true" />
                  <span>Unggah Berkas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('url')}
                  className={mode === 'url' ? 'btn btn-primary' : 'btn'}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Tautan Eksternal</span>
                </button>
              </div>

              {mode === 'file' ? (
                <label className="field">
                  <span>Pilih File Tugas (Maks. 25 MB) *</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.rar,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  <small>
                    Format didukung: PDF, Word, PowerPoint, Excel, TXT, ZIP/RAR,
                    dan gambar.
                  </small>
                </label>
              ) : (
                <label className="field">
                  <span>URL Tautan Tugas (GitHub / Google Drive / dll.) *</span>
                  <input
                    type="url"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://github.com/username/tugas-paw"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
              >
                {submitting
                  ? 'Mengirim...'
                  : mySub
                    ? 'Perbarui Pengumpulan'
                    : 'Kumpulkan Tugas'}
              </button>
            </form>
          ) : (
            <div className="notice">
              {mySub?.grade
                ? 'Tugas ini sudah dinilai sehingga pengumpulan tidak dapat diubah lagi.'
                : 'Batas waktu pengumpulan tugas telah berakhir.'}
            </div>
          )}
        </section>
      )}

      {/* Bagian Dosen / Admin: Daftar Pengumpulan Mahasiswa */}
      {isStaff && (
        <section className="panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2>Pengumpulan Mahasiswa ({data.submissions.length})</h2>
              <p className="muted small">
                Unduh berkas jawaban mahasiswa lalu berikan skor melalui halaman
                Penilaian.
              </p>
            </div>
            <Link
              href={`/grades?classId=${data.class.id}&assignmentId=${data.id}`}
              className="btn btn-primary"
            >
              Buka Penilaian
            </Link>
          </div>

          {data.submissions.length === 0 ? (
            <p className="empty">
              Belum ada mahasiswa yang mengumpulkan tugas ini.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mahasiswa</th>
                    <th>Waktu Kumpul</th>
                    <th>Berkas</th>
                    <th>Nilai</th>
                    <th className="right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.submissions.map((sub) => {
                    const openHref = getSubmissionOpenHref(
                      sub.id,
                      sub.fileUrl,
                      true,
                    );
                    const downloadHref = getSubmissionDownloadHref(
                      sub.id,
                      sub.fileUrl,
                    );
                    return (
                      <tr key={sub.id}>
                        <td>
                          <div className="cell-main">{sub.student.name}</div>
                          <div className="cell-sub">
                            {sub.student.email}
                            {sub.student.identityNumber
                              ? ` • ${sub.student.identityNumber}`
                              : ''}
                          </div>
                        </td>
                        <td className="text-xs text-slate-600">
                          {formatDateTime(sub.submittedAt)}
                        </td>
                        <td className="text-xs">
                          <div className="flex flex-wrap gap-2">
                            {downloadHref && (
                              <a
                                href={downloadHref}
                                className="font-semibold text-[#0f3d33] hover:underline"
                              >
                                Unduh
                              </a>
                            )}
                            {openHref && (
                              <a
                                href={openHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-600 hover:underline"
                              >
                                Buka
                              </a>
                            )}
                          </div>
                        </td>
                        <td>
                          {sub.grade ? (
                            <span className="badge badge-student">
                              {sub.grade.score}
                            </span>
                          ) : (
                            <span className="badge">Belum dinilai</span>
                          )}
                        </td>
                        <td className="right">
                          <Link
                            href={`/grades?classId=${data.class.id}&assignmentId=${data.id}`}
                            className="link-btn"
                          >
                            {sub.grade ? 'Edit Nilai' : 'Beri Nilai'}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ConfirmModal
        open={confirmCancelOpen}
        variant="danger"
        title="Batalkan pengumpulan tugas?"
        description="Berkas atau tautan yang telah Anda kumpulkan akan dihapus permanen. Anda tetap dapat mengumpulkan ulang sebelum batas waktu berakhir."
        confirmLabel="Ya, Batalkan"
        loading={cancelling}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={confirmCancelSubmission}
      />
    </div>
  );
}

export default function AssignmentDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AssignmentDetailContent />
    </Suspense>
  );
}
