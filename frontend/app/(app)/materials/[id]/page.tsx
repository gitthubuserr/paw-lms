'use client';

import { Download, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { DetailSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';

interface MaterialDetail {
  id: number;
  classId: number;
  title: string;
  fileUrl: string;
  uploadedAt: string;
  class: {
    id: number;
    name: string;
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

function MaterialDetailContent() {
  const params = useParams();
  const id = params.id;
  const [data, setData] = useState<MaterialDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function loadDetail() {
      try {
        const res = await request<MaterialDetail>(`/materials/${String(id)}`);
        if (!cancelled) {
          setData(res.data);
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

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return <DetailSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="panel space-y-3">
        <div className="notice notice-danger" role="alert">
          {error || 'Materi tidak tersedia'}
        </div>
        <Link href="/materials" className="btn">
          &larr; Kembali ke Daftar Materi
        </Link>
      </div>
    );
  }

  const directOpenUrl = data.fileUrl.startsWith('/uploads/')
    ? `/api/materials/${data.id}/download?inline=1`
    : /^https?:\/\//i.test(data.fileUrl)
      ? data.fileUrl
      : '#';

  const isPdf = data.fileUrl.toLowerCase().endsWith('.pdf');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link href="/materials" className="font-medium hover:underline">
          &larr; Daftar Materi
        </Link>
        <span className="text-slate-400">|</span>
        <Link
          href={`/classes/${data.class.id}`}
          className="text-slate-600 hover:underline"
        >
          Ke Kelas {data.class.name}
        </Link>
      </div>

      <div className="panel space-y-5">
        <div className="space-y-2">
          <span className="badge badge-student">{data.class.name}</span>
          <h1>{data.title}</h1>
        </div>

        <div className="grid gap-3 border-y border-slate-200 py-4 text-sm text-slate-600 sm:grid-cols-2">
          <div>
            Dosen Pengampu:{' '}
            <strong className="text-slate-900">
              {data.class.lecturer.name}
            </strong>
          </div>
          <div>
            Waktu Unggah:{' '}
            <strong className="text-slate-900">
              {new Date(data.uploadedAt).toLocaleString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <a
            href={`/api/materials/${data.id}/download`}
            className="btn btn-primary"
          >
            <Download size={15} aria-hidden="true" />
            <span>Download Materi</span>
          </a>
          <a
            href={directOpenUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span>Buka di Tab Baru</span>
          </a>
        </div>

        {data.assignment && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900">
                Tugas Terkait: {data.assignment.title}
              </div>
              <div className="text-xs text-slate-500">
                Batas pengumpulan:{' '}
                {new Date(data.assignment.deadline).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
            <Link
              href={`/assignments/${data.assignment.id}`}
              className="btn btn-primary"
            >
              Buka Tugas &rarr;
            </Link>
          </div>
        )}

        {isPdf && (
          <div className="pt-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 sm:hidden">
              Pratinjau PDF tertanam tersedia pada layar desktop. Gunakan tombol{' '}
              <strong>Buka di Tab Baru</strong> atau{' '}
              <strong>Download Materi</strong> di atas untuk membaca dokumen di
              perangkat Anda.
            </div>
            <iframe
              src={directOpenUrl}
              title={data.title}
              className="hidden h-[520px] w-full rounded-lg border border-slate-200 bg-slate-50 sm:block"
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function MaterialDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <MaterialDetailContent />
    </Suspense>
  );
}
