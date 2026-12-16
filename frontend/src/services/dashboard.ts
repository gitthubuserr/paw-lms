import { request } from './api';

export interface DashboardClassSummary {
  id: number;
  name: string;
  description: string | null;
  updatedAt: string;
  _count: {
    enrollments: number;
    materials: number;
    assignments: number;
  };
}

export interface PendingSubmissionItem {
  id: number;
  submittedAt: string;
  student: {
    id: number;
    name: string;
    email: string;
  };
  assignment: {
    id: number;
    title: string;
    deadline: string;
    class: {
      id: number;
      name: string;
    };
  };
}

export interface DashboardMaterialItem {
  id: number;
  title: string;
  fileUrl: string;
  uploadedAt: string;
  class: {
    id: number;
    name: string;
  };
}

export interface LecturerDashboardData {
  stats: {
    totalClasses: number;
    totalStudents: number;
    totalMaterials: number;
    pendingGradingCount: number;
    totalSubmissionsCount: number;
    gradedSubmissionsCount: number;
  };
  classes: DashboardClassSummary[];
  pendingSubmissions: PendingSubmissionItem[];
  recentMaterials: DashboardMaterialItem[];
}

export interface StudentClassSummary {
  id: number;
  name: string;
  description: string | null;
  lecturer: {
    id: number;
    name: string;
  };
  _count: {
    materials: number;
    assignments: number;
  };
}

export interface UpcomingAssignmentItem {
  id: number;
  title: string;
  deadline: string;
  class: {
    id: number;
    name: string;
  };
  submitted: boolean;
  submittedAt: string | null;
  score: number | null;
}

export interface RecentGradeItem {
  id: number;
  score: number;
  feedback: string | null;
  gradedAt: string;
  grader: {
    id: number;
    name: string;
  };
  submission: {
    assignment: {
      id: number;
      title: string;
      class: {
        id: number;
        name: string;
      };
    };
  };
}

export interface StudentDashboardData {
  stats: {
    enrolledClassesCount: number;
    pendingAssignmentsCount: number;
    gradedCount: number;
    averageScore: number | null;
  };
  classes: StudentClassSummary[];
  upcomingAssignments: UpcomingAssignmentItem[];
  recentGrades: RecentGradeItem[];
  recentMaterials: DashboardMaterialItem[];
}

export const dashboardService = {
  lecturer: async (): Promise<LecturerDashboardData> =>
    (await request<LecturerDashboardData>('/dashboard/lecturer')).data,

  student: async (): Promise<StudentDashboardData> =>
    (await request<StudentDashboardData>('/dashboard/student')).data,
};
