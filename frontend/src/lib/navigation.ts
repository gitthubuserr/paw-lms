import { Role, roleHome } from './types';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Users'
  | 'BookOpen'
  | 'GraduationCap'
  | 'FileText'
  | 'ClipboardList'
  | 'Award'
  | 'UserCircle';

export interface NavItem {
  label: string;
  href: string | ((role: Role) => string);
  roles: Role[];
  icon: NavIconName;
  /** true = aktif hanya jika URL sama persis (untuk Beranda) */
  exact?: boolean;
}

const ALL: Role[] = ['ADMIN', 'LECTURER', 'STUDENT'];

/**
 * Menu sidebar. Setiap anggota tim menambahkan menu modulnya di sini lewat PR.
 * Taruh sebelum 'Profil'.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Beranda',
    href: roleHome,
    roles: ALL,
    icon: 'LayoutDashboard',
    exact: true,
  },
  {
    label: 'Pengguna',
    href: '/dashboard/admin/users',
    roles: ['ADMIN'],
    icon: 'Users',
  },
  {
    label: 'Daftar Kelas',
    href: '/classes',
    roles: ALL,
    icon: 'BookOpen',
  },
  {
    label: 'Kelas Saya',
    href: '/my-classes',
    roles: ['STUDENT'],
    icon: 'GraduationCap',
  },
  {
    label: 'Materi',
    href: '/materials',
    roles: ALL,
    icon: 'FileText',
  },
  {
    label: 'Tugas',
    href: '/assignments',
    roles: ALL,
    icon: 'ClipboardList',
  },
  {
    label: 'Penilaian',
    href: '/grades',
    roles: ALL,
    icon: 'Award',
  },
  {
    label: 'Profil',
    href: '/profile',
    roles: ALL,
    icon: 'UserCircle',
  },
];
