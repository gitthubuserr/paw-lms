'use client';

import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { TableSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';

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

interface ClassParticipantsResponse {
  totalParticipants: number;
  participants: EnrollmentItem[];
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
  const { user } = useAuth();
  const canManage =
    user?.role === 'ADMIN' ||
    (user?.role === 'LECTURER' && user.id === lecturerId);

  const [participants, setParticipants] = useState<EnrollmentItem[]>([]);
  const [availableStudents, setAvailableStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [removingStudent, setRemovingStudent] = useState<Student | null>(null);
  const [removing, setRemoving] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function fetchEnrollmentData() {
      setLoading(true);
      try {
        const participantsRes = await request<ClassParticipantsResponse>(
          `/enrollments/class/${classId}`,
        );
        if (cancelled) return;

        setParticipants(participantsRes.data.participants ?? []);
        setMessage((prev) => (prev?.type === 'error' ? null : prev));

        if (canManage) {
          const availableRes = await request<Student[]>(
            `/enrollments/class/${classId}/available-students`,
          );
          if (!cancelled) {
            const list = availableRes.data ?? [];
            setAvailableStudents(list);
            setSelectedStudentId(list.length > 0 ? String(list[0].id) : '');
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setParticipants([]);
          setMessage({ type: 'error', text: errorMessage(err) });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchEnrollmentData();

    return () => {
      cancelled = true;
    };
  }, [classId, user, canManage, reloadTick]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !canManage) return;

    setSubmitting(true);
    setMessage(null);
    try {
      await request('/enrollments', {
        method: 'POST',
        body: {
          classId,
          studentId: Number(selectedStudentId),
        },
      });

      const okText = 'Mahasiswa berhasil ditambahkan ke kelas.';
      setMessage({ type: 'success', text: okText });
      toast.success(okText);
      setReloadTick((n) => n + 1);
      onEnrollmentChanged?.();
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setMessage({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmRemoveStudent = async () => {
    if (!canManage || !removingStudent) return;

    setRemoving(true);
    setMessage(null);
    try {
      await request(
        `/enrollments/class/${classId}/student/${removingStudent.id}`,
        {
          method: 'DELETE',
        },
      );

      const okText = `${removingStudent.name} berhasil dihapus dari kelas.`;
      setMessage({ type: 'success', text: okText });
      toast.success(okText);
      setRemovingStudent(null);
      setReloadTick((n) => n + 1);
      onEnrollmentChanged?.();
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setMessage({ type: 'error', text: msg });
      toast.error(msg);
      setRemovingStudent(null);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="panel space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daftar Mahasiswa Terdaftar ({participants.length})
          </h2>
          <p className="text-xs text-slate-500">
            {canManage
              ? 'Tambahkan atau keluarkan mahasiswa dari kelas ini.'
              : 'Daftar peserta yang terdaftar di kelas ini.'}
          </p>
        </div>
      </div>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`notice ${
            message.type === 'success' ? 'notice-ok' : 'notice-danger'
          }`}
        >
          {message.text}
        </div>
      )}

      {canManage && (
        <form
          onSubmit={handleAddStudent}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            disabled={availableStudents.length === 0 || submitting}
            className="flex-1"
          >
            {availableStudents.length === 0 ? (
              <option value="">
                Semua mahasiswa aktif sudah terdaftar / belum ada akun STUDENT
              </option>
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
            className="btn btn-primary whitespace-nowrap"
          >
            <UserPlus size={15} aria-hidden="true" />
            <span>{submitting ? 'Menambahkan...' : 'Tambah Peserta'}</span>
          </button>
        </form>
      )}

      {loading ? (
        <TableSkeleton rows={4} cols={canManage ? 5 : 4} />
      ) : participants.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 py-6 text-center text-sm text-slate-500">
          Belum ada mahasiswa yang terdaftar di kelas ini.
        </p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nama Mahasiswa</th>
                <th>Email</th>
                <th>Bergabung</th>
                {canManage && <th className="right">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {participants.map((item) => (
                <tr key={item.id}>
                  <td className="text-slate-500">#{item.student.id}</td>
                  <td className="cell-main">{item.student.name}</td>
                  <td className="text-slate-600">{item.student.email}</td>
                  <td className="text-slate-600">
                    {new Date(item.enrolledAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  {canManage && (
                    <td className="right">
                      <button
                        type="button"
                        onClick={() => setRemovingStudent(item.student)}
                        className="link-btn danger"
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

      <ConfirmModal
        open={removingStudent !== null}
        variant="danger"
        title="Keluarkan mahasiswa dari kelas?"
        description={
          <>
            Apakah Anda yakin ingin menghapus{' '}
            <strong>{removingStudent?.name}</strong> dari kelas ini?
          </>
        }
        confirmLabel="Ya, Keluarkan"
        loading={removing}
        onCancel={() => setRemovingStudent(null)}
        onConfirm={confirmRemoveStudent}
      />
    </div>
  );
}
