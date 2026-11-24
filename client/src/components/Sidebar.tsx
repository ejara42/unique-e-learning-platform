import React from 'react';
import { useApp } from '../context/AppContext';
import { Logo } from './Logo';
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
  Users,
  X,
  Sparkles,
  CheckCircle2,
  ChevronRight
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { currentPage, setCurrentPage, currentUser, logoutUser, sidebarOpen, setSidebarOpen, openVerification } = useApp();
  const role = currentUser?.activeRole || 'STUDENT';

  const isTeacher = role === 'INSTRUCTOR';
  const isAdmin = role === 'PLATFORM_ADMIN' || role === 'INSTITUTION_ADMIN';
  const isGuardian = role === 'GUARDIAN';

  const handleNav = (action: () => void) => {
    action();
    if (sidebarOpen) {
      setSidebarOpen(false);
    }
  };

  const navItemStyle = (isActive: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    padding: '10px 14px',
    borderRadius: '10px',
    color: isActive ? '#FFFFFF' : '#94A3B8',
    backgroundColor: isActive ? 'var(--primary, #2563EB)' : 'transparent',
    fontWeight: isActive ? 700 : 500,
    fontSize: '0.88rem',
    cursor: 'pointer',
    transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
    marginBottom: 4,
    border: 'none',
    textAlign: 'left',
    outline: 'none',
    boxShadow: isActive ? '0 4px 14px -2px rgba(37, 99, 235, 0.45)' : 'none',
    borderLeft: isActive ? '3px solid #93C5FD' : '3px solid transparent',
  });

  const sectionLabelStyle: React.CSSProperties = {
    fontSize: '0.68rem',
    fontWeight: 800,
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    padding: '16px 14px 8px',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'active' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`app-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div>
          {/* Brand Header & Mobile Close */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 20,
              padding: '4px 6px',
            }}
          >
            <div
              onClick={() => handleNav(() => setCurrentPage('landing'))}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
                textDecoration: 'none',
              }}
              title="Go to Homepage"
            >
              <Logo size={34} />
              <div>
                <div style={{ fontSize: '1.28rem', fontWeight: 900, letterSpacing: '-0.025em', lineHeight: 1.1, color: '#FFFFFF' }}>
                  <span>Edu</span><span style={{ color: '#818CF8' }}>Sphere</span>
                </div>
                <div style={{ fontSize: '0.65rem', color: '#94A3B8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: 2 }}>
                  Unified Enterprise LMS
                </div>
              </div>
            </div>

            {/* Close button visible exclusively on mobile */}
            <button
              onClick={() => setSidebarOpen(false)}
              className="mobile-sidebar-close-btn"
              aria-label="Close navigation sidebar"
              style={{
                display: 'none',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '8px',
                color: '#CBD5E1',
                padding: '6px',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Institution Tenant Pill if user belongs to an institution */}
          {(currentUser?.institutionalTitle || currentUser?.institutionId) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                backgroundColor: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: '8px',
                padding: '6px 10px',
                marginBottom: 16,
                fontSize: '0.74rem',
                color: '#C7D2FE',
                fontWeight: 600,
              }}
            >
              <Building2 size={13} color="#818CF8" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {currentUser.institutionalTitle || currentUser.institutionId}
              </span>
            </div>
          )}

          {/* Navigation Section */}
          <div className="app-sidebar-nav-container" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={sectionLabelStyle}>Main Workspace</div>

            {isAdmin ? (
              <>
                <button
                  onClick={() => handleNav(() => setCurrentPage('admin-dashboard'))}
                  style={navItemStyle(currentPage === 'admin-dashboard')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <LayoutDashboard size={18} />
                    <span>Admin Console</span>
                  </div>
                  {currentPage === 'admin-dashboard' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('principal-console'))}
                  style={navItemStyle(currentPage === 'principal-console')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <GraduationCap size={18} />
                    <span>Principal Console</span>
                  </div>
                  {currentPage === 'principal-console' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('institution-register'))}
                  style={navItemStyle(currentPage === 'institution-register')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Building2 size={18} />
                    <span>Onboard Institution</span>
                  </div>
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  style={navItemStyle(currentPage === 'teacher-studio')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <BookOpen size={18} />
                    <span>Course Studio</span>
                  </div>
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  style={navItemStyle(currentPage === 'live-classroom')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Video size={18} color={currentPage === 'live-classroom' ? '#FFFFFF' : '#38BDF8'} />
                    <span>Live Classrooms</span>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: 'rgba(239, 68, 68, 0.2)',
                      color: '#F87171',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      padding: '2px 6px',
                      borderRadius: 10,
                      fontSize: '0.62rem',
                      fontWeight: 800,
                    }}
                  >
                    <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#EF4444' }} />
                    LIVE
                  </span>
                </button>
              </>
            ) : isGuardian ? (
              <>
                <button
                  onClick={() => handleNav(() => setCurrentPage('guardian-portal'))}
                  style={navItemStyle(currentPage === 'guardian-portal')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Users size={18} />
                    <span>Parent Portal</span>
                  </div>
                  {currentPage === 'guardian-portal' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('landing'))}
                  style={navItemStyle(false)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Compass size={18} />
                    <span>Course Catalog</span>
                  </div>
                </button>
              </>
            ) : isTeacher ? (
              <>
                <button
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  style={navItemStyle(currentPage === 'teacher-studio')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <BookOpen size={18} />
                    <span>Teacher Studio</span>
                  </div>
                  {currentPage === 'teacher-studio' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('teacher-studio'))}
                  style={navItemStyle(false)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <PlusCircle size={18} />
                    <span>Create Course</span>
                  </div>
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('landing'))}
                  style={navItemStyle(false)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Compass size={18} />
                    <span>Course Catalog</span>
                  </div>
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  style={navItemStyle(currentPage === 'live-classroom')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Video size={18} color={currentPage === 'live-classroom' ? '#FFFFFF' : '#38BDF8'} />
                    <span>Live Classroom</span>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: 'rgba(239, 68, 68, 0.2)',
                      color: '#F87171',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      padding: '2px 6px',
                      borderRadius: 10,
                      fontSize: '0.62rem',
                      fontWeight: 800,
                    }}
                  >
                    <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#EF4444' }} />
                    LIVE
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => handleNav(() => setCurrentPage('learner-dashboard'))}
                  style={navItemStyle(currentPage === 'learner-dashboard')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <LayoutDashboard size={18} />
                    <span>Learner Dashboard</span>
                  </div>
                  {currentPage === 'learner-dashboard' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('my-courses'))}
                  style={navItemStyle(currentPage === 'my-courses')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <BookOpen size={18} />
                    <span>My Courses</span>
                  </div>
                  {currentPage === 'my-courses' && <ChevronRight size={14} color="#93C5FD" />}
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('landing'))}
                  style={navItemStyle(false)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Compass size={18} />
                    <span>Course Catalog</span>
                  </div>
                </button>

                <button
                  onClick={() => handleNav(() => setCurrentPage('live-classroom'))}
                  style={navItemStyle(currentPage === 'live-classroom')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Video size={18} color={currentPage === 'live-classroom' ? '#FFFFFF' : '#38BDF8'} />
                    <span>Live Class</span>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: 'rgba(239, 68, 68, 0.2)',
                      color: '#F87171',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      padding: '2px 6px',
                      borderRadius: 10,
                      fontSize: '0.62rem',
                      fontWeight: 800,
                    }}
                  >
                    <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#EF4444' }} />
                    LIVE
                  </span>
                </button>
              </>
            )}

            {/* Credentials & Certificate Section (Replaced Academic Diploma) */}
            <div style={sectionLabelStyle}>Credentials & Verification</div>

            <button
              onClick={() => handleNav(() => openVerification(''))}
              style={{
                ...navItemStyle(currentPage === 'certificate-verify'),
                backgroundColor: currentPage === 'certificate-verify' ? 'var(--primary)' : 'rgba(20, 184, 166, 0.1)',
                border: '1px solid rgba(20, 184, 166, 0.25)',
                color: currentPage === 'certificate-verify' ? '#FFFFFF' : '#2DD4BF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Award size={18} color={currentPage === 'certificate-verify' ? '#FFFFFF' : '#2DD4BF'} />
                <span style={{ fontWeight: 700 }}>Get Certificate</span>
              </div>
              <span
                style={{
                  backgroundColor: currentPage === 'certificate-verify' ? 'rgba(255,255,255,0.2)' : 'rgba(20, 184, 166, 0.2)',
                  color: currentPage === 'certificate-verify' ? '#FFFFFF' : '#5EEAD4',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: 4,
                  textTransform: 'uppercase',
                }}
              >
                Official
              </span>
            </button>

            <button
              onClick={() => handleNav(() => setCurrentPage('certificate-verify'))}
              style={navItemStyle(false)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <ShieldCheck size={18} color="#94A3B8" />
                <span>Verify Certificates</span>
              </div>
            </button>
          </div>
        </div>

        {/* Bottom Profile / Account Panel */}
        <div style={{ paddingTop: 16, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          {currentUser ? (
            <div
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: 10,
                border: '1px solid rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    position: 'relative',
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    backgroundColor: 'var(--primary, #2563EB)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {currentUser.fullName ? currentUser.fullName.charAt(0).toUpperCase() : 'U'}
                  <div
                    style={{
                      position: 'absolute',
                      bottom: -1,
                      right: -1,
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      backgroundColor: '#10B981',
                      border: '2px solid #0F172A',
                    }}
                  />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {currentUser.fullName}
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                    <span
                      style={{
                        fontSize: '0.64rem',
                        color: isTeacher ? '#6EE7B7' : isAdmin ? '#FCD34D' : isGuardian ? '#F472B6' : '#A5B4FC',
                        backgroundColor: isTeacher
                          ? 'rgba(16, 185, 129, 0.15)'
                          : isAdmin
                            ? 'rgba(245, 158, 11, 0.15)'
                            : isGuardian
                              ? 'rgba(236, 72, 153, 0.15)'
                              : 'rgba(99, 102, 241, 0.15)',
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontWeight: 700,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {isTeacher ? 'Faculty Instructor' : isAdmin ? 'Administrator' : isGuardian ? 'Guardian' : 'Student'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <button
            onClick={() => handleNav(logoutUser)}
            style={{
              ...navItemStyle(false),
              color: '#F87171',
              padding: '8px 12px',
              fontSize: '0.84rem',
            }}
            title="Sign out of EduSphere"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <LogOut size={16} />
              <span>Sign Out</span>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
};
