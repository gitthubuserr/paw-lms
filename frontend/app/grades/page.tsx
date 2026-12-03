'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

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

  // Filter tabel Grader Report
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Form Input / Edit Nilai state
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

  // Muat daftar kelas, akun penilai (dosen/admin), dan mahasiswa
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

  // Muat daftar tugas saat mata kuliah berubah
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
  const selectedStudentObj = students.find((s) => s.id === selectedStudentId);

  const isGraderAuthorized =
    selectedClassObj && selectedGraderObj
      ? selectedGraderObj.role === 'ADMIN' ||
        selectedClassObj.lecturerId === selectedGraderObj.id
      : true;

  const activeAccount =
    activeTab === 'lecturer' ? selectedGraderObj : selectedStudentObj;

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

  const classLinkHref = selectedClassId
    ? `/classes/${selectedClassId}`
    : '/classes';

  const assignmentAverageGrade =
    assignmentGrades && assignmentGrades.summary.averageScore !== null
      ? getLetterGrade(assignmentGrades.summary.averageScore)
      : null;

  const studentAverageGrade =
    studentGrades && studentGrades.summary.averageScore !== null
      ? getLetterGrade(studentGrades.summary.averageScore)
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-slate-800">
      {/* ==================== STICKY TOP NAVBAR PORTAL ==================== */}
      <header className="sticky top-0 z-30 bg-[#006837] text-white border-b-4 border-amber-400 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Primary Links */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-amber-400 text-slate-900 font-extrabold text-xs tracking-wider shadow-xs">
                LMS
              </span>
              <div className="leading-tight">
                <span className="block font-bold text-base tracking-tight text-white">
                  PAW E-Learning
                </span>
                <span className="hidden sm:block text-[11px] text-emerald-100">
                  Portal Pembelajaran Akademik
                </span>
              </div>
            </Link>

            <nav
              aria-label="Navigasi Portal"
              className="flex items-center gap-1 text-sm"
            >
              <Link
                href="/"
                className="px-3 py-1.5 rounded-md text-emerald-100 hover:bg-[#00542c] hover:text-white transition-colors"
              >
                Beranda
              </Link>
              <Link
                href="/classes"
                className="px-3 py-1.5 rounded-md text-emerald-100 hover:bg-[#00542c] hover:text-white transition-colors"
              >
                Mata Kuliah
              </Link>
              <span
                aria-current="page"
                className="px-3 py-1.5 rounded-md bg-[#00542c] text-white font-semibold border border-emerald-400/30"
              >
                Buku Nilai
              </span>
            </nav>
          </div>

          {/* Active Account & Mode Switcher */}
          <div className="flex flex-wrap items-center gap-3">
            {activeAccount && (
              <div className="hidden md:flex items-center gap-2.5 pr-3 border-r border-emerald-500/40">
                <div className="w-8 h-8 rounded-full bg-white/15 border border-white/30 flex items-center justify-center text-xs font-bold text-amber-300">
                  {getInitials(activeAccount.name)}
                </div>
                <div className="text-right leading-tight">
                  <p className="text-xs font-semibold text-white">
                    {activeAccount.name}
                  </p>
                  <p className="text-[11px] text-emerald-100">
                    Simulasi: {activeAccount.role ?? (activeTab === 'student' ? 'STUDENT' : 'LECTURER')}
                  </p>
                </div>
              </div>
            )}

            <div
              role="group"
              aria-label="Pilih Mode Tampilan"
              className="inline-flex rounded-lg bg-[#00542c] p-1 border border-emerald-400/25"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTab('lecturer');
                  setError('');
                  setSuccessMessage('');
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === 'lecturer'
                    ? 'bg-amber-400 text-slate-900 shadow-xs'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                Dosen
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('student');
                  setError('');
                  setSuccessMessage('');
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === 'student'
                    ? 'bg-amber-400 text-slate-900 shadow-xs'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                Mahasiswa
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ==================== MAIN CONTENT ==================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Breadcrumb Dinamis */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500"
        >
          <Link href="/" className="hover:text-[#006837] hover:underline">
            Beranda
          </Link>
          <span className="text-slate-400">/</span>
          <Link href="/classes" className="hover:text-[#006837] hover:underline">
            Mata Kuliah
          </Link>
          <span className="text-slate-400">/</span>
          {selectedClassObj ? (
            <Link
              href={`/classes/${selectedClassObj.id}`}
              className="hover:text-[#006837] hover:underline font-medium text-slate-700"
            >
              {selectedClassObj.name}
            </Link>
          ) : (
            <span className="font-medium text-slate-700">Semua Kelas</span>
          )}
          <span className="text-slate-400">/</span>
          <span className="font-semibold text-[#006837]">
            Penilaian &amp; Umpan Balik
          </span>
        </nav>

        {/* Course Banner + Sub-tabs ala Moodle */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-l-4 border-[#006837] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#006837]">
                {activeTab === 'lecturer'
                  ? 'Buku Nilai • Grader Report'
                  : 'Buku Nilai • User Report'}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {activeTab === 'lecturer'
                  ? selectedClassObj
                    ? selectedClassObj.name
                    : 'Penilaian & Umpan Balik Tugas'
                  : 'Rekap Nilai & Umpan Balik Mahasiswa'}
              </h1>
              {activeTab === 'lecturer' ? (
                <p className="text-sm text-slate-600">
                  {selectedClassObj ? (
                    <>
                      Dosen Pengampu:{' '}
                      <span className="font-semibold text-slate-800">
                        {selectedClassObj.lecturer.name}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({selectedClassObj.lecturer.email})
                      </span>
                    </>
                  ) : (
                    'Pilih mata kuliah dan aktivitas tugas untuk mengelola nilai mahasiswa.'
                  )}
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  {selectedStudentObj ? (
                    <>
                      Peserta:{' '}
                      <span className="font-semibold text-slate-800">
                        {selectedStudentObj.name}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({selectedStudentObj.email})
                      </span>
                    </>
                  ) : (
                    'Pantau perolehan skor, huruf mutu, dan catatan evaluasi dosen.'
                  )}
                </p>
              )}
            </div>

            <Link
              href={classLinkHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#006837] hover:text-[#006837] text-sm font-medium transition-colors"
            >
              Lihat Halaman Kelas
            </Link>
          </div>

          {/* Sub-tab Horizontal Moodle */}
          <div className="px-5 sm:px-6 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-1">
            <Link
              href={classLinkHref}
              className="px-4 py-3 text-sm font-medium text-slate-600 hover:text-[#006837] border-b-2 border-transparent hover:border-slate-300 transition-colors"
            >
              Ringkasan Kelas
            </Link>
            <button
              type="button"
              onClick={() => {
                setActiveTab('lecturer');
                setError('');
                setSuccessMessage('');
              }}
              className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'lecturer'
                  ? 'border-[#006837] text-[#006837] bg-white'
                  : 'border-transparent text-slate-600 hover:text-[#006837]'
              }`}
            >
              Penilaian Dosen
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('student');
                setError('');
                setSuccessMessage('');
              }}
              className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'student'
                  ? 'border-[#006837] text-[#006837] bg-white'
                  : 'border-transparent text-slate-600 hover:text-[#006837]'
              }`}
            >
              Rekap Nilai Mahasiswa
            </button>
          </div>
        </section>

        {/* Alert Error & Sukses */}
        {error && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 border-l-4 border-l-red-600 text-red-800 rounded-xl text-sm flex items-start justify-between gap-3"
          >
            <div>
              <span className="font-semibold">Terjadi Kesalahan: </span>
              {error}
            </div>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-xs font-semibold text-red-700 hover:underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="p-4 bg-emerald-50 border border-emerald-200 border-l-4 border-l-[#006837] text-emerald-900 rounded-xl text-sm flex items-start justify-between gap-3"
          >
            <div>
              <span className="font-semibold">Berhasil: </span>
              {successMessage}
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage('')}
              className="text-xs font-semibold text-[#006837] hover:underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {initialLoading ? (
          <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-slate-500 text-sm">
            Memuat data portal penilaian...
          </div>
        ) : activeTab === 'lecturer' ? (
          /* ==================== MODE DOSEN (GRADER REPORT) ==================== */
          <div className="space-y-5">
            {/* Panel Filter 3 Kolom */}
            <section className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
                  Pengaturan Mata Kuliah &amp; Penilai
                </h2>
                {selectedClassObj && selectedGraderObj && (
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      isGraderAuthorized
                        ? 'bg-emerald-50 text-[#006837] border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {isGraderAuthorized
                      ? 'Terverifikasi sebagai Penilai Kelas'
                      : 'Bukan Dosen Pengampu (Uji Penolakan 403)'}
                  </span>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label
                    htmlFor="select-class"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Mata Kuliah
                  </label>
                  <select
                    id="select-class"
                    value={selectedClassId}
                    onChange={(e) => {
                      const nextId = e.target.value
                        ? Number(e.target.value)
                        : '';
                      setSelectedClassId(nextId);
                      setActiveSubmission(null);
                      setEditingGradeId(null);
                      setSearchQuery('');
                      setStatusFilter('all');
                      if (!nextId) {
                        setAssignments([]);
                        setSelectedAssignmentId('');
                        setAssignmentGrades(null);
                        setLoadedClassId(null);
                      }
                      setError('');
                      setSuccessMessage('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                  >
                    <option value="">-- Pilih Mata Kuliah --</option>
                    {classes.map((kelas) => (
                      <option key={kelas.id} value={kelas.id}>
                        {kelas.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="select-assignment"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Aktivitas Tugas
                  </label>
                  <select
                    id="select-assignment"
                    value={selectedAssignmentId}
                    disabled={loadingAssignments || assignments.length === 0}
                    onChange={(e) => {
                      const nextAssignmentId = e.target.value
                        ? Number(e.target.value)
                        : '';
                      setSelectedAssignmentId(nextAssignmentId);
                      setActiveSubmission(null);
                      setEditingGradeId(null);
                      setSearchQuery('');
                      setStatusFilter('all');
                      if (!nextAssignmentId) {
                        setAssignmentGrades(null);
                      }
                      setError('');
                      setSuccessMessage('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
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
                </div>

                <div>
                  <label
                    htmlFor="select-grader"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Akun Penilai (Simulasi Auth)
                  </label>
                  <select
                    id="select-grader"
                    value={selectedGraderId}
                    onChange={(e) => {
                      setSelectedGraderId(
                        e.target.value ? Number(e.target.value) : '',
                      );
                      setError('');
                      setSuccessMessage('');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                  >
                    <option value="">-- Pilih Akun Penilai --</option>
                    {lecturers.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name} [{user.role}] ({user.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Panel Form Input / Edit Nilai */}
            {activeSubmission && (
              <form
                onSubmit={handleGradeSubmit}
                className="p-5 sm:p-6 bg-white border-2 border-[#006837] rounded-xl shadow-md space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                  <div className="space-y-1">
                    <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#006837]">
                      {editingGradeId !== null
                        ? 'Formulir Perbarui Penilaian'
                        : 'Formulir Input Penilaian'}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">
                      {activeSubmission.student.name}{' '}
                      <span className="text-sm font-normal text-slate-500">
                        ({activeSubmission.student.email})
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Submission #{activeSubmission.id} · Berkas:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {activeSubmission.fileUrl}
                      </code>
                    </p>
                  </div>

                  {/* Pratinjau Huruf Mutu Real-time */}
                  <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200">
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
                      className={`inline-flex items-center justify-center min-w-11 h-10 px-2.5 rounded-lg text-base font-extrabold border ${
                        liveLetterPreview
                          ? liveLetterPreview.badgeClass
                          : 'bg-white text-slate-400 border-slate-200'
                      }`}
                    >
                      {liveLetterPreview ? liveLetterPreview.letter : '–'}
                    </span>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label
                      htmlFor="input-score"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      Nilai Angka (0 – 100) *
                    </label>
                    <input
                      id="input-score"
                      type="number"
                      required
                      min={0}
                      max={100}
                      step="0.01"
                      value={scoreInput}
                      onChange={(e) => setScoreInput(e.target.value)}
                      placeholder="Contoh: 87.5"
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 text-base font-semibold placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      Rentang 0 sampai 100 (maks. 2 angka desimal).
                    </p>
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor="input-feedback"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      Umpan Balik / Catatan Dosen
                    </label>
                    <textarea
                      id="input-feedback"
                      rows={3}
                      maxLength={2000}
                      value={feedbackInput}
                      onChange={(e) => setFeedbackInput(e.target.value)}
                      placeholder="Tuliskan catatan evaluasi, apresiasi, atau arahan perbaikan untuk mahasiswa..."
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                    />
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        Penilai aktif:{' '}
                        <strong className="text-slate-700">
                          {selectedGraderObj?.name ?? 'Belum dipilih'}
                        </strong>
                      </span>
                      <span>{feedbackInput.length}/2000 karakter</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={closeGradeForm}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 text-sm font-medium transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingGrade}
                    className="px-5 py-2 bg-[#006837] hover:bg-[#00542c] text-white rounded-lg disabled:opacity-50 text-sm font-semibold transition-colors shadow-xs"
                  >
                    {submittingGrade
                      ? 'Menyimpan...'
                      : editingGradeId !== null
                        ? 'Simpan Perubahan Nilai'
                        : 'Simpan Nilai'}
                  </button>
                </div>
              </form>
            )}

            {/* Blok Grading Summary & Tabel Pengumpulan */}
            {loadingSubmissions ? (
              <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-slate-500 text-sm">
                Memuat ringkasan penilaian dan daftar pengumpulan...
              </div>
            ) : !assignmentGrades ? (
              <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-slate-500 text-sm">
                Pilih mata kuliah dan aktivitas tugas untuk menampilkan Grader
                Report.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Ringkasan Penilaian (Grading Summary) 5 Kolom */}
                <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">
                        Ringkasan Penilaian — {assignmentGrades.assignment.title}
                      </h2>
                      {assignmentGrades.assignment.description && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {assignmentGrades.assignment.description}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                      Batas Waktu:{' '}
                      {formatDateTime(assignmentGrades.assignment.deadline)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Total Dikumpulkan
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-slate-900">
                        {assignmentGrades.summary.totalSubmissions}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pengumpulan aktif
                      </p>
                    </div>

                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Sudah Dinilai
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-[#006837]">
                        {assignmentGrades.summary.gradedCount}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Selesai dievaluasi
                      </p>
                    </div>

                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Perlu Dinilai
                      </p>
                      <p className="mt-2 text-2xl font-extrabold text-amber-600">
                        {assignmentGrades.summary.ungradedCount}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Menunggu penilaian
                      </p>
                    </div>

                    <div className="p-4 sm:p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Rata-rata Kelas
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-2xl font-extrabold text-slate-900">
                          {assignmentGrades.summary.averageScore !== null
                            ? assignmentGrades.summary.averageScore.toFixed(2)
                            : '–'}
                        </span>
                        {assignmentAverageGrade && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-bold border ${assignmentAverageGrade.badgeClass}`}
                          >
                            {assignmentAverageGrade.letter}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Skala 0 – 100
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 col-span-2 sm:col-span-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Tertinggi / Terendah
                      </p>
                      <p className="mt-2 text-xl font-extrabold text-slate-900">
                        {assignmentGrades.summary.highestScore !== null &&
                        assignmentGrades.summary.lowestScore !== null
                          ? `${assignmentGrades.summary.highestScore} / ${assignmentGrades.summary.lowestScore}`
                          : '–'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Rentang capaian
                      </p>
                    </div>
                  </div>
                </section>

                {/* Tabel Daftar Pengumpulan Mahasiswa */}
                <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Daftar Pengumpulan Mahasiswa
                      </h2>
                      <p className="text-xs text-slate-500">
                        Menampilkan {filteredSubmissions.length} dari{' '}
                        {assignmentGrades.submissions.length} pengumpulan
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, email, atau berkas..."
                        aria-label="Cari pengumpulan mahasiswa"
                        className="flex-1 sm:w-64 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                      />
                      <select
                        value={statusFilter}
                        onChange={(e) =>
                          setStatusFilter(e.target.value as StatusFilter)
                        }
                        aria-label="Filter status penilaian"
                        className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                      >
                        <option value="all">Semua Status</option>
                        <option value="graded">Sudah Dinilai</option>
                        <option value="ungraded">Belum Dinilai</option>
                      </select>
                    </div>
                  </div>

                  {filteredSubmissions.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      {assignmentGrades.submissions.length === 0
                        ? 'Belum ada mahasiswa yang mengumpulkan tugas ini.'
                        : 'Tidak ada pengumpulan yang cocok dengan pencarian atau filter status.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-600">
                            <th className="py-3 px-4">Mahasiswa</th>
                            <th className="py-3 px-4">Status &amp; Berkas</th>
                            <th className="py-3 px-4">Nilai / Mutu</th>
                            <th className="py-3 px-4">Umpan Balik Dosen</th>
                            <th className="py-3 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {filteredSubmissions.map((sub) => {
                            const gradeInfo = sub.grade
                              ? getLetterGrade(sub.grade.score)
                              : null;
                            const isSelectedRow =
                              activeSubmission?.id === sub.id;

                            return (
                              <tr
                                key={sub.id}
                                className={
                                  isSelectedRow
                                    ? 'bg-emerald-50/50'
                                    : 'hover:bg-slate-50/80 transition-colors'
                                }
                              >
                                {/* Kolom Mahasiswa */}
                                <td className="py-3.5 px-4 align-top">
                                  <div className="flex items-start gap-2.5">
                                    <span className="mt-0.5 inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#006837]/10 text-[#006837] font-bold text-xs shrink-0">
                                      {getInitials(sub.student.name)}
                                    </span>
                                    <div>
                                      <p className="font-semibold text-slate-900">
                                        {sub.student.name}
                                      </p>
                                      <p className="text-xs text-slate-500">
                                        {sub.student.email}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                {/* Kolom Status & Berkas */}
                                <td className="py-3.5 px-4 align-top space-y-1.5">
                                  <div>
                                    {sub.grade ? (
                                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        Sudah Dinilai
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                                        Belum Dinilai
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-600 break-all">
                                    <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                      {sub.fileUrl}
                                    </code>
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Diunggah: {formatDateTime(sub.submittedAt)}
                                  </p>
                                </td>

                                {/* Kolom Nilai / Mutu */}
                                <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                  {sub.grade && gradeInfo ? (
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-2">
                                        <span className="text-base font-extrabold text-slate-900">
                                          {sub.grade.score}
                                        </span>
                                        <span
                                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${gradeInfo.badgeClass}`}
                                        >
                                          {gradeInfo.letter}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500">
                                        {gradeInfo.label}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        Oleh {sub.grade.grader.name}
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 text-sm">
                                      – / –
                                    </span>
                                  )}
                                </td>

                                {/* Kolom Umpan Balik Dosen */}
                                <td className="py-3.5 px-4 align-top max-w-xs">
                                  {sub.grade ? (
                                    <div className="space-y-1">
                                      <p className="text-sm text-slate-700 whitespace-pre-line">
                                        {sub.grade.feedback || (
                                          <span className="italic text-slate-400">
                                            Tidak ada catatan umpan balik.
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        Dinilai:{' '}
                                        {formatDateTime(sub.grade.gradedAt)}
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-xs italic text-slate-400">
                                      Belum ada evaluasi
                                    </span>
                                  )}
                                </td>

                                {/* Kolom Aksi */}
                                <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {sub.grade ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openGradeForm(sub)}
                                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#006837] text-[#006837] bg-white hover:bg-emerald-50 transition-colors"
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleDeleteGrade(sub)
                                          }
                                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 text-red-600 bg-white hover:bg-red-50 transition-colors"
                                        >
                                          Hapus
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => openGradeForm(sub)}
                                        className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#006837] hover:bg-[#00542c] text-white transition-colors shadow-xs"
                                      >
                                        Nilai
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        ) : (
          /* ==================== MODE MAHASISWA (USER REPORT) ==================== */
          <div className="space-y-5">
            {/* Panel Pilih Mahasiswa + Ringkasan */}
            <section className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs grid gap-4 lg:grid-cols-12 items-center">
              <div className="lg:col-span-6">
                <label
                  htmlFor="select-student"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Pilih Akun Mahasiswa
                </label>
                <select
                  id="select-student"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#006837]/30 focus:border-[#006837]"
                >
                  <option value="">-- Pilih Mahasiswa --</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Tugas Dinilai
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {studentGrades ? studentGrades.summary.totalGraded : '–'}
                </p>
              </div>

              <div className="lg:col-span-3 p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#006837]">
                  Rata-rata Nilai
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-2xl font-extrabold text-slate-900">
                    {studentGrades && studentGrades.summary.averageScore !== null
                      ? studentGrades.summary.averageScore.toFixed(2)
                      : '–'}
                  </span>
                  {studentAverageGrade && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-bold border ${studentAverageGrade.badgeClass}`}
                    >
                      {studentAverageGrade.letter}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Tabel Laporan Nilai (Moodle User Report) */}
            {loadingStudentGrades ? (
              <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-slate-500 text-sm">
                Memuat laporan nilai mahasiswa...
              </div>
            ) : !studentGrades ? (
              <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-slate-500 text-sm">
                Pilih mahasiswa untuk melihat laporan nilai dan umpan balik
                dosen.
              </div>
            ) : (
              <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Laporan Nilai — {studentGrades.student.name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {studentGrades.student.email}
                    </p>
                  </div>
                  {studentAverageGrade && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${studentAverageGrade.badgeClass}`}
                    >
                      Predikat Rata-rata: {studentAverageGrade.letter} (
                      {studentAverageGrade.label})
                    </span>
                  )}
                </div>

                {studentGrades.grades.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada aktivitas tugas yang dinilai untuk{' '}
                    <strong className="text-slate-700">
                      {studentGrades.student.name}
                    </strong>
                    .
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-600">
                          <th className="py-3 px-4">Item Penilaian</th>
                          <th className="py-3 px-4 text-right">Nilai</th>
                          <th className="py-3 px-4 text-center">Rentang</th>
                          <th className="py-3 px-4 text-center">Huruf Mutu</th>
                          <th className="py-3 px-4">Penilai &amp; Waktu</th>
                          <th className="py-3 px-4">Umpan Balik Dosen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {studentGrades.grades.map((grade) => {
                          const letterInfo = getLetterGrade(grade.score);

                          return (
                            <tr
                              key={grade.id}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              {/* Item Penilaian */}
                              <td className="py-3.5 px-4 align-top space-y-1">
                                <p className="text-xs font-bold uppercase tracking-wide text-[#006837]">
                                  {grade.submission.assignment.class.name}
                                </p>
                                <p className="font-semibold text-slate-900">
                                  {grade.submission.assignment.title}
                                </p>
                                <p className="text-xs text-slate-500 break-all">
                                  Berkas:{' '}
                                  <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    {grade.submission.fileUrl}
                                  </code>
                                </p>
                              </td>

                              {/* Nilai */}
                              <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                                <span className="text-base font-extrabold text-slate-900">
                                  {grade.score}
                                </span>
                              </td>

                              {/* Rentang */}
                              <td className="py-3.5 px-4 align-top text-center whitespace-nowrap text-slate-500 text-xs font-medium">
                                0 – 100
                              </td>

                              {/* Huruf Mutu */}
                              <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex items-center justify-center min-w-10 px-2.5 py-0.5 rounded-md text-xs font-extrabold border ${letterInfo.badgeClass}`}
                                  >
                                    {letterInfo.letter}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {letterInfo.label}
                                  </span>
                                </div>
                              </td>

                              {/* Penilai & Waktu */}
                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                <p className="font-medium text-slate-800">
                                  {grade.grader.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {formatDateTime(grade.gradedAt)}
                                </p>
                              </td>

                              {/* Umpan Balik Dosen */}
                              <td className="py-3.5 px-4 align-top max-w-sm">
                                {grade.feedback ? (
                                  <p className="text-sm text-slate-700 whitespace-pre-line">
                                    {grade.feedback}
                                  </p>
                                ) : (
                                  <span className="text-xs italic text-slate-400">
                                    Belum ada catatan umpan balik dari dosen.
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-emerald-50/70 border-t-2 border-[#006837]/30 font-semibold text-sm">
                          <td className="py-3.5 px-4 text-slate-900">
                            Rata-rata Keseluruhan
                            <span className="block text-xs font-normal text-slate-600">
                              Berdasarkan {studentGrades.summary.totalGraded}{' '}
                              tugas dinilai
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-base font-extrabold text-[#006837] whitespace-nowrap">
                            {studentGrades.summary.averageScore !== null
                              ? studentGrades.summary.averageScore.toFixed(2)
                              : '–'}
                          </td>
                          <td className="py-3.5 px-4 text-center text-xs text-slate-600 whitespace-nowrap">
                            0 – 100
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {studentAverageGrade ? (
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-extrabold border ${studentAverageGrade.badgeClass}`}
                              >
                                {studentAverageGrade.letter}
                              </span>
                            ) : (
                              '–'
                            )}
                          </td>
                          <td
                            colSpan={2}
                            className="py-3.5 px-4 text-xs font-normal text-slate-600"
                          >
                            {studentAverageGrade
                              ? `Predikat capaian keseluruhan: ${studentAverageGrade.label}`
                              : 'Belum ada nilai untuk dihitung'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* ==================== FOOTER RINGKAS ==================== */}
      <footer className="mt-auto bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p className="font-medium text-slate-700">
            PAW E-Learning • Modul Penilaian &amp; Umpan Balik
          </p>
          <p className="text-slate-500">
            Skala Huruf Mutu:{' '}
            <span className="font-semibold text-slate-700">
              A ≥85 • B ≥70 • C ≥55 • D ≥45 • E &lt;45
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}
