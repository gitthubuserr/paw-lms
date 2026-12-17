'use client';

import { Download, ExternalLink } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { StatSkeleton, TableSkeleton } from '@/components/Skeleton';
import { errorMessage, request } from '@/services/api';
import {
  getSubmissionDownloadHref,
  getSubmissionOpenHref,
} from '@/services/submissions';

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
  bucket: 'A' | 'B' | 'C' | 'D' | 'E';
  label: string;
  badgeClass: string;
  meterColor: string;
}

function getLetterGrade(score: number): LetterGradeInfo {
  if (score >= 85) {
    return {
      letter: 'A',
      bucket: 'A',
      label: 'Sangat Baik',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      meterColor: '#0f3d33',
    };
  }
  if (score >= 80) {
    return {
      letter: 'A-',
      bucket: 'A',
      label: 'Sangat Baik',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      meterColor: '#1d7a4f',
    };
  }
  if (score >= 75) {
    return {
      letter: 'B+',
      bucket: 'B',
      label: 'Baik Sekali',
      badgeClass: 'bg-teal-100 text-teal-800 border-teal-300',
      meterColor: '#0f766e',
    };
  }
  if (score >= 70) {
    return {
      letter: 'B',
      bucket: 'B',
      label: 'Baik',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
      meterColor: '#0284c7',
    };
  }
  if (score >= 65) {
    return {
      letter: 'B-',
      bucket: 'B',
      label: 'Cukup Baik',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      meterColor: '#0369a1',
    };
  }
  if (score >= 60) {
    return {
      letter: 'C+',
      bucket: 'C',
      label: 'Cukup',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      meterColor: '#e3a008',
    };
  }
  if (score >= 55) {
    return {
      letter: 'C',
      bucket: 'C',
      label: 'Cukup',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      meterColor: '#d97706',
    };
  }
  if (score >= 45) {
    return {
      letter: 'D',
      bucket: 'D',
      label: 'Kurang',
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
      meterColor: '#ea580c',
    };
  }
  return {
    letter: 'E',
    bucket: 'E',
    label: 'Sangat Kurang',
    badgeClass: 'bg-red-100 text-red-800 border-red-300',
    meterColor: '#b3261e',
  };
}

const BUCKET_COLORS: Record<'A' | 'B' | 'C' | 'D' | 'E', string> = {
  A: '#0f3d33',
  B: '#1d7a4f',
  C: '#e3a008',
  D: '#ea580c',
  E: '#b3261e',
};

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

function SubmissionFileLinks({
  submissionId,
  fileUrl,
}: {
  submissionId: number;
  fileUrl: string;
}) {
  const downloadHref = getSubmissionDownloadHref(submissionId, fileUrl);
  const openHref = getSubmissionOpenHref(submissionId, fileUrl, true);
  const isLocal = fileUrl.startsWith('/uploads/');
  const displayName = isLocal
    ? decodeURIComponent(fileUrl.split('/').pop() || fileUrl)
    : fileUrl;

  if (!downloadHref && !openHref) {
    return (
      <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
        {fileUrl}
      </code>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {downloadHref && (
        <a
          href={downloadHref}
          {...(!isLocal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="inline-flex items-center gap-1 font-semibold text-[#0f3d33] hover:underline"
          title={displayName}
        >
          <Download size={13} aria-hidden="true" />
          <span>{isLocal ? 'Unduh' : 'Buka Tautan'}</span>
        </a>
      )}
      {openHref && isLocal && (
        <a
          href={openHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0f3d33] hover:underline"
          title={`Pratinjau ${displayName}`}
        >
          <ExternalLink size={13} aria-hidden="true" />
          <span>Buka</span>
        </a>
      )}
      <span className="break-all font-mono text-[11px] text-slate-500">
        {displayName}
      </span>
    </span>
  );
}

function GradesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const rawClassParam = searchParams.get('classId');
  const rawAssignmentParam = searchParams.get('assignmentId');
  const initialClassParam = rawClassParam ? Number(rawClassParam) : Number.NaN;
  const initialAssignmentParam = rawAssignmentParam
    ? Number(rawAssignmentParam)
    : Number.NaN;
  const isStaff = user?.role === 'ADMIN' || user?.role === 'LECTURER';
  const [staffTab, setStaffTab] = useState<ActiveTab>('lecturer');
  const activeTab: ActiveTab = isStaff ? staffTab : 'student';

  // Shared master data (untuk ADMIN / LECTURER)
  const [classes, setClasses] = useState<ClassListItem[]>([]);
  const [students, setStudents] = useState<UserSummary[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');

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
  const [gradeFormScrollTick, setGradeFormScrollTick] = useState(0);
  const gradeFormRef = useRef<HTMLFormElement | null>(null);
  const scoreInputRef = useRef<HTMLInputElement | null>(null);

  // Confirm modal hapus nilai
  const [deletingSubmission, setDeletingSubmission] =
    useState<AssignmentSubmissionItem | null>(null);
  const [deletingGrade, setDeletingGrade] = useState(false);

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
          const matchedClass =
            Number.isInteger(initialClassParam) && initialClassParam > 0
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
          initialAssignmentParam > 0 &&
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

  useEffect(() => {
    if (!activeSubmission) return;

    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        gradeFormRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
        scoreInputRef.current?.focus({ preventScroll: true });
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      if (frame2) cancelAnimationFrame(frame2);
    };
  }, [activeSubmission, gradeFormScrollTick]);

  const openGradeForm = (submission: AssignmentSubmissionItem) => {
    setError('');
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
    setGradeFormScrollTick((n) => n + 1);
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

      const msg = isEditing
        ? `Nilai untuk ${activeSubmission.student.name} berhasil diperbarui.`
        : `Nilai untuk ${activeSubmission.student.name} berhasil disimpan.`;
      toast.success(msg);
      closeGradeForm();

      if (selectedAssignmentId) {
        setAssignmentRefreshKey((prev) => prev + 1);
      }
      if (effectiveStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmittingGrade(false);
    }
  };

  const confirmDeleteGrade = async () => {
    if (!deletingSubmission?.grade || !isStaff) return;

    setDeletingGrade(true);
    setError('');

    try {
      await request(`/grades/${deletingSubmission.grade.id}`, {
        method: 'DELETE',
      });

      if (activeSubmission?.id === deletingSubmission.id) {
        closeGradeForm();
      }

      const msg = `Nilai untuk ${deletingSubmission.student.name} berhasil dihapus.`;
      toast.success(msg);
      setDeletingSubmission(null);

      if (selectedAssignmentId) {
        setAssignmentRefreshKey((prev) => prev + 1);
      }
      if (effectiveStudentId) {
        setStudentRefreshKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setDeletingSubmission(null);
    } finally {
      setDeletingGrade(false);
    }
  };

  const selectedClassObj = classes.find((c) => c.id === selectedClassId);

  const parsedPreviewScore =
    scoreInput.trim() !== '' ? Number(scoreInput) : Number.NaN;
  const clampedMeterPct =
    !Number.isNaN(parsedPreviewScore) &&
    parsedPreviewScore >= 0 &&
    parsedPreviewScore <= 100
      ? parsedPreviewScore
      : 0;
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

  // Distribusi huruf mutu A-E untuk BarChart
  const distributionCounts: Record<'A' | 'B' | 'C' | 'D' | 'E', number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
  };
  for (const sub of assignmentGrades?.submissions ?? []) {
    if (sub.grade) {
      const bucket = getLetterGrade(sub.grade.score).bucket;
      distributionCounts[bucket] += 1;
    }
  }
  const distributionData: {
    grade: 'A' | 'B' | 'C' | 'D' | 'E';
    count: number;
    color: string;
  }[] = (['A', 'B', 'C', 'D', 'E'] as const).map((grade) => ({
    grade,
    count: distributionCounts[grade],
    color: BUCKET_COLORS[grade],
  }));

  const gradedRatioPct =
    assignmentGrades && assignmentGrades.summary.totalSubmissions > 0
      ? Math.round(
          (assignmentGrades.summary.gradedCount /
            assignmentGrades.summary.totalSubmissions) *
            100,
        )
      : 0;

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
                }}
                className={activeTab === 'student' ? 'btn btn-primary' : 'btn'}
              >
                Laporan per Mahasiswa
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Notifikasi error */}
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {isStaff && initialLoading ? (
        <div className="space-y-5">
          <StatSkeleton count={4} />
          <TableSkeleton rows={5} cols={5} />
        </div>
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

          {/* Form Input / Edit Nilai dengan AnimatePresence & Visual Grade Meter */}
          <AnimatePresence initial={false}>
            {activeSubmission && (
              <motion.form
                ref={gradeFormRef}
                key={activeSubmission.id}
                onSubmit={handleGradeSubmit}
                initial={{ opacity: 0, height: 0, y: -8 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="panel scroll-mt-6 space-y-5 overflow-hidden border-2 border-[#0f3d33]"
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
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>Submission #{activeSubmission.id} · Berkas:</span>
                      <SubmissionFileLinks
                        submissionId={activeSubmission.id}
                        fileUrl={activeSubmission.fileUrl}
                      />
                    </p>
                  </div>

                  {/* Pratinjau Huruf Mutu dengan animasi pop */}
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
                    <motion.span
                      key={liveLetterPreview?.letter ?? 'none'}
                      initial={{ scale: 0.75, opacity: 0.5 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 22,
                      }}
                      className={`inline-flex h-10 min-w-11 items-center justify-center rounded-lg border px-2.5 text-base font-extrabold ${
                        liveLetterPreview
                          ? liveLetterPreview.badgeClass
                          : 'border-slate-200 bg-white text-slate-400'
                      }`}
                    >
                      {liveLetterPreview ? liveLetterPreview.letter : '–'}
                    </motion.span>
                  </div>
                </div>

                {/* Visual Grade Meter (0–100) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold">Visual Grade Meter</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {liveLetterPreview
                        ? `${clampedMeterPct} / 100 (${liveLetterPreview.letter})`
                        : '0 / 100'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      className="h-full rounded-full"
                      animate={{
                        width: `${clampedMeterPct}%`,
                        backgroundColor:
                          liveLetterPreview?.meterColor ?? '#cbd5e1',
                      }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <label className="field">
                    <span>Nilai (0 – 100) *</span>
                    <input
                      ref={scoreInputRef}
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
              </motion.form>
            )}
          </AnimatePresence>

          {/* Ringkasan, Visualisasi & Tabel Submissions */}
          {loadingSubmissions ? (
            <div className="space-y-5">
              <StatSkeleton count={4} />
              <TableSkeleton rows={5} cols={5} />
            </div>
          ) : !assignmentGrades ? (
            <div className="panel empty">
              Pilih mata kuliah dan aktivitas tugas untuk melihat daftar pengumpulan mahasiswa.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Kartu Statistik */}
              <dl className="stats">
                <div className="stat">
                  <dd>
                    <AnimatedNumber
                      value={assignmentGrades.summary.totalSubmissions}
                    />
                  </dd>
                  <dt>Total Pengumpulan</dt>
                </div>
                <div className="stat">
                  <dd>
                    <AnimatedNumber
                      value={assignmentGrades.summary.gradedCount}
                    />
                  </dd>
                  <dt>Sudah Dinilai</dt>
                </div>
                <div className="stat">
                  <dd>
                    <AnimatedNumber
                      value={assignmentGrades.summary.ungradedCount}
                    />
                  </dd>
                  <dt>Belum Dinilai</dt>
                </div>
                <div className="stat">
                  <dd>
                    {assignmentGrades.summary.averageScore !== null ? (
                      <AnimatedNumber
                        value={assignmentGrades.summary.averageScore}
                        decimals={2}
                      />
                    ) : (
                      '–'
                    )}
                  </dd>
                  <dt>
                    Rata-rata
                    {assignmentAverageGrade
                      ? ` (${assignmentAverageGrade.letter})`
                      : ''}
                  </dt>
                </div>
              </dl>

              {/* Progress Bar Proporsi + Bar Chart Distribusi Huruf Mutu */}
              <div className="grid gap-5 lg:grid-cols-12">
                <section className="panel flex flex-col justify-between gap-4 lg:col-span-5">
                  <div className="space-y-1">
                    <h2>Progres Penilaian</h2>
                    <p className="muted small">
                      Proporsi pengumpulan yang sudah dinilai vs menunggu penilaian.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-end justify-between">
                      <span className="text-3xl font-extrabold text-[#0f3d33]">
                        {gradedRatioPct}%
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {assignmentGrades.summary.gradedCount} dari{' '}
                        {assignmentGrades.summary.totalSubmissions} dinilai
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                      <motion.div
                        className="h-full rounded-full bg-[#0f3d33]"
                        initial={{ width: 0 }}
                        animate={{ width: `${gradedRatioPct}%` }}
                        transition={{ duration: 0.4, ease: 'easeOut' }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>
                        Tertinggi:{' '}
                        <strong className="text-slate-800">
                          {assignmentGrades.summary.highestScore ?? '–'}
                        </strong>
                      </span>
                      <span>
                        Terendah:{' '}
                        <strong className="text-slate-800">
                          {assignmentGrades.summary.lowestScore ?? '–'}
                        </strong>
                      </span>
                    </div>
                  </div>
                </section>

                <section className="panel space-y-3 lg:col-span-7">
                  <div>
                    <h2>Distribusi Huruf Mutu (A – E)</h2>
                    <p className="muted small">
                      Sebaran nilai mahasiswa untuk tugas yang dipilih.
                    </p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={distributionData}
                        margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="grade"
                          tick={{ fontSize: 12, fill: '#14211d', fontWeight: 600 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 12, fill: '#5b6b66' }}
                        />
                        <Tooltip
                          formatter={(value) => [`${value} mahasiswa`, 'Jumlah']}
                          contentStyle={{
                            borderRadius: '8px',
                            borderColor: '#d5dedb',
                            fontSize: '0.85rem',
                          }}
                        />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {distributionData.map((entry) => (
                            <Cell key={entry.grade} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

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
                              <div className="space-y-1 text-xs">
                                <SubmissionFileLinks
                                  submissionId={sub.id}
                                  fileUrl={sub.fileUrl}
                                />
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
                                    onClick={() => setDeletingSubmission(sub)}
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
              <dd>
                {studentGrades ? (
                  <AnimatedNumber value={studentGrades.summary.totalGraded} />
                ) : (
                  '–'
                )}
              </dd>
              <dt>Tugas Dinilai</dt>
            </div>
            <div className="stat">
              <dd>
                {studentGrades && studentGrades.summary.averageScore !== null ? (
                  <AnimatedNumber
                    value={studentGrades.summary.averageScore}
                    decimals={2}
                  />
                ) : (
                  '–'
                )}
              </dd>
              <dt>
                Rata-rata Nilai
                {studentAverageGrade ? ` (${studentAverageGrade.letter})` : ''}
              </dt>
            </div>
          </dl>

          {loadingStudentGrades ? (
            <TableSkeleton rows={4} cols={5} />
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
                          <SubmissionFileLinks
                            submissionId={record.submission.id}
                            fileUrl={record.submission.fileUrl}
                          />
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

      <ConfirmModal
        open={deletingSubmission !== null}
        variant="danger"
        title="Hapus nilai mahasiswa?"
        description={
          <>
            Yakin ingin menghapus nilai milik{' '}
            <strong>{deletingSubmission?.student.name}</strong> (Skor:{' '}
            <strong>{deletingSubmission?.grade?.score}</strong>)?
          </>
        }
        confirmLabel="Ya, Hapus Nilai"
        loading={deletingGrade}
        onCancel={() => setDeletingSubmission(null)}
        onConfirm={confirmDeleteGrade}
      />
    </div>
  );
}

export default function GradesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <StatSkeleton count={4} />
          <TableSkeleton rows={5} cols={5} />
        </div>
      }
    >
      <GradesContent />
    </Suspense>
  );
}
