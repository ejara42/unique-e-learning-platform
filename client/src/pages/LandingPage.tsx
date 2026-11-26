import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ICourse, ITenant } from '../types';
import { 
  Search, 
  School, 
  GraduationCap, 
  Briefcase, 
  UserCheck, 
  Star, 
  ArrowRight, 
  BookOpen, 
  ShieldCheck, 
  CheckCircle2, 
  Video, 
  FileCheck2, 
  Building2, 
  ExternalLink, 
  ChevronRight 
} from 'lucide-react';
import { Button, Input, Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui';
import { CourseCatalog } from '../components/catalog/CourseCatalog';

export const LandingPage: React.FC = () => {
  const { openCourse, setCurrentPage, t } = useApp();
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [tenants, setTenants] = useState<ITenant[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeAudience, setActiveAudience] = useState<string>('All');
  const [selectedTier, setSelectedTier] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingPage, setIsLoadingPage] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCatalog = async () => {
    setIsLoadingPage(true);
    setLoadError(null);

    try {
      const [coursesResult, tenantsResult] = await Promise.all([
        api.getCourses(),
        api.getTenants(),
      ]);

      setCourses(coursesResult.courses || []);
      setTenants(tenantsResult.tenants || []);
    } catch (error: any) {
      setCourses([]);
      setTenants([]);
      setLoadError(error?.message || 'Unable to load the course catalog right now.');
    } finally {
      setIsLoadingPage(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearching(true);
    api.getCourses({ search: searchTerm })
      .then(res => setCourses(res.courses))
      .finally(() => setIsSearching(false));
  };

  const audienceCategories = [
    { 
      id: 'schools', 
      label: 'High Schools & Secondary', 
      subtext: 'Grades 9-12 standardized curriculum, live virtual classrooms, and accredited assessments', 
      icon: <School size={20} className="text-blue-600" /> 
    },
    { 
      id: 'universities', 
      label: 'Universities & Colleges', 
      subtext: 'Accredited undergraduate and graduate degree coursework with strict multi-tenant isolation', 
      icon: <GraduationCap size={20} className="text-blue-600" /> 
    },
    { 
      id: 'training', 
      label: 'TVET & Technical Institutes', 
      subtext: 'Vocational certifications, hands-on lab modules, and industry career pathways', 
      icon: <Briefcase size={20} className="text-blue-600" /> 
    },
    { 
      id: 'independent', 
      label: 'Independent Scholars', 
      subtext: 'Self-paced professional courses, open syllabus access, and verified credentials', 
      icon: <UserCheck size={20} className="text-blue-600" /> 
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen flex flex-col text-slate-900">
      
      {/* Hero Section: Clean, Authoritative, Photographic */}
      <section className="bg-white border-b border-slate-200 py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1240px] mx-auto">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Mission & Search */}
            <div className="lg:col-span-7">
              <div className="mb-4">
                <span className="inline-flex items-center gap-2 bg-slate-100 border border-slate-200 text-slate-900 px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold tracking-wide">
                  <ShieldCheck size={16} className="text-blue-600 flex-shrink-0" />
                  <span>Accredited Multi-Tenant Academic Platform</span>
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-950 leading-tight tracking-tight mb-5">
                Unified Learning Infrastructure for <span className="text-blue-600">National Scale</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 mb-7 max-w-xl leading-relaxed">
                EduSphere connects high schools, TVET institutes, colleges, and national universities into one cohesive, verifiable learning management ecosystem with live classrooms and tamper-evident credentials.
              </p>

              {/* Direct Course Discovery Form */}
              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 max-w-xl mb-6">
                <div className="relative flex-1 flex items-center">
                  <Search size={18} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                  <input 
                    type="text" 
                    placeholder="Search by topic, faculty, course code, or syllabus..." 
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full h-12 pl-11 pr-4 bg-white text-slate-900 border border-slate-300 rounded-lg text-sm sm:text-base outline-none transition-all focus:border-blue-600 focus:ring-2 focus:ring-blue-100 placeholder:text-slate-400"
                  />
                </div>
                <Button 
                  type="submit" 
                  variant="primary"
                  size="lg"
                  isLoading={isSearching}
                  className="h-12 px-6 flex-shrink-0"
                >
                  {t.searchBtn}
                </Button>
              </form>

              {/* Primary Call to Actions */}
              <div className="flex items-center gap-3.5 flex-wrap mb-7">
                <Button 
                  onClick={() => setCurrentPage('register')}
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight size={16} />}
                >
                  Explore as Learner
                </Button>
                <Button 
                  onClick={() => setCurrentPage('institution-register')}
                  variant="secondary"
                  size="md"
                  leftIcon={<Building2 size={16} />}
                >
                  Register Institution
                </Button>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-wrap gap-4 sm:gap-6 pt-5 border-t border-slate-100 text-xs sm:text-sm text-slate-600 font-semibold">
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-blue-600 flex-shrink-0" />
                  <span>Strict Data Isolation</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-blue-600 flex-shrink-0" />
                  <span>Live WebRTC Classrooms</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-blue-600 flex-shrink-0" />
                  <span>SHA-256 Verified Certificates</span>
                </div>
              </div>
            </div>

            {/* Right Column: High Quality Realistic Photography */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-100">
                <div className="w-full aspect-[16/10] overflow-hidden">
                  <img 
                    src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1000&q=80" 
                    alt="University students collaborating in academic session" 
                    className="w-full h-full object-cover block"
                  />
                </div>

                {/* Sub-strip with live platform indicators */}
                <div className="p-3.5 sm:p-4 bg-white flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Video size={15} className="text-blue-600 flex-shrink-0" />
                    <span>Live Interactive Rooms Supported</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileCheck2 size={15} className="text-emerald-600 flex-shrink-0" />
                    <span>Instant Anti-Cheating Telemetry</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Institutional Architecture: Audience Segments */}
      <section className="bg-slate-50 py-10 sm:py-12 px-4 sm:px-6 lg:px-8 border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto">
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
              Tailored Environments for Every Educational Tier
            </h2>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              Select an academic sector to filter accredited programs, curricula, and institutional portals.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {audienceCategories.map(cat => {
              const isActive = activeAudience === cat.id;
              return (
                <div 
                  key={cat.id}
                  onClick={() => setActiveAudience(activeAudience === cat.id ? 'All' : cat.id)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveAudience(activeAudience === cat.id ? 'All' : cat.id);
                    }
                  }}
                  className={`bg-white rounded-xl p-5 border flex flex-col justify-between cursor-pointer transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive 
                      ? 'border-blue-600 shadow-sm ring-1 ring-blue-600' 
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div>
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3.5 transition-colors ${
                      isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-blue-600'
                    }`}>
                      {React.cloneElement(cat.icon, { className: isActive ? 'text-white' : 'text-blue-600' })}
                    </div>
                    <div className="font-extrabold text-sm sm:text-base text-slate-950 mb-1.5">
                      {cat.label}
                    </div>
                    <div className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {cat.subtext}
                    </div>
                  </div>

                  <div className={`mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold ${
                    isActive ? 'text-blue-600' : 'text-slate-500'
                  }`}>
                    <span>{isActive ? 'Filtered View Active' : 'Filter by this tier'}</span>
                    <ChevronRight size={14} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Popular & Accredited Courses Section */}
      <CourseCatalog onSelectCourse={openCourse} />

      {/* How Institutional Learning Works: 4 Step Real Architecture */}
      <section className="bg-white border-y border-slate-200 py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1240px] mx-auto">
          <div className="text-center max-w-xl mx-auto mb-10 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              How Sovereign Learning Operates on EduSphere
            </h2>
            <p className="text-slate-500 text-xs sm:text-sm mt-2 leading-relaxed">
              From Ministry accreditation to tamper-evident graduation, EduSphere guarantees institutional autonomy and verifiable academic records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-6">
              <div className="text-xs font-extrabold text-blue-600 uppercase tracking-wider mb-2.5">
                Step 01
              </div>
              <h3 className="text-base font-bold text-slate-950 mb-2">
                Accreditation & Isolation
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Schools and universities upload official licenses for Platform Admin verification. Once approved, dedicated tenant barriers guarantee autonomous record management.
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-6">
              <div className="text-xs font-extrabold text-blue-600 uppercase tracking-wider mb-2.5">
                Step 02
              </div>
              <h3 className="text-base font-bold text-slate-950 mb-2">
                Curriculum Authoring
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Instructors publish modular syllabi with video lectures, reading materials, SCORM documents, and graded anti-cheating assessments with custom pass benchmarks.
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-6">
              <div className="text-xs font-extrabold text-blue-600 uppercase tracking-wider mb-2.5">
                Step 03
              </div>
              <h3 className="text-base font-bold text-slate-950 mb-2">
                Live Interactive Lectures
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Integrated low-latency WebRTC stages enable synchronized lectures, live screen sharing, chat discourse, and automatic participant attendance logs.
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-6">
              <div className="text-xs font-extrabold text-blue-600 uppercase tracking-wider mb-2.5">
                Step 04
              </div>
              <h3 className="text-base font-bold text-slate-950 mb-2">
                Cryptographic Certificates
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Upon syllabus completion, scholars receive verifiable certificates stamped with SHA-256 hashes, instantly verifiable by employers without login requirements.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Partner Institutions Showcase (Data-driven from api.getTenants) */}
      <section className="bg-slate-50 py-12 sm:py-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto">
          <div className="flex justify-between items-end mb-8 flex-wrap gap-4">
            <div>
              <div className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
                Accredited Institutional Partners
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                Higher Education & Certified Academies
              </h2>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCurrentPage('institution-register')}
              rightIcon={<ExternalLink size={14} />}
            >
              Onboard Your Institution
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {tenants.slice(0, 4).map(tenant => (
              <div 
                key={tenant.id}
                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between shadow-xs hover:border-slate-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-800 font-extrabold text-sm">
                      {tenant.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      tenant.status === 'VERIFIED' 
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {tenant.status === 'VERIFIED' ? 'Ministry Accredited' : tenant.status}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-950 mb-1 line-clamp-1">
                    {tenant.name}
                  </h3>
                  <div className="text-xs text-slate-500 mb-3">
                    {tenant.type || 'Higher Education Institution'}
                  </div>

                  <div className="text-xs text-slate-600 flex flex-col gap-1">
                    <div className="truncate"><strong>Domain:</strong> {tenant.domains?.[0] || `${tenant.slug}.edusphere.edu`}</div>
                    <div className="truncate"><strong>Contact:</strong> {tenant.contactEmail}</div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Autonomous Tenant</span>
                  <span className="text-blue-600 font-bold">Active Syllabus →</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
