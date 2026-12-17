import { Role, roleHome } from './types';

export interface NavItem {
  label: string;
  href: string | ((role: Role) => string);
  roles: Role[];
  /** true = aktif hanya jika URL sama persis (untuk Beranda) */
  exact?: boolean;
}

const ALL: Role[] = ['ADMIN', 'LECTURER', 'STUDENT'];

/**
 * Menu sidebar. Setiap anggota tim menambahkan menu modulnya di sini lewat PR.
 * Taruh sebelum 'Profil'.
 */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Beranda', href: roleHome, roles: ALL, exact: true },
  { label: 'Pengguna', href: '/dashboard/admin/users', roles: ['ADMIN'] },
  { label: 'Daftar Kelas', href: '/classes', roles: ALL },
  { label: 'Kelas Saya', href: '/my-classes', roles: ['STUDENT'] },
  { label: 'Materi', href: '/materials', roles: ALL },
  { label: 'Tugas', href: '/assignments', roles: ALL },
  { label: 'Penilaian', href: '/grades', roles: ALL },
  { label: 'Profil', href: '/profile', roles: ALL },
];
