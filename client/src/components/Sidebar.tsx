import React from 'react';
import { useApp } from '../context/AppContext';
import { Logo } from './Logo';
import { cn } from '../lib/utils';
import {
  LayoutDashboard,
  BookOpen,
  Compass,
  LogOut,
  PlusCircle,
  Building2,
  Award,
  Video,
  ShieldCheck,
  GraduationCap,
  X,
  ChevronRight,
  Settings,
} from 'lucide-react';
import { ThemeToggle } from './ui';
import { AccountSettingsModal } from './common/AccountSettingsModal';

export const Sidebar: React.FC = () => {
  const { currentPage, setCurrentPage, currentUser, logoutUser, sidebarOpen, setSidebarOpen, activeTenant } = useApp();
  const [accountSettingsOpen, setAccountSettingsOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('edusphere_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('edusphere_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const role = currentUser?.activeRole || 'STUDENT';

  const isTeacher = role === 'INSTRUCTOR';
  const isSuperAdmin = role === 'PLATFORM_ADMIN';
  const isInstitutionAdmin = role === 'INSTITUTION_ADMIN';

  const handleNav = (action: () => void) => {
    action();
    if (sidebarOpen) {
      setSidebarOpen(false);
    }
  };

  const navItemClass = (isActive: boolean) =>
    cn(
      'flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl text-sm transition-all duration-200 mb-1 text-left outline-none border-l-[3px] cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-400',
      isActive
        ? 'bg-blue-600/25 text-white font-semibold border-cyan-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
        : 'bg-transparent text-slate-300 font-medium border-transparent hover:bg-blue-500/15 hover:text-sky-300 hover:border-sky-400/60'
    );

  const sectionLabelClass =
    'text-[10px] font-bold text-slate-500 uppercase tracking-[0.14em] px-3.5 pt-4 pb-2 flex items-center gap-1.5';

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] z-40 md:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'shrink-0 bg-[#07152E] text-white border-r border-slate-800/90 flex flex-col justify-between p-4 z-50 fixed inset-y-0 left-0 md:sticky md:top-0 md:h-screen overflow-y-auto transition-all duration-200 ease-out',
          collapsed ? 'md:w-[88px] w-[268px]' : 'w-[268px]',
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
        )}
      >
        <div>
          {/* Brand Header & Collapse / Mobile Close */}
          <div className="flex items-center justify-between mb-5 px-1.5 py-1 gap-2">
            <button
              type="button"
              onClick={() => handleNav(() => setCurrentPage('landing'))}
              className="flex items-center gap-3 cursor-pointer bg-transparent border-0 p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-xl min-w-0"
              title="Go to Homepage"
            >
              {activeTenant?.branding?.logoUrl ? (
                <img
                  src={activeTenant.branding.logoUrl}
                  alt={activeTenant.name}
                  className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 shrink-0"
                />
              ) : (
                <Logo size={34} />
              )}
              <div className={cn('min-w-0', collapsed && 'md:hidden')}>
                <div className="text-lg font-black tracking-tight leading-none text-white truncate">
                  {activeTenant ? (
                    <span style={{ color: activeTenant.branding?.primaryColor || '#FFFFFF' }}>
                      {activeTenant.name}
                    </span>
                  ) : (
                    <>
                      <span>Edu</span>
                      <span className="text-sky-400">Sphere</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1 truncate">
                  {activeTenant?.branding?.portalTagline || 'Unified Enterprise LMS'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight size={14} className={cn('transition-transform duration-200', !collapsed && 'rotate-180')} />
            </button>

            {/* Close button visible exclusively on mobile */}
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation sidebar"
              className="md:hidden inline-flex items-center justify-center p-1.5 rounded-lg bg-white/10 border border-white/15 text-slate-300 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Institution Tenant Pill if user belongs to an institution */}
          {(activeTenant?.name || currentUser?.institutionalTitle || currentUser?.institutionId) && (
            <div
              title={activeTenant?.name || currentUser?.institutionalTitle || currentUser?.institutionId || undefined}
              className="flex items-center gap-2 bg-white/[0.05] border border-white/10 rounded-xl px-2.5 py-2 mb-4 text-xs text-slate-200 font-semibold"
            >
              {activeTenant?.branding?.logoUrl ? (
                <img
                  src={activeTenant.branding.logoUrl}
                  alt={activeTenant.name}
                  className="w-5 h-5 rounded-md object-contain bg-white p-0.5 shrink-0"
                />
              ) : (
                <Building2 size={13} className="text-teal-400 shrink-0" />
              )}
              <span className={cn('truncate', collapsed && 'md:hidden')}>
                {activeTenant?.name || currentUser?.institutionalTitle || currentUser?.institutionId}
              </span>
            </div>
          )}

          {/* Navigation Section */}
          <div className="flex flex-col">
            <div className={cn(sectionLabelClass, collapsed && 'md:hidden')}>Main Workspace</div>

            {isSuperAdmin ? (
              <>
                <button
                  type="button"
                  title="Super Admin Console"
                  onClick={() => handleNav(() => setCurrentPage('admin-dashboard'))}
                  className={navItemClass(currentPage === 'admin-dashboard')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <LayoutDashboard size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Super Admin Console</span>
                  </div>
                  {currentPage === 'admin-dashboard' && <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />}
                </button>

                <button
                  type="button"
                  title="Onboard Institution"
                  onClick={() => handleNav(() => setCurrentPage('institution-register'))}
                  className={navItemClass(currentPage === 'institution-register')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Building2 size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Onboard Institution</span>
                  </div>
                </button>
              </>
            ) : isInstitutionAdmin ? (
              <>
                <button
                  type="button"
                  title="Institution Admin"
                  onClick={() => handleNav(() => setCurrentPage('institution-admin'))}
                  className={navItemClass(currentPage === 'institution-admin')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Building2 size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Institution Admin</span>
                  </div>
                  {currentPage === 'institution-admin' && (
                    <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />
                  )}
                </button>

                <button
                  type="button"
                  title="Principal Oversight"
                  onClick={() => handleNav(() => setCurrentPage('principal-console'))}
                  className={navItemClass(currentPage === 'principal-console')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GraduationCap size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Principal Oversight</span>
                  </div>
                  {currentPage === 'principal-console' && (
                    <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />
                  )}
                </button>

                <button
                  type="button"
                  title="Course Studio"
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  className={navItemClass(currentPage === 'teacher-studio')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BookOpen size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Course Studio</span>
                  </div>
                </button>

                <button
                  type="button"
                  title="Live Classrooms"
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  className={navItemClass(currentPage === 'live-classroom')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Video size={18} className={cn('shrink-0', currentPage === 'live-classroom' ? 'text-white' : 'text-sky-400')} />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Live Classrooms</span>
                  </div>
                  <span className={cn('inline-flex items-center gap-1 bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0', collapsed && 'md:hidden')}>
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    LIVE
                  </span>
                </button>
              </>
            ) : isTeacher ? (
              <>
                <button
                  type="button"
                  title="Teacher Studio"
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  className={navItemClass(currentPage === 'teacher-studio')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BookOpen size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Teacher Studio</span>
                  </div>
                  {currentPage === 'teacher-studio' && <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />}
                </button>

                <button
                  type="button"
                  title="Create Course"
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  className={navItemClass(false)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlusCircle size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Create Course</span>
                  </div>
                </button>

                <button
                  type="button"
                  title="Course Catalog"
                  onClick={() => handleNav(() => setCurrentPage('landing'))}
                  className={navItemClass(false)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Compass size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Course Catalog</span>
                  </div>
                </button>

                <button
                  type="button"
                  title="Live Classroom"
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  className={navItemClass(currentPage === 'live-classroom')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Video size={18} className={cn('shrink-0', currentPage === 'live-classroom' ? 'text-white' : 'text-sky-400')} />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Live Classroom</span>
                  </div>
                  <span className={cn('inline-flex items-center gap-1 bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0', collapsed && 'md:hidden')}>
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    LIVE
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  title="Learner Dashboard"
                  onClick={() => handleNav(() => setCurrentPage('learner-dashboard'))}
                  className={navItemClass(currentPage === 'learner-dashboard')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <LayoutDashboard size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Learner Dashboard</span>
                  </div>
                  {currentPage === 'learner-dashboard' && <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />}
                </button>

                <button
                  type="button"
                  title="My Courses"
                  onClick={() => handleNav(() => setCurrentPage('my-courses'))}
                  className={navItemClass(currentPage === 'my-courses')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BookOpen size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>My Courses</span>
                  </div>
                  {currentPage === 'my-courses' && <ChevronRight size={14} className={cn('text-blue-200 shrink-0', collapsed && 'md:hidden')} />}
                </button>

                <button
                  type="button"
                  title="Course Catalog"
                  onClick={() => handleNav(() => setCurrentPage('landing'))}
                  className={navItemClass(false)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Compass size={18} className="shrink-0" />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Course Catalog</span>
                  </div>
                </button>

                <button
                  type="button"
                  title="Live Class"
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  className={navItemClass(currentPage === 'live-classroom')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Video size={18} className={cn('shrink-0', currentPage === 'live-classroom' ? 'text-white' : 'text-sky-400')} />
                    <span className={cn('truncate', collapsed && 'md:hidden')}>Live Class</span>
                  </div>
                  <span className={cn('inline-flex items-center gap-1 bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0', collapsed && 'md:hidden')}>
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    LIVE
                  </span>
                </button>
              </>
            )}

            {/* Credentials & Certificate Section */}
            <div className={cn(sectionLabelClass, collapsed && 'md:hidden')}>Credentials & Verification</div>

            <button
              type="button"
              title="My Certificates"
              onClick={() =>
                handleNav(() => {
                  setCurrentPage(
                    isSuperAdmin
                      ? 'admin-dashboard'
                      : isInstitutionAdmin
                        ? 'institution-admin'
                        : isTeacher
                          ? 'teacher-studio'
                          : 'learner-dashboard'
                  );
                  if (!isSuperAdmin && !isInstitutionAdmin && !isTeacher) {
                    window.setTimeout(() => {
                      document.getElementById('my-certificates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }
                })
              }
              className={cn(
                'flex items-center w-full px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 mb-1 text-left cursor-pointer border',
                collapsed ? 'md:justify-center justify-between' : 'justify-between',
                currentPage === 'learner-dashboard'
                  ? 'bg-teal-500/15 border-teal-500/35 text-teal-200'
                  : 'bg-teal-500/10 border-teal-500/25 text-teal-300 hover:bg-blue-500/20 hover:border-sky-400/50 hover:text-sky-200'
              )}
            >
              <div className="flex items-center gap-3">
                <Award size={18} className="text-teal-400 shrink-0" />
                <span className={cn('font-bold', collapsed && 'md:hidden')}>My Certificates</span>
              </div>
            </button>

            <button
              type="button"
              title="Verify Certificates"
              onClick={() => handleNav(() => setCurrentPage('certificate-verify'))}
              className={navItemClass(false)}
            >
              <div className="flex items-center gap-3">
                <ShieldCheck size={18} className="text-slate-400 shrink-0" />
                <span className={cn(collapsed && 'md:hidden')}>Verify Certificates</span>
              </div>
            </button>
          </div>
        </div>

        {/* Bottom Profile / Theme / Account Panel */}
        <div className="pt-4 border-t border-white/10 mt-6">
          {currentUser ? (
            <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 mb-2.5 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 text-white flex items-center justify-center text-sm font-extrabold shrink-0 ring-2 ring-blue-400/30">
                  {currentUser.fullName ? currentUser.fullName.charAt(0).toUpperCase() : 'U'}
                  <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-slate-950" />
                </div>
                <div className={cn('min-w-0 flex-1', collapsed && 'md:hidden')}>
                  <div className="text-sm font-bold text-white truncate">
                    {currentUser.fullName}
                  </div>
                  <div className="inline-flex items-center mt-0.5">
                    <span
                      className={cn(
                        'text-[10px] px-2 py-0.5 rounded font-bold tracking-wide uppercase',
                        isTeacher
                          ? 'text-emerald-300 bg-emerald-500/15'
                          : isSuperAdmin
                            ? 'text-amber-300 bg-amber-500/15'
                            : isInstitutionAdmin
                              ? 'text-teal-300 bg-teal-500/15'
                              : 'text-sky-300 bg-sky-500/15'
                      )}
                    >
                      {isTeacher
                        ? 'Faculty Instructor'
                        : isSuperAdmin
                          ? 'Platform Super Admin'
                          : isInstitutionAdmin
                            ? 'Institution Admin'
                            : 'Student'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                title="Account & Security Settings"
                onClick={() => setAccountSettingsOpen(true)}
                className={cn(
                  'mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-blue-500/20 border border-white/10 hover:border-sky-400/50 text-xs font-semibold text-slate-200 hover:text-sky-200 transition-colors cursor-pointer',
                  collapsed && 'md:px-1.5'
                )}
              >
                <Settings size={13} className="shrink-0" />
                <span className={cn(collapsed && 'md:hidden')}>Profile &amp; Security</span>
              </button>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleNav(logoutUser)}
              className="flex-1 flex items-center justify-center md:justify-start gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
              title="Sign out of EduSphere"
            >
              <LogOut size={16} />
              <span className={cn(collapsed && 'md:hidden')}>Sign Out</span>
            </button>
            <div className={cn(collapsed && 'md:hidden')}>
              <ThemeToggle variant="compact" />
            </div>
          </div>
        </div>
      </aside>
      <AccountSettingsModal
        isOpen={accountSettingsOpen}
        onClose={() => setAccountSettingsOpen(false)}
      />
    </>
  );
};
