'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import QRCode from 'react-qr-code';
import Image from 'next/image';
import { useAuth } from '@/lib/auth-context';
import Modal from '@/components/ui/Modal';
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  Calendar,
  FileEdit,
  Bell,
  Settings,
  MessageSquare,
  LogOut,
  School,
  BarChart3,
  FolderCog,
  ShieldCheck,
  Database,
  History,
  Megaphone,
  UserCog,
  Building2,
  Book,
  FileSpreadsheet,
  Activity,
  HeartHandshake,
  Phone,
  Camera,
  ChevronDown,
  ChevronRight,
  BookOpen,
  Briefcase,
  FolderOpen,
  X,
  MessageCircle,
  AlertCircle,
  Server,
  FileText,
  CalendarDays,
  Award,
  CheckCircle2
} from 'lucide-react';

interface MenuItem {
  id: string;
  label: string;
  khmerLabel?: string;
  href?: string;
  icon: any;
  roles: string[];
  badge?: string;
  children?: MenuItem[];
}

const MENU_ITEMS: MenuItem[] = [
  // --- TEACHER TABS (Homeroom Teacher - GEIP Framework) ---
  { id: 'dashboard', label: 'Dashboard', khmerLabel: 'ផ្ទាំងកិច្ចការ', href: '/homeroom', icon: LayoutDashboard, roles: ['teacher'], badge: 'គម្រោង' },
  { 
    id: 'students-group', label: 'Students', khmerLabel: 'ការគ្រប់គ្រងសិស្ស', icon: Users, roles: ['teacher'],
    children: [
      { id: 'students', label: 'Students Profile', khmerLabel: 'បញ្ជីឈ្មោះសិស្ស', href: '/students', icon: Users, roles: ['teacher'] },
      { id: 'class-info', label: 'Class Info', khmerLabel: 'ព័ត៌មានថ្នាក់រៀន', href: '/classes/info', icon: BookOpen, roles: ['teacher'] },
      { id: 'profile-completion', label: 'Profile Completion', khmerLabel: 'វឌ្ឍនភាពព័ត៌មាន', href: '/homeroom/profiling', icon: CheckCircle2, roles: ['teacher'], badge: 'ទិន្នន័យ' },
      { id: 'attendance', label: 'Attendance', khmerLabel: 'វត្តមាន', href: '/attendance', icon: Calendar, roles: ['teacher'], badge: 'ព្រមាន' },
      { id: 'health', label: 'Student Health', khmerLabel: 'សុខភាពសិក្សា', href: '/health', icon: Activity, roles: ['teacher'], badge: 'សុខភាព' },
      { id: 'support', label: 'Student Support', khmerLabel: 'គាំទ្រសិស្ស', href: '/support', icon: HeartHandshake, roles: ['teacher'] },
    ]
  },
  {
    id: 'academics-group', label: 'Academics', khmerLabel: 'ការសិក្សា', icon: BookOpen, roles: ['teacher'],
    children: [
      { id: 'grades', label: 'Grades & Ranking', khmerLabel: 'ពិន្ទុ & ថ្នាក់បំប៉ន', href: '/grades', icon: FileEdit, roles: ['teacher'] },
      { id: 'report-cards', label: 'Report Cards', khmerLabel: 'ព្រឹត្តិបត្រពិន្ទុ', href: '/report-cards', icon: FileSpreadsheet, roles: ['teacher'], badge: 'បោះពុម្ព' },
      { id: 'student-study-plans', label: 'Student Study Plans', khmerLabel: 'ផែនការសិក្សារបស់សិស្ស', href: '/homeroom/student-study-plans', icon: FileText, roles: ['teacher'], badge: 'ផែនការ' },
      { id: 'student-records', label: 'Student Records', khmerLabel: 'សៀវភៅសិក្ខាគារិក', href: '/student-records', icon: Book, roles: ['teacher'] },
    ]
  },
  {
    id: 'management-group', label: 'Management', khmerLabel: 'ការងាររដ្ឋបាល', icon: Briefcase, roles: ['teacher'],
    children: [
      { id: 'parents', label: 'Parents', khmerLabel: 'មាតាបិតា', href: '/parents', icon: Phone, roles: ['teacher'] },
      { id: 'reports', label: 'Monthly Reports', khmerLabel: 'របាយការណ៍', href: '/reports', icon: BarChart3, roles: ['teacher'], badge: 'បញ្ជូន' },
      { id: 'sec', label: 'SEC Class Statistics', khmerLabel: 'តារាង SEC', href: '/homeroom/sec', icon: FileSpreadsheet, roles: ['teacher'] },
      { id: 'documents', label: 'Documents', khmerLabel: 'ឯកសារ', href: '/documents', icon: FolderOpen, roles: ['teacher'] },
      { id: 'giep', label: 'GIEP Evidence', khmerLabel: 'ឯកសារគម្រោង', href: '/giep', icon: Camera, roles: ['teacher'] },
    ]
  },

  // --- PRINCIPAL TABS (School Leadership - 7 Core Destinations + Optional Awards) ---
  { id: 'principal-dashboard', label: 'School Overview', khmerLabel: 'ផ្ទាំងទិដ្ឋភាពទូទៅ', href: '/principal', icon: LayoutDashboard, roles: ['principal'] },
  { id: 'principal-staff', label: 'Teachers & Staff', khmerLabel: 'គ្រូ & បុគ្គលិក', href: '/principal/staff', icon: Users, roles: ['principal'] },
  { id: 'principal-classes', label: 'School Classes', khmerLabel: 'ថ្នាក់រៀនទូទាំងសាលា', href: '/principal/classes', icon: BookOpen, roles: ['principal'] },
  { id: 'principal-students', label: 'School Students', khmerLabel: 'សិស្សទូទាំងសាលា', href: '/principal/students', icon: GraduationCap, roles: ['principal'] },
  { id: 'principal-reports', label: 'School Reports', khmerLabel: 'របាយការណ៍សាលា', href: '/principal/reports', icon: BarChart3, roles: ['principal'] },
  { id: 'principal-moeys-reports', label: 'MoEYS Reports', khmerLabel: 'របាយការណ៍ក្រសួង', href: '/admin/moeys-reports', icon: FileText, roles: ['principal'] },
  { id: 'principal-announcements', label: 'Announcements', khmerLabel: 'សេចក្តីជូនដំណឹង', href: '/principal/announcements', icon: Megaphone, roles: ['principal'], badge: 'ថ្មី' },
  { id: 'principal-certificates', label: 'Certificates', khmerLabel: 'បណ្ណសរសើរ', href: '/admin/certificates', icon: Award, roles: ['principal'] },

  // --- ADMIN TABS (ICT Focal Teacher / GIEP Assistant) ---
  { id: 'admin-dashboard', label: 'Dashboard', khmerLabel: 'ផ្ទាំងគ្រប់គ្រង', href: '/admin', icon: LayoutDashboard, roles: ['admin'] },
  {
    id: 'admin-structure-group', label: 'Structure', khmerLabel: 'រចនាសម្ព័ន្ធ', icon: Building2, roles: ['admin'],
    children: [
      { id: 'admin-school-info', label: 'School Info', khmerLabel: 'ព័ត៌មានសាលា', href: '/admin/school-info', icon: School, roles: ['admin'] },
      { id: 'admin-academic-setup', label: 'School Structure', khmerLabel: 'រចនាសម្ព័ន្ធឆ្នាំសិក្សា', href: '/admin/academic-setup', icon: CalendarDays, roles: ['admin'] },
      { id: 'admin-exam-standards', label: 'Exam Standards', khmerLabel: 'ស្តង់ដារការប្រលង', href: '/admin/exam-standards', icon: Award, roles: ['admin'] },
    ]
  },
  {
    id: 'admin-users-group', label: 'Account Management', khmerLabel: 'ការគ្រប់គ្រងគណនី', icon: UserCog, roles: ['admin'],
    children: [
      { id: 'admin-teachers', label: 'Staff Accounts', khmerLabel: 'គណនីបុគ្គលិក', href: '/admin/teachers', icon: Users, roles: ['admin'] },
      { id: 'admin-classes', label: 'Classes', khmerLabel: 'ថ្នាក់រៀន', href: '/admin/classes', icon: BookOpen, roles: ['admin'] },
    ]
  },
  {
    id: 'admin-data-group', label: 'Data', khmerLabel: 'ទិន្នន័យ', icon: Database, roles: ['admin'],
    children: [
      { id: 'admin-students', label: 'Student List', khmerLabel: 'បញ្ជីរាយនាមសិស្ស', href: '/admin/students', icon: GraduationCap, roles: ['admin'] },
      { id: 'admin-scores', label: 'Exam Scores', khmerLabel: 'ពិន្ទុប្រលង', href: '/admin/master-scores', icon: FileSpreadsheet, roles: ['admin'] },
      { id: 'admin-attendance', label: 'Total Attendance', khmerLabel: 'វត្តមានសរុប', href: '/admin/attendance', icon: Calendar, roles: ['admin'] },
      { id: 'admin-certificates', label: 'Certificates', khmerLabel: 'បណ្ណសរសើរ', href: '/admin/certificates', icon: Award, roles: ['admin'] },
      { id: 'admin-moeys-reports', label: 'Reports', khmerLabel: 'របាយការណ៍', href: '/admin/moeys-reports', icon: FileText, roles: ['admin'] },
    ]
  },


  // --- MONITOR TABS (Class Monitor) ---
  { id: 'monitor-attendance', label: 'Daily Attendance', khmerLabel: 'ស្រង់វត្តមានប្រចាំថ្ងៃ', href: '/monitor/attendance', icon: Calendar, roles: ['monitor'], badge: 'ស្រង់' },
  { id: 'monitor-missing', label: 'Missing Days', khmerLabel: 'ថ្ងៃដែលមិនទាន់ស្រង់អវត្តមាន', href: '/monitor/missing', icon: AlertCircle, roles: ['monitor'], badge: 'សំខាន់' },
];

interface SidebarProps {
  onClose?: () => void;
  className?: string;
}

export default function Sidebar({ onClose, className }: SidebarProps = {}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { profile, logout } = useAuth();
  const userRole = profile?.role || 'teacher';
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  const handleGenerateLink = async () => {
    setIsGeneratingLink(true);
    try {
      const res = await fetch('/api/telegram/generate-link-code', { method: 'POST' });
      const data = await res.json();
      if (data.code) {
        setLinkCode(data.code);
      } else {
        alert('មានបញ្ហាក្នុងការបង្កើតកូដភ្ជាប់។');
      }
    } catch (err) {
      console.error(err);
      alert('មានបញ្ហាក្នុងការបង្កើតកូដភ្ជាប់។');
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const filteredItems = MENU_ITEMS.filter((item) => item.roles.includes(userRole));

  // State for expanded menu groups
  const [expandedGroups, setExpandedGroups] = useState<string[]>(() => {
    const initialExpanded: string[] = [];
    MENU_ITEMS.forEach(item => {
      if (item.children) {
        if (item.children.some(child => {
          if (!child.href) return false;
          const basePath = child.href.split('?')[0];
          return pathname === basePath || pathname.startsWith(`${basePath}/`);
        })) {
          initialExpanded.push(item.id);
        }
      }
    });
    return initialExpanded;
  });

  const toggleGroup = (id: string) => {
    setExpandedGroups(prev => 
      prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]
    );
  };

  const containerClassName = className !== undefined 
    ? className 
    : "hidden lg:flex w-72 bg-white flex-col justify-between py-6 px-6 z-10 shrink-0 border-r border-slate-100 h-screen select-none";

  return (
    <aside className={containerClassName}>
      {/* Logo */}
      <Link href="/" onClick={onClose} className="flex items-center gap-3 mb-6 pl-1 group shrink-0">
        <Image src="/school_logo.png" alt="School Logo" width={40} height={40} className="w-10 h-10 object-contain shrink-0 group-hover:scale-105 transition-transform" priority />
        <div className="flex flex-col min-w-0 py-1">
          <span className="text-sm font-extrabold text-slate-900 tracking-tight whitespace-nowrap truncate">វិទ្យាល័យ ហ៊ុន សែន ពោធិ៍រៀង</span>
          <span className="text-[10px] font-bold text-[#155EEF] tracking-wide mt-0.5 truncate">គុណធម៌ ចំណេះដឹង បំណិនវិជ្ជាជីវៈ</span>
        </div>
      </Link>

      {/* Main Nav */}
      <div className="flex-1 lg:overflow-y-auto pr-2 -mr-2 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
        <nav className="space-y-1.5">
          {filteredItems.map((item) => {
            const Icon = item.icon;

            if (item.children) {
              const isExpanded = expandedGroups.includes(item.id);
              return (
                <div key={item.id} className="space-y-1">
                  <button
                    onClick={() => toggleGroup(item.id)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl font-semibold transition-all duration-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-5 h-5 text-slate-500" />
                      <span className="text-sm font-bold">{item.khmerLabel || item.label}</span>
                    </div>
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                  </button>
                  
                  {isExpanded && (
                    <div className="pl-4 pr-2 space-y-1 mt-1">
                      {item.children.map(child => {
                        if (!child.href) return null;
                        const basePath = child.href.split('?')[0];
                        const isChildActive = pathname === basePath || pathname.startsWith(`${basePath}/`);
                        const ChildIcon = child.icon;
                        
                        return (
                          <Link
                            key={child.id}
                            href={child.href}
                            onClick={onClose}
                            className={`flex items-center justify-between px-4 py-2.5 rounded-xl font-semibold transition-all duration-200 ${
                              isChildActive
                                ? 'text-[#155EEF] bg-blue-50/90 shadow-2xs font-bold border border-blue-100/60'
                                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50/70 text-sm'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <ChildIcon className={`w-4 h-4 ${isChildActive ? 'text-[#155EEF]' : 'text-slate-400'}`} />
                              <span className="text-sm">{child.khmerLabel || child.label}</span>
                            </div>
                            {child.badge && (
                              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${
                                isChildActive
                                  ? 'bg-[#155EEF] text-white shadow-2xs'
                                  : 'bg-[#FFCF59] text-yellow-950 font-bold'
                              }`}>
                                {child.badge}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // Standalone item
            if (!item.href) return null;
            const basePath = item.href?.split('?')[0] || '';
            const isActive = pathname === basePath || pathname.startsWith(`${basePath}/`);
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-4 py-3 rounded-xl font-semibold transition-all duration-200 ${
                  isActive
                    ? 'text-[#155EEF] bg-blue-50/90 shadow-2xs font-bold border border-blue-100/60 scale-[1.01]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-semibold'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-[#155EEF]' : 'text-slate-500'}`} />
                  <span className="text-sm font-bold">{item.khmerLabel || item.label}</span>
                </div>
                {item.badge && (
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    isActive
                      ? 'bg-[#155EEF] text-white shadow-2xs'
                      : 'bg-[#FFCF59] text-yellow-950 font-bold'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Actions */}
      <div className="space-y-1.5 pt-4 border-t border-slate-100 mt-4 shrink-0">
        {userRole === 'admin' && (
          <Link
            href="/admin/system-settings"
            onClick={onClose}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-colors ${
              pathname.startsWith('/admin/system-settings')
                ? 'text-[#155EEF] bg-blue-50/90 font-bold border border-blue-100/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-sm font-bold">ការកំណត់ប្រព័ន្ធ</span>
          </Link>
        )}
        {profile?.role !== 'admin' && (
          <a
            href="#"
            onClick={(e) => { e.preventDefault(); onClose?.(); setShowSupportModal(true); }}
            className="flex items-center gap-3 text-slate-600 hover:text-slate-900 hover:bg-slate-50 px-4 py-3 rounded-xl font-medium transition-colors cursor-pointer"
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-sm font-bold">ជំនួយ & គាំទ្រ</span>
          </a>
        )}
        <button
          onClick={async () => {
            if (confirm('តើអ្នកពិតជាចង់ចាកចេញពីប្រព័ន្ធមែនទេ?')) {
              await logout();
              router.push('/login');
            }
          }}
          className="w-full flex items-center gap-3 text-slate-600 hover:text-rose-600 hover:bg-rose-50 px-4 py-3 rounded-xl font-medium transition-colors mt-2 cursor-pointer"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-sm font-bold">ចាកចេញពីប្រព័ន្ធ</span>
        </button>
      </div>

      {/* Support Telegram Modal (Full-Screen Frosted Glass Portal) */}
      <Modal
        isOpen={showSupportModal}
        onClose={() => {
          setShowSupportModal(false);
          setLinkCode(null);
        }}
        size="sm"
        showCloseButton={true}
      >
        <div className="p-8 text-center flex flex-col items-center">
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4 border border-blue-100/50 shadow-xs">
            <MessageCircle className="w-8 h-8 text-[#155EEF]" />
          </div>

          <h2 className="text-xl font-extrabold text-slate-900 mb-2 tracking-tight">
            មជ្ឈមណ្ឌលជំនួយគាំទ្រ
          </h2>
          <p className="text-xs font-semibold text-slate-500 mb-6 leading-relaxed">
            ភ្ជាប់គណនីរបស់អ្នកទៅកាន់ Telegram ដើម្បីទទួលបានជំនួយ និងការជូនដំណឹងពីសាលាដោយស្វ័យប្រវត្តិ។
          </p>

          {!linkCode ? (
            <div className="w-full flex flex-col gap-3">
              <button
                onClick={handleGenerateLink}
                disabled={isGeneratingLink}
                className="w-full py-3.5 bg-[#155EEF] hover:bg-blue-700 text-white font-extrabold rounded-xl shadow-md transition-all text-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGeneratingLink ? 'កំពុងបង្កើតកូដ...' : 'បង្កើតកូដភ្ជាប់ (Generate Link Code)'}
              </button>
            </div>
          ) : (
            <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-6 text-center animate-in fade-in zoom-in duration-300">
              <p className="text-sm text-slate-600 mb-2 font-medium">សូមផ្ញើកូដខាងក្រោមនេះចូលទៅកាន់ Telegram Bot៖</p>
              <div className="bg-white px-4 py-3 rounded-lg border-2 border-[#155EEF] border-dashed mb-4">
                <code className="text-2xl font-black text-[#155EEF] tracking-widest">/link {linkCode}</code>
              </div>
              <a
                href={`https://t.me/HSPR_Support_Bot?start=link`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 bg-[#155EEF] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors shadow-sm"
              >
                <MessageSquare className="w-4 h-4" />
                បើក Telegram Bot
              </a>
            </div>
          )}
        </div>
      </Modal>
    </aside>
  );
}
