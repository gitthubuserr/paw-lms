import { request } from './api';

export interface SubmissionRecord {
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
  assignment: {
    id: number;
    title: string;
    deadline: string;
    classId: number;
    class: {
      id: number;
      name: string;
      lecturerId: number;
      lecturer: {
        id: number;
        name: string;
        email: string;
      };
    };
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

export function getSubmissionOpenHref(
  submissionId: number,
  fileUrl: string,
  inline = true,
): string | null {
  if (fileUrl.startsWith('/uploads/')) {
    return `/api/submissions/${submissionId}/download${inline ? '?inline=1' : ''}`;
  }
  if (/^https?:\/\//i.test(fileUrl)) {
    return fileUrl;
  }
  return null;
}

export function getSubmissionDownloadHref(
  submissionId: number,
  fileUrl: string,
): string | null {
  if (fileUrl.startsWith('/uploads/')) {
    return `/api/submissions/${submissionId}/download`;
  }
  if (/^https?:\/\//i.test(fileUrl)) {
    return fileUrl;
  }
  return null;
}

export const submissionsService = {
  submitFile: async (
    assignmentId: number,
    file: File,
  ): Promise<SubmissionRecord> => {
    const formData = new FormData();
    formData.append('assignmentId', String(assignmentId));
    formData.append('file', file);
    return (
      await request<SubmissionRecord>('/submissions', {
        method: 'POST',
        body: formData,
      })
    ).data;
  },

  submitUrl: async (
    assignmentId: number,
    fileUrl: string,
  ): Promise<SubmissionRecord> =>
    (
      await request<SubmissionRecord>('/submissions', {
        method: 'POST',
        body: { assignmentId, fileUrl },
      })
    ).data,

  listMy: async (): Promise<SubmissionRecord[]> =>
    (await request<SubmissionRecord[]>('/submissions/my')).data,

  listByAssignment: async (assignmentId: number): Promise<SubmissionRecord[]> =>
    (
      await request<SubmissionRecord[]>(
        `/submissions/assignment/${assignmentId}`,
      )
    ).data,

  remove: async (id: number): Promise<void> => {
    await request(`/submissions/${id}`, { method: 'DELETE' });
  },
};
