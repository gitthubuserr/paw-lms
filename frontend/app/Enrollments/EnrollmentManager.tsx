'use client';

import { useEffect, useState, useCallback } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

interface Student {
  id: number;
  name: string;
  email: string;
}

interface EnrollmentItem {
  id: number;
  enrolledAt: string;
  student: Student;
}

interface EnrollmentManagerProps {
  classId: number;
  lecturerId: number;
  onEnrollmentChanged?: () => void;
}

export default function EnrollmentManager({
  classId,
  lecturerId,
  onEnrollmentChanged,
}: EnrollmentManagerProps) {
  const [role, setRole] = useState<'LECTURER' | 'STUDENT'>('LECTURER');
  const [userId, setUserId] = useState<number>(lecturerId);

  const [participants, setParticipants] = useState<EnrollmentItem[]>([]);
  const [availableStudents, setAvailableStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (role === 'LECTURER') {
      setUserId(lecturerId);
    }
  }, [role, lecturerId]);

  const fetchEnrollmentData = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const resParticipants = await fetch(`${API_URL}/enrollments/class/${classId}`, {
        headers: {
          'x-user-id': String(userId),
          'x-user-role': role,
        },
      });

      if (!resParticipants.ok) {
        const errData = await resParticipants.json().catch(() => ({}));
        throw new Error(errData.message || 'Gagal memuat peserta kelas');
      }

      const dataParticipants = await resParticipants.json();
      setParticipants(dataParticipants.participants || []);

      if (role === 'LECTURER') {
        const resAvailable = await fetch(
          `${API_URL}/enrollments/class/${classId}/available-students`
        );
        if (resAvailable.ok) {
          const dataAvailable = await resAvailable.json();
          setAvailableStudents(dataAvailable);
          setSelectedStudentId(dataAvailable.length > 0 ? String(dataAvailable[0].id) : '');
        }
      }
    } catch (err: any) {
      setParticipants([]);
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [classId, userId, role]);

  useEffect(() => {
    fetchEnrollmentData();
  }, [fetchEnrollmentData]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;

    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch(`${API_URL}/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': String(userId),
          'x-user-role': role,
        },
        body: JSON.stringify({
          classId,
          studentId: Number(selectedStudentId),
        }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.message || 'Gagal menambahkan mahasiswa');
      }

      setMessage({ type: 'success', text: 'Mahasiswa berhasil ditambahkan ke kelas!' });
      await fetchEnrollmentData();
      onEnrollmentChanged?.();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveStudent = async (studentId: number, studentName: string) => {
    if (!confirm(`Hapus ${studentName} dari kelas ini?`)) return;

    setMessage(null);
    try {
      const res = await fetch(
        `${API_URL}/enrollments/class/${classId}/student/${studentId}`,
        {
          method: 'DELETE',
          headers: {
            'x-user-id': String(userId),
            'x-user-role': role,
          },
        }
      );

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.message || 'Gagal menghapus mahasiswa');
      }

      setMessage({ type: 'success', text: `${studentName} berhasil dihapus dari kelas.` });
      await fetchEnrollmentData();
      onEnrollmentChanged?.();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/70 p-5 text-slate-100">
      {/* Header & Simulasi Role */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-white">
            Daftar Mahasiswa Terdaftar ({participants.length})
          </h2>
          <p className="text-xs text-slate-400">
            Kelola peserta kelas (Modul Enrollment)
          </p>
        </div>

        {/* Panel Simulasi Role sementara sebelum Auth JWT digabung */}
        <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs">
          <span className="font-medium text-slate-400">Mode:</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'LECTURER' | 'STUDENT')}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
          >
            <option value="LECTURER">Dosen (LECTURER)</option>
            <option value="STUDENT">Mahasiswa (STUDENT)</option>
          </select>
          <input
            type="number"
            min={1}
            value={userId}
            onChange={(e) => setUserId(Number(e.target.value))}
            className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
            title="User ID"
          />
        </div>
      </div>

      {/* Notifikasi */}
      {message && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            message.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Form Tambah Peserta (Khusus Dosen) */}
      {role === 'LECTURER' && (
        <form onSubmit={handleAddStudent} className="flex flex-col gap-3 sm:flex-row">
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            disabled={availableStudents.length === 0 || submitting}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 disabled:opacity-50"
          >
            {availableStudents.length === 0 ? (
              <option value="">Semua mahasiswa sudah terdaftar / belum ada akun STUDENT</option>
            ) : (
              availableStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.email})
                </option>
              ))
            )}
          </select>

          <button
            type="submit"
            disabled={availableStudents.length === 0 || submitting}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            {submitting ? 'Menambahkan...' : '+ Tambah Peserta'}
          </button>
        </form>
      )}

      {/* Tabel Daftar Peserta */}
      {loading ? (
        <p className="text-sm text-slate-400">Memuat daftar peserta...</p>
      ) : participants.length === 0 ? (
        <p className="rounded-lg border border-slate-800 bg-slate-950/50 py-6 text-center text-sm text-slate-400">
          Belum ada mahasiswa yang ditambahkan ke kelas ini.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Nama Mahasiswa</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Bergabung</th>
                {role === 'LECTURER' && <th className="px-3 py-2.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {participants.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/40">
                  <td className="px-3 py-2.5 text-slate-400">#{item.student.id}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-200">
                    {item.student.name}
                  </td>
                  <td className="px-3 py-2.5 text-slate-400">{item.student.email}</td>
                  <td className="px-3 py-2.5 text-slate-400">
                    {new Date(item.enrolledAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  {role === 'LECTURER' && (
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(item.student.id, item.student.name)}
                        className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-400 transition hover:bg-red-500/20"
                      >
                        Hapus
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}