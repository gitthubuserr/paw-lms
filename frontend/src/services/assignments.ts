import { request } from './api';

export interface AssignmentClassInfo {
  id: number;
  name: string;
  lecturerId: number;
  lecturer: {
    id: number;
    name: string;
    email: string;
  };
}

export interface AssignmentSubmissionBrief {
  id: number;
  fileUrl: string;
  submittedAt: string;
  grade: {
    id: number;
    score: number;
    feedback: string | null;
    gradedAt: string;
  } | null;
}

export interface AssignmentItem {
  id: number;
  classId: number;
  materialId: number | null;
  title: string;
  description: string | null;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  class: AssignmentClassInfo;
  material: { id: number; title: string } | null;
  _count: {
    submissions: number;
  };
  mySubmission: AssignmentSubmissionBrief | null;
}

export interface AssignmentSubmissionDetail {
  id: number;
  assignmentId: number;
  studentId: number;
  fileUrl: string;
  submittedAt: string;
  student: {
    id: number;
    name: string;
    email: string;
    identityNumber?: string | null;
  };
  grade: {
    id: number;
    score: number;
    feedback: string | null;
    gradedAt: string;
    grader: {
      id: number;
      name: string;
    };
  } | null;
}

export interface AssignmentDetail extends AssignmentItem {
  submissions: AssignmentSubmissionDetail[];
}

export interface CreateAssignmentPayload {
  classId: number;
  title: string;
  description?: string;
  deadline: string;
  materialId?: number;
}

export interface UpdateAssignmentPayload {
  title?: string;
  description?: string;
  deadline?: string;
}

export const assignmentsService = {
  list: async (classId?: number): Promise<AssignmentItem[]> =>
    (
      await request<AssignmentItem[]>('/assignments', {
        query: classId ? { classId } : undefined,
      })
    ).data,

  detail: async (id: number | string): Promise<AssignmentDetail> =>
    (await request<AssignmentDetail>(`/assignments/${String(id)}`)).data,

  create: async (payload: CreateAssignmentPayload): Promise<AssignmentItem> =>
    (
      await request<AssignmentItem>('/assignments', {
        method: 'POST',
        body: payload,
      })
    ).data,

  update: async (
    id: number,
    payload: UpdateAssignmentPayload,
  ): Promise<AssignmentItem> =>
    (
      await request<AssignmentItem>(`/assignments/${id}`, {
        method: 'PATCH',
        body: payload,
      })
    ).data,

  remove: async (id: number): Promise<void> => {
    await request(`/assignments/${id}`, { method: 'DELETE' });
  },
};
