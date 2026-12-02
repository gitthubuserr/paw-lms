'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

type ActiveTab = 'lecturer' | 'student';

interface UserSummary {
  id: number;
  name: string;
  email: string;
  role?: 'ADMIN' | 'LECTURER' | 'STUDENT';
}

interface ClassListItem {
  id: number;
  name: string;
  description: string | null;
  lecturerId: number;
  lecturer: UserSummary;
}

interface AssignmentBrief {
  id: number;
  classId: number;
  title: string;
  description: string | null;
  deadline: string;
}

interface ClassDetailResponse {
  id: number;
  name: string;
  lecturerId: number;
  lecturer: UserSummary;
  assignments: AssignmentBrief[];
}

interface SubmissionGrade {
  id: number;
  submissionId: number;
  score: number;
  feedback: string | null;
  gradedAt: string;
  gradedBy: number;
  grader: UserSummary;
}

interface AssignmentSubmissionItem {
  id: number;
  assignmentId: number;
  studentId: number;
  fileUrl: string;
  submittedAt: string;
  student: UserSummary;
  grade: SubmissionGrade | null;
}

interface AssignmentGradesSummary {
  totalSubmissions: number;
  gradedCount: number;
  ungradedCount: number;
  averageScore: number | null;
  highestScore: number | null;
  lowestScore: number | null;
}

interface AssignmentGradesResponse {
  assignment: AssignmentBrief & {
    class: {
      id: number;
      name: string;
      lecturerId: number;
      lecturer: UserSummary;
    };
  };
  summary: AssignmentGradesSummary;
  submissions: AssignmentSubmissionItem[];
}

interface StudentGradeRecord {
  id: number;
  submissionId: number;
  score: number;
  feedback: string | null;
  gradedAt: string;
  gradedBy: number;
  grader: UserSummary;
  submission: {
    id: number;
    fileUrl: string;
    submittedAt: string;
    assignment: {
      id: number;
      title: string;
      deadline: string;
      class: {
        id: number;
        name: string;
        lecturer: UserSummary;
      };
    };
  };
}

interface StudentGradesResponse {
  student: UserSummary;
  summary: {
    totalGraded: number;
    averageScore: number | null;
  };
  grades: StudentGradeRecord[];
}

function formatDateTime(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 80) {
    return 'bg-green-100 text-green-800 border-green-200';
  }
  if (score >= 60) {
    return 'bg-blue-100 text-blue-800 border-blue-200';
  }
  return 'bg-red-100 text-red-800 border-red-200';
}

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object' && 'message' in data) {
      const message = (data as { message?: unknown }).message;
      if (Array.isArray(message)) {
        return message.map(String).join(', ');
      }
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
    }
  } catch {
    // Abaikan jika respons bukan JSON
  }
  return fallback;
}

export default function GradesPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lecturer');

  // Shared master data
  const [classes, setClasses] = useState<ClassListItem[]>([]);
  const [lecturers, setLecturers] = useState<UserSummary[]>([]);
  const [students, setStudents] = useState<UserSummary[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Mode Dosen state
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('');
  const [assignments, setAssignments] = useState<AssignmentBrief[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | ''>(
    '',
  );
  const [selectedGraderId, setSelectedGraderId] = useState<number | ''>('');
  const [loadedClassId, setLoadedClassId] = useState<number | null>(null);
  const [assignmentRefreshKey, setAssignmentRefreshKey] = useState(0);
  const [loadedAssignmentKey, setLoadedAssignmentKey] = useState('');
  const [assignmentGrades, setAssignmentGrades] =
    useState<AssignmentGradesResponse | null>(null);

  // Form Beri / Edit Nilai state
  const [activeSubmission, setActiveSubmission] =
    useState<AssignmentSubmissionItem | null>(null);
  const [editingGradeId, setEditingGradeId] = useState<number | null>(null);
  const [scoreInput, setScoreInput] = useState('');
  const [feedbackInput, setFeedbackInput] = useState('');
  const [submittingGrade, setSubmittingGrade] = useState(false);

  // Mode Mahasiswa state
  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const [studentRefreshKey, setStudentRefreshKey] = useState(0);
  const [loadedStudentKey, setLoadedStudentKey] = useState('');
  const [studentGrades, setStudentGrades] =
    useState<StudentGradesResponse | null>(null);

  const loadingAssignments =
    selectedClassId !== '' && loadedClassId !== selectedClassId;
  const currentAssignmentKey = selectedAssignmentId
    ? `${selectedAssignmentId}:${assignmentRefreshKey}`
    : '';
  const loadingSubmissions =
    currentAssignmentKey !== '' && loadedAssignmentKey !== currentAssignmentKey;
  const currentStudentKey =
    activeTab === 'student' && selectedStudentId
      ? `${selectedStudentId}:${studentRefreshKey}`
      : '';
  const loadingStudentGrades =
    currentStudentKey !== '' && loadedStudentKey !== currentStudentKey;

  // Muat daftar kelas, penilai (dosen/admin), dan mahasiswa
  useEffect(() => {
    let ignore = false;

    async function loadMasterData() {
      try {
        const [resClasses, resLecturers, resStudents] = await Promise.all([
          fetch(`${API_URL}/classes`),
          fetch(`${API_URL}/classes/lecturers`),
          fetch(`${API_URL}/grades/students`),
        ]);

        if (!resClasses.ok) {
          throw new Error(
            await parseErrorMessage(resClasses, 'Gagal memuat daftar kelas'),
          );
        }

        const classesData: ClassListItem[] = await resClasses.json();
        const lecturersData: UserSummary[] = resLecturers.ok
          ? await resLecturers.json()
          : [];
        const studentsData: UserSummary[] = resStudents.ok
          ? await resStudents.json()
          : [];

        if (ignore) return;

        setClasses(classesData);
        setLecturers(lecturersData);
        setStudents(studentsData);

        if (classesData.length > 0) {
          setSelectedClassId(classesData[0].id);
          setSelectedGraderId(
            classesData[0].lecturerId || lecturersData[0]?.id || '',
          );
        } else if (lecturersData.length > 0) {
          setSelectedGraderId(lecturersData[0].id);
        }

        if (studentsData.length > 0) {
          setSelectedStudentId(studentsData[0].id);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat data awal halaman penilaian',
          );
        }
      } finally {
        if (!ignore) {
          setInitialLoading(false);
        }
      }
    }

    void loadMasterData();

    return () => {
      ignore = true;
    };
  }, []);

  // Muat daftar tugas saat kelas berubah
  useEffect(() => {
    if (!selectedClassId) return;

    let ignore = false;
    const targetClassId = Number(selectedClassId);

    async function loadClassAssignments() {
      try {
        const res = await fetch(`${API_URL}/classes/${targetClassId}`);
        if (!res.ok) {
          throw new Error(
            await parseErrorMessage(res, 'Gagal memuat daftar tugas kelas'),
          );
        }

        const detail: ClassDetailResponse = await res.json();
        if (ignore) return;

        const list = detail.assignments ?? [];
        setAssignments(list);
        setSelectedAssignmentId(list.length > 0 ? list[0].id : '');
        if (list.length === 0) {
          setAssignmentGrades(null);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(
            err instanceof Error ? err.message : 'Gagal memuat tugas kelas',
          );
          setAssignments([]);
          setSelectedAssignmentId('');
          setAssignmentGrades(null);
        }
      } finally {
        if (!ignore) {
          setLoadedClassId(targetClassId);
        }
      }
    }

    void loadClassAssignments();

    return () => {
      ignore = true;
    };
  }, [selectedClassId]);

  // Muat data penilaian per tugas
  useEffect(() => {
    if (!selectedAssignmentId) return;

    let ignore = false;
    const targetAssignmentId = Number(selectedAssignmentId);
    const key = `${targetAssignmentId}:${assignmentRefreshKey}`;

    async function loadAssignmentGrades() {
      try {
        const res = await fetch(
          `${API_URL}/grades/assignment/${targetAssignmentId}`,
        );
        if (!res.ok) {
          throw new Error(
            await parseErrorMessage(
              res,
              'Gagal memuat daftar pengumpulan dan nilai',
            ),
          );
        }
        const data: AssignmentGradesResponse = await res.json();
        if (!ignore) {
          setAssignmentGrades(data);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat daftar pengumpulan tugas',
          );
          setAssignmentGrades(null);
        }
      } finally {
        if (!ignore) {
          setLoadedAssignmentKey(key);
        }
      }
    }

    void loadAssignmentGrades();

    return () => {
      ignore = true;
    };
  }, [selectedAssignmentId, assignmentRefreshKey]);

  // Muat riwayat nilai mahasiswa
  useEffect(() => {
    if (activeTab !== 'student' || !selectedStudentId) return;

    let ignore = false;
    const targetStudentId = Number(selectedStudentId);
    const key = `${targetStudentId}:${studentRefreshKey}`;

    async function loadStudentGrades() {
      try {
        const res = await fetch(`${API_URL}/grades/student/${targetStudentId}`);
        if (!res.ok) {
          throw new Error(
            await parseErrorMessage(
              res,
              'Gagal memuat riwayat nilai mahasiswa',
            ),
          );
        }
        const data: StudentGradesResponse = await res.json();
        if (!ignore) {
          setStudentGrades(data);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat riwayat nilai mahasiswa',
          );
          setStudentGrades(null);
        }
      } finally {
        if (!ignore) {
          setLoadedStudentKey(key);
        }
      }
    }

    void loadStudentGrades();

    return () => {
      ignore = true;
    };
  }, [activeTab, selectedStudentId, studentRefreshKey]);

  const openGradeForm = (submission: AssignmentSubmissionItem) => {
    setError('');
    setSuccessMessage('');
    setActiveSubmission(submission);

    if (submission.grade) {
      setEditingGradeId(submission.grade.id);
      setScoreInput(String(submission.grade.score));
      setFeedbackInput(submission.grade.feedback ?? '');
    } else {
      setEditingGradeId(null);
      setScoreInput('');
      setFeedbackInput('');
    }
  };

  const closeGradeForm = () => {
    setActiveSubmission(null);
    setEditingGradeId(null);
    setScoreInput('');
    setFeedbackInput('');
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmission || !selectedGraderId) {
      setError('Pilih akun penilai terlebih dahulu sebelum menyimpan nilai.');
      return;
    }

    const parsedScore = Number(scoreInput);
    if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      setError('Nilai harus berupa angka antara 0 sampai 100.');
      return;
    }

    setSubmittingGrade(true);
    setError('');
    setSuccessMessage('');

    try {
      const isEditing = editingGradeId !== null;
      const url = isEditing
        ? `${API_URL}/grades/${editingGradeId}`
        : `${API_URL}/grades`;
      const method = isEditing ? 'PATCH' : 'POST';

      const payload = isEditing
        ? {
            score: parsedScore,
            feedback: feedbackInput,
            gradedBy: Number(selectedGraderId),
          }
        : {
            submissionId: activeSubmission.id,
            score: parsedScore,
            feedback: feedbackInput.trim() ? feedbackInput : undefined,
            gradedBy: Number(selectedGraderId),
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(
          await parseErrorMessage(res, 'Gagal menyimpan nilai mahasiswa'),
        );
      }

      setSuccessMessage(
        isEditing
          ? `Nilai untuk ${activeSubmission.student.name} berhasil diperbarui.`
          : `Nilai untuk ${activeSubmission.student.name} berhasil disimpan.`,
      );
      closeGradeForm();

      if (selectedAssignmentId) {
        setAssignmentRefreshKey((prev) => prev + 1);
      }
      if (selectedStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan',
      );
    } finally {
      setSubmittingGrade(false);
    }
  };

  const handleDeleteGrade = async (submission: AssignmentSubmissionItem) => {
    if (!submission.grade) return;

    const confirmed = window.confirm(
      `Yakin ingin menghapus nilai milik "${submission.student.name}" (Skor: ${submission.grade.score})?`,
    );
    if (!confirmed) return;

    setError('');
    setSuccessMessage('');

    try {
      const res = await fetch(`${API_URL}/grades/${submission.grade.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        throw new Error(
          await parseErrorMessage(res, 'Gagal menghapus nilai mahasiswa'),
        );
      }

      if (activeSubmission?.id === submission.id) {
        closeGradeForm();
      }

      setSuccessMessage(
        `Nilai untuk ${submission.student.name} berhasil dihapus.`,
      );

      if (selectedAssignmentId) {
        setAssignmentRefreshKey((prev) => prev + 1);
      }
      if (selectedStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus',
      );
    }
  };

  const selectedClassObj = classes.find((c) => c.id === selectedClassId);
  const selectedGraderObj = lecturers.find((l) => l.id === selectedGraderId);
  const isGraderAuthorized =
    selectedClassObj && selectedGraderObj
      ? selectedGraderObj.role === 'ADMIN' ||
        selectedClassObj.lecturerId === selectedGraderObj.id
      : true;

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Penilaian &amp; Feedback</h1>
          <p className="text-sm text-gray-400">
            Kelola penilaian tugas mahasiswa dan pantau riwayat nilai
          </p>
        </div>
        <Link
          href="/classes"
          className="px-4 py-2 border border-gray-300 bg-white text-gray-800 rounded-lg hover:bg-gray-100 text-sm font-medium"
        >
          ← Manajemen Kelas
        </Link>
      </div>

      {/* Tab Mode Dosen & Mode Mahasiswa */}
      <div className="flex gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('lecturer');
            setError('');
            setSuccessMessage('');
          }}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'lecturer'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
          }`}
        >
          Mode Dosen
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('student');
            setError('');
            setSuccessMessage('');
          }}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'student'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
          }`}
        >
          Mode Mahasiswa
        </button>
      </div>

      {/* Alert Error & Sukses */}
      {error && (
        <div className="p-3 bg-red-100 border border-red-300 text-red-800 rounded-lg text-sm">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-green-100 border border-green-300 text-green-800 rounded-lg text-sm">
          {successMessage}
        </div>
      )}

      {initialLoading ? (
        <p className="text-gray-400">Memuat data penilaian...</p>
      ) : activeTab === 'lecturer' ? (
        /* ==================== MODE DOSEN ==================== */
        <div className="space-y-6">
          {/* Filter Panel */}
          <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-gray-900">
              Filter Kelas, Tugas &amp; Akun Penilai
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Pilih Kelas
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : '';
                    setSelectedClassId(nextId);
                    setActiveSubmission(null);
                    setEditingGradeId(null);
                    if (!nextId) {
                      setAssignments([]);
                      setSelectedAssignmentId('');
                      setAssignmentGrades(null);
                      setLoadedClassId(null);
                    }
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((kelas) => (
                    <option key={kelas.id} value={kelas.id}>
                      {kelas.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Pilih Tugas
                </label>
                <select
                  value={selectedAssignmentId}
                  disabled={loadingAssignments || assignments.length === 0}
                  onChange={(e) => {
                    const nextAssignmentId = e.target.value
                      ? Number(e.target.value)
                      : '';
                    setSelectedAssignmentId(nextAssignmentId);
                    setActiveSubmission(null);
                    setEditingGradeId(null);
                    if (!nextAssignmentId) {
                      setAssignmentGrades(null);
                    }
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm disabled:bg-gray-100"
                >
                  <option value="">
                    {loadingAssignments
                      ? 'Memuat tugas...'
                      : assignments.length === 0
                        ? 'Belum ada tugas'
                        : '-- Pilih Tugas --'}
                  </option>
                  {assignments.map((assignment) => (
                    <option key={assignment.id} value={assignment.id}>
                      {assignment.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Akun Penilai (Simulasi Auth)
                </label>
                <select
                  value={selectedGraderId}
                  onChange={(e) => {
                    setSelectedGraderId(
                      e.target.value ? Number(e.target.value) : '',
                    );
                    setError('');
                    setSuccessMessage('');
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm"
                >
                  <option value="">-- Pilih Penilai --</option>
                  {lecturers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} [{user.role}] ({user.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedClassObj && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs text-gray-600">
                <span>
                  Dosen pengampu kelas:{' '}
                  <strong className="text-gray-900">
                    {selectedClassObj.lecturer.name}
                  </strong>{' '}
                  ({selectedClassObj.lecturer.email})
                </span>
                {selectedGraderObj && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full border font-medium ${
                      isGraderAuthorized
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isGraderAuthorized
                      ? 'Akun penilai berhak menilai kelas ini'
                      : 'Akun bukan pengampu kelas ini (uji penolakan 403)'}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Ringkasan & Daftar Submission */}
          {loadingSubmissions ? (
            <p className="text-gray-400">Memuat daftar pengumpulan tugas...</p>
          ) : !assignmentGrades ? (
            <div className="p-8 text-center bg-white text-gray-600 border border-gray-200 rounded-xl shadow-sm">
              Pilih kelas dan tugas untuk melihat daftar pengumpulan mahasiswa.
            </div>
          ) : (
            <div className="space-y-6">
              {/* 4 Kartu Ringkasan */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Total Pengumpulan
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {assignmentGrades.summary.totalSubmissions}
                  </p>
                </div>

                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Sudah Dinilai
                  </p>
                  <p className="mt-2 text-2xl font-bold text-green-600">
                    {assignmentGrades.summary.gradedCount}
                  </p>
                </div>

                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Belum Dinilai
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-600">
                    {assignmentGrades.summary.ungradedCount}
                  </p>
                </div>

                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Rata-rata Nilai
                  </p>
                  <p className="mt-2 text-2xl font-bold text-blue-600">
                    {assignmentGrades.summary.averageScore !== null
                      ? assignmentGrades.summary.averageScore.toFixed(2)
                      : '-'}
                  </p>
                  {assignmentGrades.summary.highestScore !== null &&
                    assignmentGrades.summary.lowestScore !== null && (
                      <p className="mt-1 text-xs text-gray-500">
                        Tertinggi: {assignmentGrades.summary.highestScore} |
                        Terendah: {assignmentGrades.summary.lowestScore}
                      </p>
                    )}
                </div>
              </div>

              {/* Form Beri / Edit Nilai */}
              {activeSubmission && (
                <form
                  onSubmit={handleGradeSubmit}
                  className="p-5 bg-white text-gray-900 border border-blue-200 rounded-xl shadow-sm space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        {editingGradeId !== null
                          ? 'Edit Nilai Mahasiswa'
                          : 'Beri Nilai Mahasiswa'}
                      </h3>
                      <p className="text-sm text-gray-600">
                        Mahasiswa:{' '}
                        <strong>{activeSubmission.student.name}</strong> (
                        {activeSubmission.student.email})
                      </p>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      Submission #{activeSubmission.id}
                    </span>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nilai (0 – 100) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={100}
                        step="0.01"
                        value={scoreInput}
                        onChange={(e) => setScoreInput(e.target.value)}
                        placeholder="Contoh: 85.5"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 placeholder:text-gray-400"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Feedback Dosen (Opsional, maks. 2000 karakter)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={feedbackInput}
                        onChange={(e) => setFeedbackInput(e.target.value)}
                        placeholder="Tulis catatan evaluasi atau saran perbaikan untuk mahasiswa..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 placeholder:text-gray-400"
                      />
                      <p className="mt-1 text-right text-xs text-gray-400">
                        {feedbackInput.length}/2000 karakter
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={closeGradeForm}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 text-sm"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submittingGrade}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium"
                    >
                      {submittingGrade
                        ? 'Menyimpan...'
                        : editingGradeId !== null
                          ? 'Perbarui Nilai'
                          : 'Simpan Nilai'}
                    </button>
                  </div>
                </form>
              )}

              {/* Daftar Submission */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">
                    Daftar Pengumpulan: {assignmentGrades.assignment.title}
                  </h2>
                  <span className="text-xs text-gray-400">
                    Deadline:{' '}
                    {formatDateTime(assignmentGrades.assignment.deadline)}
                  </span>
                </div>

                {assignmentGrades.submissions.length === 0 ? (
                  <div className="p-8 text-center bg-white text-gray-600 border border-gray-200 rounded-xl shadow-sm">
                    Belum ada mahasiswa yang mengumpulkan tugas ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {assignmentGrades.submissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-gray-900">
                                {sub.student.name}
                              </h3>
                              <span className="text-xs text-gray-500">
                                ({sub.student.email})
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">
                              Dikumpulkan: {formatDateTime(sub.submittedAt)} ·
                              File:{' '}
                              <code className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-800">
                                {sub.fileUrl}
                              </code>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {sub.grade ? (
                              <span
                                className={`px-3 py-1 rounded-full text-sm font-semibold border ${getScoreBadgeClasses(
                                  sub.grade.score,
                                )}`}
                              >
                                Nilai: {sub.grade.score}
                              </span>
                            ) : (
                              <span className="px-3 py-1 rounded-full text-xs font-medium border bg-amber-100 text-amber-800 border-amber-200">
                                Belum Dinilai
                              </span>
                            )}
                          </div>
                        </div>

                        {sub.grade && (
                          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg space-y-1 text-sm">
                            <p className="text-gray-800">
                              <span className="font-medium text-gray-700">
                                Feedback:
                              </span>{' '}
                              {sub.grade.feedback || (
                                <span className="italic text-gray-500">
                                  Tidak ada catatan feedback.
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-gray-500">
                              Dinilai oleh{' '}
                              <span className="font-medium text-gray-700">
                                {sub.grade.grader.name}
                              </span>{' '}
                              pada {formatDateTime(sub.grade.gradedAt)}
                            </p>
                          </div>
                        )}

                        <div className="pt-2 border-t border-gray-100 flex justify-end gap-2">
                          {sub.grade ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openGradeForm(sub)}
                                className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100"
                              >
                                Edit Nilai
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteGrade(sub)}
                                className="px-3 py-1.5 text-xs font-medium border border-red-200 rounded-lg text-red-600 hover:bg-red-50"
                              >
                                Hapus Nilai
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openGradeForm(sub)}
                              className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                            >
                              Beri Nilai
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== MODE MAHASISWA ==================== */
        <div className="space-y-6">
          {/* Filter Pilih Mahasiswa */}
          <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm space-y-3">
            <label className="block text-sm font-medium text-gray-700">
              Pilih Mahasiswa
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => {
                const nextStudentId = e.target.value
                  ? Number(e.target.value)
                  : '';
                setSelectedStudentId(nextStudentId);
                if (!nextStudentId) {
                  setStudentGrades(null);
                }
                setError('');
                setSuccessMessage('');
              }}
              className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm"
            >
              <option value="">-- Pilih Mahasiswa --</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name} ({student.email})
                </option>
              ))}
            </select>
          </div>

          {loadingStudentGrades ? (
            <p className="text-gray-400">Memuat riwayat nilai mahasiswa...</p>
          ) : !studentGrades ? (
            <div className="p-8 text-center bg-white text-gray-600 border border-gray-200 rounded-xl shadow-sm">
              Pilih mahasiswa untuk melihat riwayat nilai dan feedback dosen.
            </div>
          ) : (
            <div className="space-y-6">
              {/* 2 Kartu Ringkasan Mahasiswa */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Total Tugas Dinilai
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {studentGrades.summary.totalGraded}
                  </p>
                </div>

                <div className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm">
                  <p className="text-xs font-medium text-gray-500 uppercase">
                    Rata-rata Nilai
                  </p>
                  <p className="mt-2 text-2xl font-bold text-blue-600">
                    {studentGrades.summary.averageScore !== null
                      ? studentGrades.summary.averageScore.toFixed(2)
                      : '-'}
                  </p>
                </div>
              </div>

              {/* Daftar Riwayat Nilai */}
              {studentGrades.grades.length === 0 ? (
                <div className="p-8 text-center bg-white text-gray-600 border border-gray-200 rounded-xl shadow-sm">
                  Belum ada tugas yang dinilai untuk{' '}
                  <strong>{studentGrades.student.name}</strong>.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {studentGrades.grades.map((grade) => (
                    <div
                      key={grade.id}
                      className="p-5 bg-white text-gray-900 border border-gray-200 rounded-xl shadow-sm flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                              {grade.submission.assignment.class.name}
                            </p>
                            <h3 className="text-base font-semibold text-gray-900 mt-0.5">
                              {grade.submission.assignment.title}
                            </h3>
                          </div>
                          <span
                            className={`shrink-0 px-3 py-1 rounded-full text-sm font-bold border ${getScoreBadgeClasses(
                              grade.score,
                            )}`}
                          >
                            {grade.score}
                          </span>
                        </div>

                        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">
                          <p className="text-xs font-medium text-gray-500 mb-1">
                            Feedback Dosen
                          </p>
                          <p>
                            {grade.feedback || (
                              <span className="italic text-gray-400">
                                Belum ada catatan feedback dari dosen.
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                        <span>
                          Penilai:{' '}
                          <strong className="text-gray-800">
                            {grade.grader.name}
                          </strong>
                        </span>
                        <span>Dinilai: {formatDateTime(grade.gradedAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
