import Link from 'next/link';

export default function HomePage() {
  const modules = [
    {
      title: 'Manajemen Kelas',
      description: 'Kelola daftar mata kuliah, deskripsi kelas, dan dosen pengampu.',
      href: '/classes',
      status: 'Aktif',
      available: true,
    },
    {
      title: 'Peserta & Enrollment',
      description: 'Pengelolaan daftar mahasiswa yang terdaftar di setiap kelas.',
      href: '/my-classes',
      status: 'Aktif',
      available: true,
    },
    {
      title: 'Materi Pembelajaran',
      description: 'Akses dan unduh modul perkuliahan dari dosen pengampu.',
      href: '/materials',
      status: 'Aktif',
      available: true,
    },
    {
      title: 'Tugas & Penilaian',
      description: 'Pengumpulan tugas mahasiswa serta rekap nilai dan feedback.',
      href: '/classes',
      status: 'Segera Hadir',
      available: false,
    },
  ];

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="text-base font-semibold tracking-tight">
              PAW LMS
            </span>
          </div>
          <nav className="flex items-center gap-6 text-sm text-slate-300">
            <Link href="/" className="font-medium text-white">
              Beranda
            </Link>
            <Link
              href="/classes"
              className="transition hover:text-white"
            >
              Daftar Kelas
            </Link>
            <Link
              href="/my-classes"
              className="transition hover:text-white"
            >
              Kelas Saya
            </Link>
            <Link
              href="/materials"
              className="transition hover:text-white"
            >
              Materi
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-14">
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-emerald-400">
            Learning Management System
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Portal Perkuliahan Terintegrasi
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            Kelola kelas, materi perkuliahan, pengumpulan tugas, dan penilaian
            dalam satu sistem terpusat.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/classes"
              className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Buka Daftar Kelas
            </Link>
            <Link
              href="/my-classes"
              className="rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              Kelas Saya (Mahasiswa)
            </Link>
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {modules.map((item) => (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-white">
                    {item.title}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.available
                        ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-400">
                  {item.description}
                </p>
              </div>

              {item.available && (
                <div className="mt-4 border-t border-slate-800/80 pt-3">
                  <Link
                    href={item.href}
                    className="text-xs font-medium text-emerald-400 transition hover:text-emerald-300"
                  >
                    Masuk ke modul →
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}