'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { errorMessage, request } from '@/services/api';
import { getSubmissionOpenHref } from '@/services/submissions';

type ActiveTab = 'lecturer' | 'student';
type StatusFilter = 'all' | 'graded' | 'ungraded';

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

interface LetterGradeInfo {
  letter: string;
  label: string;
  badgeClass: string;
}

function getLetterGrade(score: number): LetterGradeInfo {
  if (score >= 85) {
    return {
      letter: 'A',
      label: 'Sangat Baik',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (score >= 80) {
    return {
      letter: 'A-',
      label: 'Sangat Baik',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (score >= 75) {
    return {
      letter: 'B+',
      label: 'Baik Sekali',
      badgeClass: 'bg-teal-100 text-teal-800 border-teal-300',
    };
  }
  if (score >= 70) {
    return {
      letter: 'B',
      label: 'Baik',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    };
  }
  if (score >= 65) {
    return {
      letter: 'B-',
      label: 'Cukup Baik',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (score >= 60) {
    return {
      letter: 'C+',
      label: 'Cukup',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  if (score >= 55) {
    return {
      letter: 'C',
      label: 'Cukup',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (score >= 45) {
    return {
      letter: 'D',
      label: 'Kurang',
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    };
  }
  return {
    letter: 'E',
    label: 'Sangat Kurang',
    badgeClass: 'bg-red-100 text-red-800 border-red-300',
  };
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function resolveSubmissionHref(submissionId: number, url: string): string | null {
  return getSubmissionOpenHref(submissionId, url, true);
}

function GradesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialClassParam = Number(searchParams.get('classId') ?? '');
  const initialAssignmentParam = Number(searchParams.get('assignmentId') ?? '');
  const isStaff = user?.role === 'ADMIN' || user?.role === 'LECTURER';
  const [staffTab, setStaffTab] = useState<ActiveTab>('lecturer');
  const activeTab: ActiveTab = isStaff ? staffTab : 'student';

  // Shared master data (untuk ADMIN / LECTURER)
  const [classes, setClasses] = useState<ClassListItem[]>([]);
  const [students, setStudents] = useState<UserSummary[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Mode Dosen/Admin state
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('');
  const [assignments, setAssignments] = useState<AssignmentBrief[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | ''>(
    '',
  );
  const [loadedClassId, setLoadedClassId] = useState<number | null>(null);
  const [assignmentRefreshKey, setAssignmentRefreshKey] = useState(0);
  const [loadedAssignmentKey, setLoadedAssignmentKey] = useState('');
  const [assignmentGrades, setAssignmentGrades] =
    useState<AssignmentGradesResponse | null>(null);

  // Filter tabel Grader Report
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Form Input / Edit Nilai
  const [activeSubmission, setActiveSubmission] =
    useState<AssignmentSubmissionItem | null>(null);
  const [editingGradeId, setEditingGradeId] = useState<number | null>(null);
  const [scoreInput, setScoreInput] = useState('');
  const [feedbackInput, setFeedbackInput] = useState('');
  const [submittingGrade, setSubmittingGrade] = useState(false);

  // Mode Mahasiswa / User Report state
  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const effectiveStudentId: number | '' = isStaff
    ? selectedStudentId
    : (user?.id ?? '');
  const [studentRefreshKey, setStudentRefreshKey] = useState(0);
  const [loadedStudentKey, setLoadedStudentKey] = useState('');
  const [studentGrades, setStudentGrades] =
    useState<StudentGradesResponse | null>(null);

  const loadingAssignments =
    isStaff && selectedClassId !== '' && loadedClassId !== selectedClassId;
  const currentAssignmentKey =
    isStaff && selectedAssignmentId
      ? `${selectedAssignmentId}:${assignmentRefreshKey}`
      : '';
  const loadingSubmissions =
    currentAssignmentKey !== '' && loadedAssignmentKey !== currentAssignmentKey;
  const currentStudentKey =
    activeTab === 'student' && effectiveStudentId
      ? `${effectiveStudentId}:${studentRefreshKey}`
      : '';
  const loadingStudentGrades =
    currentStudentKey !== '' && loadedStudentKey !== currentStudentKey;

  // Muat daftar kelas & mahasiswa untuk ADMIN / LECTURER
  useEffect(() => {
    if (!user || !isStaff) return;

    let ignore = false;

    async function loadMasterData() {
      setInitialLoading(true);
      try {
        const [classesRes, studentsRes] = await Promise.all([
          request<ClassListItem[]>('/classes'),
          request<UserSummary[]>('/grades/students'),
        ]);
        if (ignore) return;

        const allClasses = classesRes.data ?? [];
        const scopedClasses =
          user?.role === 'LECTURER'
            ? allClasses.filter((c) => c.lecturerId === user.id)
            : allClasses;
        const studentsData = studentsRes.data ?? [];

        setClasses(scopedClasses);
        setStudents(studentsData);

        if (scopedClasses.length > 0) {
          const matchedClass = Number.isInteger(initialClassParam)
            ? scopedClasses.find((c) => c.id === initialClassParam)
            : undefined;
          setSelectedClassId(matchedClass ? matchedClass.id : scopedClasses[0].id);
        } else {
          setSelectedClassId('');
        }

        if (studentsData.length > 0) {
          setSelectedStudentId(studentsData[0].id);
        }
        setError('');
      } catch (err: unknown) {
        if (!ignore) {
          setError(errorMessage(err));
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
  }, [user, isStaff, initialClassParam]);

  // Muat daftar tugas saat kelas berubah (khusus ADMIN / LECTURER)
  useEffect(() => {
    if (!isStaff || !selectedClassId) return;

    let ignore = false;
    const targetClassId = Number(selectedClassId);

    async function loadClassAssignments() {
      try {
        const res = await request<ClassDetailResponse>(
          `/classes/${targetClassId}`,
        );
        if (ignore) return;

        const list = res.data.assignments ?? [];
        setAssignments(list);
        const matchedAssignment =
          Number.isInteger(initialAssignmentParam) &&
          targetClassId === initialClassParam
            ? list.find((a) => a.id === initialAssignmentParam)
            : undefined;
        setSelectedAssignmentId(
          matchedAssignment
            ? matchedAssignment.id
            : list.length > 0
              ? list[0].id
              : '',
        );
        if (list.length === 0) {
          setAssignmentGrades(null);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(errorMessage(err));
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
  }, [isStaff, selectedClassId, initialClassParam, initialAssignmentParam]);

  // Muat data penilaian per tugas (khusus ADMIN / LECTURER)
  useEffect(() => {
    if (!isStaff || !selectedAssignmentId) return;

    let ignore = false;
    const targetAssignmentId = Number(selectedAssignmentId);
    const key = `${targetAssignmentId}:${assignmentRefreshKey}`;

    async function loadAssignmentGrades() {
      try {
        const res = await request<AssignmentGradesResponse>(
          `/grades/assignment/${targetAssignmentId}`,
        );
        if (!ignore) {
          setAssignmentGrades(res.data);
          setError('');
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(errorMessage(err));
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
  }, [isStaff, selectedAssignmentId, assignmentRefreshKey]);

  // Muat riwayat nilai mahasiswa
  useEffect(() => {
    if (activeTab !== 'student' || !effectiveStudentId) return;

    let ignore = false;
    const targetStudentId = Number(effectiveStudentId);
    const key = `${targetStudentId}:${studentRefreshKey}`;

    async function loadStudentGrades() {
      try {
        const res = await request<StudentGradesResponse>(
          `/grades/student/${targetStudentId}`,
        );
        if (!ignore) {
          setStudentGrades(res.data);
          setError('');
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(errorMessage(err));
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
  }, [activeTab, effectiveStudentId, studentRefreshKey]);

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
    if (!activeSubmission || !isStaff) return;

    const parsedScore = Number(scoreInput);
    if (
      scoreInput.trim() === '' ||
      Number.isNaN(parsedScore) ||
      parsedScore < 0 ||
      parsedScore > 100
    ) {
      setError('Nilai harus berupa angka antara 0 sampai 100.');
      return;
    }

    setSubmittingGrade(true);
    setError('');
    setSuccessMessage('');

    try {
      const isEditing = editingGradeId !== null;

      if (isEditing) {
        await request(`/grades/${editingGradeId}`, {
          method: 'PATCH',
          body: {
            score: parsedScore,
            feedback: feedbackInput,
          },
        });
      } else {
        await request('/grades', {
          method: 'POST',
          body: {
            submissionId: activeSubmission.id,
            score: parsedScore,
            feedback: feedbackInput.trim() ? feedbackInput : undefined,
          },
        });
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
      if (effectiveStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setSubmittingGrade(false);
    }
  };

  const handleDeleteGrade = async (submission: AssignmentSubmissionItem) => {
    if (!submission.grade || !isStaff) return;

    const confirmed = window.confirm(
      `Yakin ingin menghapus nilai milik "${submission.student.name}" (Skor: ${submission.grade.score})?`,
    );
    if (!confirmed) return;

    setError('');
    setSuccessMessage('');

    try {
      await request(`/grades/${submission.grade.id}`, {
        method: 'DELETE',
      });

      if (activeSubmission?.id === submission.id) {
        closeGradeForm();
      }

      setSuccessMessage(
        `Nilai untuk ${submission.student.name} berhasil dihapus.`,
      );

      if (selectedAssignmentId) {
        setAssignmentRefreshKey((prev) => prev + 1);
      }
      if (effectiveStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  const selectedClassObj = classes.find((c) => c.id === selectedClassId);

  const parsedPreviewScore =
    scoreInput.trim() !== '' ? Number(scoreInput) : Number.NaN;
  const liveLetterPreview =
    !Number.isNaN(parsedPreviewScore) &&
    parsedPreviewScore >= 0 &&
    parsedPreviewScore <= 100
      ? getLetterGrade(parsedPreviewScore)
      : null;

  const filteredSubmissions = (assignmentGrades?.submissions ?? []).filter(
    (sub) => {
      if (statusFilter === 'graded' && !sub.grade) return false;
      if (statusFilter === 'ungraded' && sub.grade) return false;

      const keyword = searchQuery.trim().toLowerCase();
      if (!keyword) return true;

      return (
        sub.student.name.toLowerCase().includes(keyword) ||
        sub.student.email.toLowerCase().includes(keyword) ||
        sub.fileUrl.toLowerCase().includes(keyword)
      );
    },
  );

  const assignmentAverageGrade =
    assignmentGrades && assignmentGrades.summary.averageScore !== null
      ? getLetterGrade(assignmentGrades.summary.averageScore)
      : null;

  const studentAverageGrade =
    studentGrades && studentGrades.summary.averageScore !== null
      ? getLetterGrade(studentGrades.summary.averageScore)
      : null;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="panel overflow-hidden border-l-4 border-l-[#0f3d33]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0f3d33]">
              {activeTab === 'lecturer'
                ? 'Buku Nilai • Laporan Penilai'
                : 'Buku Nilai • Laporan Mahasiswa'}
            </p>
            <h1>
              {activeTab === 'lecturer'
                ? selectedClassObj
                  ? selectedClassObj.name
                  : 'Penilaian & Umpan Balik Tugas'
                : 'Rekap Nilai & Umpan Balik'}
            </h1>
            <p className="muted small">
              {activeTab === 'lecturer'
                ? 'Kelola skor dan umpan balik pengumpulan tugas mahasiswa pada kelas yang Anda ampu.'
                : 'Pantau seluruh nilai tugas dan umpan balik dari dosen pengampu.'}
            </p>
          </div>

          {isStaff && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStaffTab('lecturer');
                  setError('');
                  setSuccessMessage('');
                }}
                className={
                  activeTab === 'lecturer' ? 'btn btn-primary' : 'btn'
                }
              >
                Penilaian Tugas
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffTab('student');
                  setError('');
                  setSuccessMessage('');
                }}
                className={activeTab === 'student' ? 'btn btn-primary' : 'btn'}
              >
                Laporan per Mahasiswa
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Notifikasi */}
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}
      {successMessage && (
        <div className="notice notice-ok" role="status">
          {successMessage}
        </div>
      )}

      {isStaff && initialLoading ? (
        <p className="muted">Memuat data buku nilai...</p>
      ) : activeTab === 'lecturer' && isStaff ? (
        <div className="space-y-5">
          {/* Panel Filter Kelas & Tugas */}
          <section className="panel grid gap-4 md:grid-cols-2">
            <label className="field">
              <span>Mata Kuliah</span>
              <select
                value={selectedClassId}
                onChange={(e) => {
                  const nextClassId = e.target.value
                    ? Number(e.target.value)
                    : '';
                  setSelectedClassId(nextClassId);
                  setSelectedAssignmentId('');
                  setAssignments([]);
                  setAssignmentGrades(null);
                  closeGradeForm();
                  setError('');
                  setSuccessMessage('');
                }}
              >
                <option value="">
                  {classes.length === 0
                    ? 'Belum ada kelas yang Anda ampu'
                    : '-- Pilih Mata Kuliah --'}
                </option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} — {cls.lecturer.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Aktivitas Tugas</span>
              <select
                value={selectedAssignmentId}
                disabled={!selectedClassId || loadingAssignments}
                onChange={(e) => {
                  const nextId = e.target.value ? Number(e.target.value) : '';
                  setSelectedAssignmentId(nextId);
                  closeGradeForm();
                  if (!nextId) setAssignmentGrades(null);
                  setError('');
                  setSuccessMessage('');
                }}
              >
                <option value="">
                  {loadingAssignments
                    ? 'Memuat aktivitas tugas...'
                    : assignments.length === 0
                      ? 'Belum ada tugas pada kelas ini'
                      : '-- Pilih Aktivitas Tugas --'}
                </option>
                {assignments.map((assignment) => (
                  <option key={assignment.id} value={assignment.id}>
                    {assignment.title}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {/* Form Input / Edit Nilai */}
          {activeSubmission && (
            <form
              onSubmit={handleGradeSubmit}
              className="panel space-y-5 border-2 border-[#0f3d33]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0f3d33]">
                    {editingGradeId !== null
                      ? 'Perbarui Penilaian'
                      : 'Input Penilaian Baru'}
                  </span>
                  <h2>
                    {activeSubmission.student.name}{' '}
                    <span className="text-sm font-normal text-slate-500">
                      ({activeSubmission.student.email})
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Submission #{activeSubmission.id} · Berkas:{' '}
                    {resolveSubmissionHref(
                      activeSubmission.id,
                      activeSubmission.fileUrl,
                    ) ? (
                      <a
                        href={
                          resolveSubmissionHref(
                            activeSubmission.id,
                            activeSubmission.fileUrl,
                          ) ?? '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[#0f3d33] underline"
                      >
                        {activeSubmission.fileUrl}
                      </a>
                    ) : (
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                        {activeSubmission.fileUrl}
                      </code>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5">
                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Pratinjau Mutu
                    </p>
                    <p className="text-xs text-slate-600">
                      {liveLetterPreview
                        ? liveLetterPreview.label
                        : 'Masukkan skor 0–100'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-10 min-w-11 items-center justify-center rounded-lg border px-2.5 text-base font-extrabold ${
                      liveLetterPreview
                        ? liveLetterPreview.badgeClass
                        : 'border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    {liveLetterPreview ? liveLetterPreview.letter : '–'}
                  </span>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <label className="field">
                  <span>Nilai (0 – 100) *</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    required
                    value={scoreInput}
                    onChange={(e) => setScoreInput(e.target.value)}
                    placeholder="Contoh: 87.5"
                  />
                </label>

                <label className="field md:col-span-2">
                  <span>Umpan Balik (Opsional)</span>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={feedbackInput}
                    onChange={(e) => setFeedbackInput(e.target.value)}
                    placeholder="Tuliskan catatan evaluasi untuk mahasiswa..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f3d33] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeGradeForm}
                  className="btn"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingGrade}
                  className="btn btn-primary"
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

          {/* Ringkasan & Tabel Submissions */}
          {loadingSubmissions ? (
            <p className="muted">Memuat daftar pengumpulan tugas...</p>
          ) : !assignmentGrades ? (
            <div className="panel empty">
              Pilih mata kuliah dan aktivitas tugas untuk melihat daftar pengumpulan mahasiswa.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Kartu Statistik */}
              <dl className="stats">
                <div className="stat">
                  <dt>Total Pengumpulan</dt>
                  <dd>{assignmentGrades.summary.totalSubmissions}</dd>
                </div>
                <div className="stat">
                  <dt>Sudah Dinilai</dt>
                  <dd>{assignmentGrades.summary.gradedCount}</dd>
                </div>
                <div className="stat">
                  <dt>Belum Dinilai</dt>
                  <dd>{assignmentGrades.summary.ungradedCount}</dd>
                </div>
                <div className="stat">
                  <dt>
                    Rata-rata
                    {assignmentAverageGrade
                      ? ` (${assignmentAverageGrade.letter})`
                      : ''}
                  </dt>
                  <dd>
                    {assignmentGrades.summary.averageScore !== null
                      ? assignmentGrades.summary.averageScore.toFixed(2)
                      : '–'}
                  </dd>
                </div>
              </dl>

              {/* Toolbar Filter */}
              <div className="panel flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama mahasiswa, email, atau berkas..."
                  className="flex-1"
                />
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as StatusFilter)
                  }
                  className="sm:w-52"
                >
                  <option value="all">Semua Status</option>
                  <option value="graded">Sudah Dinilai</option>
                  <option value="ungraded">Belum Dinilai</option>
                </select>
              </div>

              {/* Tabel Pengumpulan */}
              {filteredSubmissions.length === 0 ? (
                <div className="panel empty">
                  Tidak ada pengumpulan tugas yang sesuai dengan filter.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Mahasiswa</th>
                        <th>Berkas &amp; Waktu Kumpul</th>
                        <th>Nilai</th>
                        <th>Umpan Balik</th>
                        <th className="right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSubmissions.map((sub) => {
                        const letterInfo = sub.grade
                          ? getLetterGrade(sub.grade.score)
                          : null;

                        return (
                          <tr key={sub.id}>
                            <td>
                              <div className="flex items-center gap-2.5">
                                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e6f4ec] text-xs font-bold text-[#0f3d33]">
                                  {getInitials(sub.student.name)}
                                </span>
                                <div>
                                  <div className="cell-main">
                                    {sub.student.name}
                                  </div>
                                  <div className="cell-sub">
                                    {sub.student.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="space-y-0.5 text-xs">
                                {resolveSubmissionHref(sub.id, sub.fileUrl) ? (
                                  <a
                                    href={
                                      resolveSubmissionHref(
                                        sub.id,
                                        sub.fileUrl,
                                      ) ?? '#'
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[#0f3d33] hover:underline"
                                  >
                                    {sub.fileUrl}
                                  </a>
                                ) : (
                                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                                    {sub.fileUrl}
                                  </code>
                                )}
                                <p className="text-slate-500">
                                  {formatDateTime(sub.submittedAt)}
                                </p>
                              </div>
                            </td>
                            <td>
                              {sub.grade && letterInfo ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-base font-bold text-slate-900">
                                    {sub.grade.score}
                                  </span>
                                  <span
                                    className={`rounded border px-2 py-0.5 text-xs font-bold ${letterInfo.badgeClass}`}
                                  >
                                    {letterInfo.letter}
                                  </span>
                                </div>
                              ) : (
                                <span className="badge">Belum dinilai</span>
                              )}
                            </td>
                            <td className="max-w-xs text-xs text-slate-600">
                              {sub.grade?.feedback || (
                                <span className="text-slate-400">–</span>
                              )}
                            </td>
                            <td className="actions right">
                              {sub.grade ? (
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openGradeForm(sub)}
                                    className="link-btn"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGrade(sub)}
                                    className="link-btn danger"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openGradeForm(sub)}
                                  className="btn btn-primary"
                                >
                                  Nilai
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ==================== LAPORAN NILAI MAHASISWA ==================== */
        <div className="space-y-5">
          {isStaff && (
            <section className="panel">
              <label className="field">
                <span>Pilih Mahasiswa</span>
                <select
                  value={selectedStudentId}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : '';
                    setSelectedStudentId(nextId);
                    if (!nextId) setStudentGrades(null);
                    setError('');
                    setSuccessMessage('');
                  }}
                >
                  <option value="">-- Pilih Mahasiswa --</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.email})
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}

          {/* Ringkasan Nilai Mahasiswa */}
          <dl className="stats">
            <div className="stat">
              <dt>Tugas Dinilai</dt>
              <dd>{studentGrades ? studentGrades.summary.totalGraded : '–'}</dd>
            </div>
            <div className="stat">
              <dt>
                Rata-rata Nilai
                {studentAverageGrade ? ` (${studentAverageGrade.letter})` : ''}
              </dt>
              <dd>
                {studentGrades && studentGrades.summary.averageScore !== null
                  ? studentGrades.summary.averageScore.toFixed(2)
                  : '–'}
              </dd>
            </div>
          </dl>

          {loadingStudentGrades ? (
            <p className="muted">Memuat laporan nilai mahasiswa...</p>
          ) : !studentGrades || studentGrades.grades.length === 0 ? (
            <div className="panel empty">
              Belum ada tugas yang dinilai untuk akun ini.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mata Kuliah &amp; Tugas</th>
                    <th>Berkas</th>
                    <th>Nilai</th>
                    <th>Umpan Balik</th>
                    <th>Dinilai Oleh</th>
                  </tr>
                </thead>
                <tbody>
                  {studentGrades.grades.map((record) => {
                    const letterInfo = getLetterGrade(record.score);
                    return (
                      <tr key={record.id}>
                        <td>
                          <Link
                            href={`/classes/${record.submission.assignment.class.id}`}
                            className="text-xs font-semibold text-[#0f3d33] hover:underline"
                          >
                            {record.submission.assignment.class.name}
                          </Link>
                          <div className="cell-main">
                            {record.submission.assignment.title}
                          </div>
                        </td>
                        <td className="text-xs">
                          {resolveSubmissionHref(
                            record.submission.id,
                            record.submission.fileUrl,
                          ) ? (
                            <a
                              href={
                                resolveSubmissionHref(
                                  record.submission.id,
                                  record.submission.fileUrl,
                                ) ?? '#'
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-[#0f3d33] hover:underline"
                            >
                              {record.submission.fileUrl}
                            </a>
                          ) : (
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                              {record.submission.fileUrl}
                            </code>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-slate-900">
                              {record.score}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-xs font-bold ${letterInfo.badgeClass}`}
                            >
                              {letterInfo.letter}
                            </span>
                          </div>
                        </td>
                        <td className="max-w-xs text-xs text-slate-600">
                          {record.feedback || (
                            <span className="text-slate-400">–</span>
                          )}
                        </td>
                        <td className="text-xs text-slate-600">
                          <div className="font-semibold text-slate-800">
                            {record.grader.name}
                          </div>
                          <div className="text-slate-500">
                            {formatDateTime(record.gradedAt)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function GradesPage() {
  return (
    <Suspense fallback={<p className="muted">Memuat halaman penilaian...</p>}>
      <GradesContent />
    </Suspense>
  );
}
