'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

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
}

function MaterialDetailContent() {
  const params = useParams();
  const id = params.id;
  const [data, setData] = useState<MaterialDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    fetch(`${API_URL}/materials/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Materi tidak ditemukan');
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 text-sm text-slate-400">
        Memuat detail materi...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 p-6 space-y-3">
        <p className="text-sm text-red-400">{error || 'Data tidak tersedia'}</p>
        <Link
          href="/materials"
          className="text-sm text-emerald-400 hover:underline"
        >
          &larr; Kembali ke Daftar Materi
        </Link>
      </div>
    );
  }

  const directOpenUrl = data.fileUrl.startsWith('/uploads/')
    ? data.fileUrl
    : /^https?:\/\//i.test(data.fileUrl)
      ? data.fileUrl
      : '#';

  const isPdf = data.fileUrl.toLowerCase().endsWith('.pdf');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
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

      <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
        <div className="flex items-center gap-4 text-sm">
          <Link
            href="/materials"
            className="text-emerald-400 transition hover:text-emerald-300 hover:underline"
          >
            &larr; Daftar Materi
          </Link>
          <span className="text-slate-600">|</span>
          <Link
            href={`/classes/${data.class.id}`}
            className="text-slate-400 transition hover:text-white hover:underline"
          >
            Ke Kelas {data.class.name}
          </Link>
        </div>

        <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div className="space-y-2">
            <span className="inline-block rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-0.5 text-xs font-medium text-emerald-400">
              {data.class.name}
            </span>
            <h1 className="text-2xl font-bold text-white">{data.title}</h1>
          </div>

          <div className="grid gap-3 border-y border-slate-800 py-4 text-sm text-slate-400 sm:grid-cols-2">
            <div>
              Dosen Pengampu:{' '}
              <span className="font-medium text-white">
                {data.class.lecturer.name}
              </span>
            </div>
            <div>
              Waktu Unggah:{' '}
              <span className="font-medium text-slate-200">
                {new Date(data.uploadedAt).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={`${API_URL}/materials/${data.id}/download`}
              className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Download Materi
            </a>
            <a
              href={directOpenUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
            >
              Buka di Tab Baru
            </a>
          </div>

          {isPdf && (
            <div className="pt-2">
              <iframe
                src={directOpenUrl}
                title={data.title}
                className="h-[520px] w-full rounded-lg border border-slate-800 bg-slate-950"
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function MaterialDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-6 text-sm text-slate-400">
          Memuat detail materi...
        </div>
      }
    >
      <MaterialDetailContent />
    </Suspense>
  );
}