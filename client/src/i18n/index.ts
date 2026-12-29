export type LanguageCode = 'en' | 'am' | 'om' | 'ar' | 'fr';

export interface TranslationDict {
  // Top Bar
  ministryBadge: string;
  nationalPortal: string;
  hotline: string;

  // Header Navigation
  home: string;
  courses: string;
  institutions: string;
  verifyCertificate: string;
  getCertificate: string;
  helpSupport: string;
  signIn: string;
  signUp: string;
  myDashboard: string;
  logout: string;
  welcome: string;

  // Landing Page
  heroBadge: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
  searchPlaceholder: string;
  searchBtn: string;
  schools: string;
  schoolsSub: string;
  universities: string;
  universitiesSub: string;
  trainingCenters: string;
  trainingSub: string;
  independentLearners: string;
  independentSub: string;
  popularCourses: string;
  popularCoursesSub: string;
  viewAll: string;
  activeLearnersCount: string;
  certifiedCoursesCount: string;
  accreditedInstitutionsCount: string;
  expertInstructorsCount: string;

  // Auth (Sign In & Sign Up)
  signInTitle: string;
  signInSubtitle: string;
  signUpTitle: string;
  signUpSubtitle: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  roleLabel: string;
  institutionLabel: string;
  institutionPlaceholder: string;
  rememberMe: string;
  forgotPassword: string;
  signInBtn: string;
  signUpBtn: string;
  alreadyHaveAccount: string;
  dontHaveAccount: string;
  orContinueWith: string;

  // Roles
  roleStudent: string;
  roleTeacher: string;
  roleInstitutionAdmin: string;
  roleIndependent: string;

  // Footer
  footerAccreditation: string;
  footerAboutTitle: string;
  footerAboutDesc: string;
  footerQuickLinks: string;
  footerAcademicTitle: string;
  footerSupportTitle: string;
  footerPrivacy: string;
  footerTerms: string;
  footerSecurity: string;
  footerRights: string;
  footerSystemStatus: string;
}

export const translations: Record<LanguageCode, TranslationDict> = {
  en: {
    ministryBadge: 'EduSphere Online Learning Marketplace',
    nationalPortal: 'Unified Global Learning Platform',
    hotline: 'Support Desk: Help Center',

    home: 'Home',
    courses: 'Courses',
    institutions: 'Categories',
    verifyCertificate: 'My Certificates',
    getCertificate: 'My Certificates',
    helpSupport: 'Help & Support',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    myDashboard: 'Go to Dashboard',
    logout: 'Sign Out',
    welcome: 'Welcome',

    heroBadge: 'Unified Online Learning Marketplace',
    heroTitle: 'Learn Without',
    heroHighlight: 'Limits',
    heroSubtitle: 'Master in-demand skills with expert-led courses, interactive assessments, live classes, and downloadable PDF certificates from anywhere.',
    searchPlaceholder: 'Search courses by title, topic, category, or instructor...',
    searchBtn: 'Search Courses',
    schools: 'High Schools & Secondary',
    schoolsSub: 'Grades 9-12 Exam Prep & Foundations',
    universities: 'Universities & Colleges',
    universitiesSub: 'Degree-Level & Research Topics',
    trainingCenters: 'Polytechnics & TVET',
    trainingSub: 'Vocational & Applied Skills',
    independentLearners: 'Independent Scholars',
    independentSub: 'Self-Paced Career Learning',
    popularCourses: 'Featured Marketplace Courses',
    popularCoursesSub: 'Quality-reviewed courses taught by experienced instructors and subject specialists.',
    viewAll: 'Browse All Courses',
    activeLearnersCount: 'Active Learners',
    certifiedCoursesCount: 'Course Modules',
    accreditedInstitutionsCount: 'Subject Tracks',
    expertInstructorsCount: 'Verified Instructors',

    signInTitle: 'Sign In to EduSphere',
    signInSubtitle: 'Access your learner courses, instructor studio, or marketplace workspace',
    signUpTitle: 'Create Your Learner Account',
    signUpSubtitle: 'Start learning today. Approved learners can also apply to teach from their dashboard.',
    fullNameLabel: 'Your Full Name',
    fullNamePlaceholder: 'Enter your first and last name',
    emailLabel: 'Email Address',
    emailPlaceholder: 'e.g. yourname@domain.com',
    passwordLabel: 'Secure Password',
    passwordPlaceholder: 'At least 8 characters with upper/lowercase, number & symbol',
    roleLabel: 'Account Type',
    institutionLabel: 'Organization or Focus (Optional)',
    institutionPlaceholder: 'e.g. Computer Science, Business, Engineering...',
    rememberMe: 'Keep me signed in',
    forgotPassword: 'Forgot password?',
    signInBtn: 'Sign In to Account',
    signUpBtn: 'Create Free Account',
    alreadyHaveAccount: 'Already have an account?',
    dontHaveAccount: 'New to EduSphere?',
    orContinueWith: 'Or continue with email',

    roleStudent: 'Learner',
    roleTeacher: 'Instructor',
    roleInstitutionAdmin: 'Marketplace Admin',
    roleIndependent: 'Independent Learner',

    footerAccreditation: 'EduSphere delivers quality-reviewed online courses, competency-gated exams, live instruction, and tamper-evident downloadable PDF certificates.',
    footerAboutTitle: 'EduSphere Marketplace',
    footerAboutDesc: 'EduSphere is a unified online learning marketplace connecting independent learners and expert instructors with interactive courses, live sessions, and verifiable digital certificates.',
    footerQuickLinks: 'Marketplace Links',
    footerAcademicTitle: 'Quality & Standards',
    footerSupportTitle: 'Learner Support',
    footerPrivacy: 'Privacy & Data Protection',
    footerTerms: 'Terms of Service',
    footerSecurity: 'Security & Integrity',
    footerRights: 'All rights reserved. EduSphere Online Learning Marketplace.',
    footerSystemStatus: 'All Marketplace Services Operational',
  },

  // Amharic (አማርኛ)
  am: {
    ministryBadge: 'ኤዱስፌር የመስመር ላይ የትምህርት ገበያ',
    nationalPortal: 'የተቀናጀ ዲጂታል የመማሪያ መድረክ',
    hotline: 'ድጋፍ: የእርዳታ ማዕከል',

    home: 'ዋና ገጽ',
    courses: 'ኮርሶች',
    institutions: 'ምድቦች',
    verifyCertificate: 'የእኔ ሰርተፊኬቶች',
    getCertificate: 'የእኔ ሰርተፊኬቶች',
    helpSupport: 'እርዳታ እና ድጋፍ',
    signIn: 'ግባ (Sign In)',
    signUp: 'ተመዝገብ (Sign Up)',
    myDashboard: 'ወደ ዳሽቦርድ ሂድ',
    logout: 'ውጣ',
    welcome: 'እንኳን ደህና መጡ',

    heroBadge: 'የተቀናጀ የመስመር ላይ የትምህርት ገበያ',
    heroTitle: 'ወሰን የለሽ',
    heroHighlight: 'ትምህርት',
    heroSubtitle: 'ከየትኛውም ቦታ ሆነው በባለሙያ መምህራን የተዘጋጁ ኮርሶችን፣ የቀጥታ ክፍሎችን፣ ፈተናዎችን እና በቀጥታ የሚወርዱ PDF ሰርተፊኬቶችን ያግኙ።',
    searchPlaceholder: 'ኮርሶችን በርዕስ፣ በምድብ ወይም በመምህር ስም ይፈልጉ...',
    searchBtn: 'ኮርስ ፈልግ',
    schools: 'ሁለተኛ ደረጃ ትምህርት ቤቶች',
    schoolsSub: 'ሁለተኛ ደረጃ (Grades 9-12)',
    universities: 'ዩኒቨርሲቲዎችና ኮሌጆች',
    universitiesSub: 'ከፍተኛ ትምህርት',
    trainingCenters: 'ቴክኒክና ሙያ (TVET)',
    trainingSub: 'የሙያና ክህሎት ስልጠና',
    independentLearners: 'የግል ተማሪዎች',
    independentSub: 'በራስ ፍጥነት የሚደረግ ጥናት',
    popularCourses: 'ተወዳጅ ኮርሶች',
    popularCoursesSub: 'በጥራት የተገመገሙ እና ልምድ ባላቸው መምህራን የተዘጋጁ ኮርሶች።',
    viewAll: 'ሁሉንም ኮርሶች ይመልከቱ',
    activeLearnersCount: 'ንቁ ተማሪዎች',
    certifiedCoursesCount: 'የትምህርት ሞጁሎች',
    accreditedInstitutionsCount: 'የትምህርት ዘርፎች',
    expertInstructorsCount: 'የተረጋገጡ መምህራን',

    signInTitle: 'ወደ ኤዱስፌር ይግቡ',
    signInSubtitle: 'የተማሪ ኮርሶችዎን፣ የመምህር ስቱዲዮዎን ወይም መለያዎን ይክፈቱ',
    signUpTitle: 'አዲስ የተማሪ መለያ ይፍጠሩ',
    signUpSubtitle: 'ዛሬውኑ መማር ይጀምሩ። ከዳሽቦርድዎ ለመምህርነት ማመልከት ይችላሉ።',
    fullNameLabel: 'ሙሉ ስምዎ',
    fullNamePlaceholder: 'ስምዎንና የአባትዎን ስም ያስገቡ',
    emailLabel: 'ኢሜይል አድራሻ',
    emailPlaceholder: 'ምሳሌ: yourname@domain.com',
    passwordLabel: 'የይለፍ ቃል',
    passwordPlaceholder: 'ቢያንስ 8 ፊደላት፣ ቁጥሮችና ምልክቶችን የያዘ',
    roleLabel: 'የመለያ ዓይነት',
    institutionLabel: 'የትኩረት መስክ (አማራጭ)',
    institutionPlaceholder: 'ምሳሌ: ኮምፒውተር ሳይንስ፣ ቢዝነስ...',
    rememberMe: 'መረጃዬን አስታውስ',
    forgotPassword: 'የይለፍ ቃል ረሱ?',
    signInBtn: 'ግባ',
    signUpBtn: 'ነጻ መለያ ፍጠር',
    alreadyHaveAccount: 'መለያ አለዎት?',
    dontHaveAccount: 'አዲስ ተጠቃሚ ነዎት?',
    orContinueWith: 'ወይም በኢሜይል ይቀጥሉ',

    roleStudent: 'ተማሪ (Learner)',
    roleTeacher: 'መምህር / አስተማሪ (Instructor)',
    roleInstitutionAdmin: 'የመድረክ አስተዳዳሪ (Admin)',
    roleIndependent: 'የግል ተማሪ (Independent Learner)',

    footerAccreditation: 'ኤዱስፌር በጥራት የተገመገሙ የመስመር ላይ ኮርሶችን፣ የብቃት ፈተናዎችን፣ የቀጥታ ክፍሎችን እና ደህንነቱ የተጠበቀ PDF ሰርተፊኬቶችን ያቀርባል።',
    footerAboutTitle: 'ኤዱስፌር ገበያ',
    footerAboutDesc: 'ኤዱስፌር (EduSphere) ተማሪዎችንና ባለሙያ መምህራንን በኮርሶች፣ የቀጥታ ቪዲዮ ክፍሎች እና ሰርተፊኬቶች የሚያገናኝ የትምህርት መድረክ ነው።',
    footerQuickLinks: 'ፈጣን ማስፈንጠሪያዎች',
    footerAcademicTitle: 'ጥራትና ደረጃዎች',
    footerSupportTitle: 'የተማሪ ድጋፍ',
    footerPrivacy: 'የመረጃ ደህንነት መመሪያ',
    footerTerms: 'የአገልግሎት ውሎች',
    footerSecurity: 'የስርዓት ደህንነት',
    footerRights: 'መብቱ በህግ የተጠበቀ ነው። ኤዱስፌር የመስመር ላይ የትምህርት ገበያ።',
    footerSystemStatus: 'ሁሉም አገልግሎቶች በጥሩ ሁኔታ እየሰሩ ናቸው',
  },

  // Afaan Oromoo
  om: {
    ministryBadge: 'Gabaa Barnoota Tooyaa EduSphere',
    nationalPortal: 'Sirna Barnoota Dijitaalaa Waloo',
    hotline: 'Deeggarsa: Wiirtuu Gargaarsaa',

    home: 'Fuula Duraa',
    courses: 'Koorsoota',
    institutions: 'Ramaddiiwwan',
    verifyCertificate: 'Ragaa Koo',
    getCertificate: 'Ragaa Koo',
    helpSupport: 'Gargaarsa & Deeggarsa',
    signIn: 'Seeni (Sign In)',
    signUp: 'Galmaa’i (Sign Up)',
    myDashboard: 'Gara Daashboordiitti',
    logout: 'Ba’i',
    welcome: 'Baga nagaan dhuftan',

    heroBadge: 'Gabaa Barnoota Tooyaa Waloo',
    heroTitle: 'Daangaa Malee',
    heroHighlight: 'Baradhaa',
    heroSubtitle: 'Bakka jirtan hundatti koorsoota ogeeyyiin qophaa’an, daree kallattii, qormaata fi waraqaa ragaa PDF buufatamu argadhaa.',
    searchPlaceholder: 'Koorsoota matadureen, ramaddiin yookiin barsiisaan barbaadaa...',
    searchBtn: 'Koorsii Barbaadi',
    schools: 'Manneen Barnootaa Sad. 2ffaa',
    schoolsSub: 'Sadarkaa 2ffaa (Grades 9-12)',
    universities: 'Yunivarsiitota & Kolleejjota',
    universitiesSub: 'Barnoota Olaanaa',
    trainingCenters: 'Koolleejjota Teeknikaa (TVET)',
    trainingSub: 'Ogummaa fi Dandeettii',
    independentLearners: 'Barattoota Dhuunfaa',
    independentSub: 'Of Dandeessanii Baradhaa',
    popularCourses: 'Koorsoota Filatamoo',
    popularCoursesSub: 'Koorsoota qulqullina qaban kan barsiisota muuxannoo qabaniin qophaa’an.',
    viewAll: 'Koorsoota Hunda Ilaalaa',
    activeLearnersCount: 'Barattoota Si’aawaa',
    certifiedCoursesCount: 'Moojuulota Barnootaa',
    accreditedInstitutionsCount: 'Damoota Barnootaa',
    expertInstructorsCount: 'Barsiisota Mirkanaa’an',

    signInTitle: 'Gara EduSphere Seenaa',
    signInSubtitle: 'Koorsoota barataa, istuudiyoo barsiisaa yookiin herrega keessan banaa',
    signUpTitle: 'Herrega Barataa Banadhaa',
    signUpSubtitle: 'Har’a barachuu jalqabaa. Daashboordii irraa barsiisuuf iyyachuu dandeessu.',
    fullNameLabel: 'Maqaa Guutuu',
    fullNamePlaceholder: 'Maqaa keessanii fi kan abbaa galchaa',
    emailLabel: 'Teessoo Imeeyilii',
    emailPlaceholder: 'fakkeenya: maqaa@domain.com',
    passwordLabel: 'Jecha Iccitii',
    passwordPlaceholder: 'Qubee, lakkoofsaa fi mallattoolee',
    roleLabel: 'Gosa Herregaa',
    institutionLabel: 'Dirree Xiyyeeffannoo (Dirqama Miti)',
    institutionPlaceholder: 'fakkeenya: Saayinsii Kompiitaraa, Daldala...',
    rememberMe: 'Na Yaadadhu',
    forgotPassword: 'Jecha iccitii irraanfattee?',
    signInBtn: 'Seeni',
    signUpBtn: 'Herrega Bilisaa Bani',
    alreadyHaveAccount: 'Herrega duraan qabduu?',
    dontHaveAccount: 'EduSphere irratti haaraa?',
    orContinueWith: 'Yookiin imeeyiliin itti fufi',

    roleStudent: 'Barataa (Learner)',
    roleTeacher: 'Barsiisaa (Instructor)',
    roleInstitutionAdmin: 'Bulchaa Gabaa (Admin)',
    roleIndependent: 'Barataa Dhuunfaa',

    footerAccreditation: 'EduSphere koorsoota tooyaa qulqullina qaban, qormaata dandeettii, daree kallattii fi waraqaa ragaa PDF nageenya qabu kenna.',
    footerAboutTitle: 'Gabaa EduSphere',
    footerAboutDesc: 'EduSphere gabaa barnoota tooyaa barattootaa fi barsiisota ogeeyyii koorsoota, daree kallattii fi waraqaa ragaan walqabsiisudha.',
    footerQuickLinks: 'Liinkiiwwan Ariifachiisoo',
    footerAcademicTitle: 'Qulqullina & Ulaagaalee',
    footerSupportTitle: 'Deeggarsa Barattootaa',
    footerPrivacy: 'Iccitii Daataa',
    footerTerms: 'Waliigaltee Tajaajilaa',
    footerSecurity: 'Nageenya Sirnaa',
    footerRights: 'Mirgi qopheessaa seeraan eeggamaadha. Gabaa Barnoota Tooyaa EduSphere.',
    footerSystemStatus: 'Tajaajiloonni hundi sirriitti hojjechaa jiru',
  },

  // Arabic (العربية)
  ar: {
    ministryBadge: 'سوق EduSphere للتعلم عبر الإنترنت',
    nationalPortal: 'منصة تعلم رقمية موحدة',
    hotline: 'الدعم: مركز المساعدة',

    home: 'الرئيسية',
    courses: 'الدورات',
    institutions: 'التصنيفات',
    verifyCertificate: 'شهاداتي',
    getCertificate: 'شهاداتي',
    helpSupport: 'المساعدة والدعم',
    signIn: 'تسجيل الدخول',
    signUp: 'إنشاء حساب',
    myDashboard: 'لوحة التحكم',
    logout: 'تسجيل الخروج',
    welcome: 'مرحباً بك',

    heroBadge: 'سوق موحد للتعلم عبر الإنترنت',
    heroTitle: 'تعلّم بلا',
    heroHighlight: 'حدود',
    heroSubtitle: 'أتقن المهارات المطلوبة من خلال دورات يقدمها خبراء، وتقييمات تفاعلية، وفصول مباشرة، وشهادات PDF قابلة للتنزيل من أي مكان.',
    searchPlaceholder: 'ابحث عن الدورات حسب العنوان أو الموضوع أو التصنيف أو المدرب...',
    searchBtn: 'بحث في الدورات',
    schools: 'المدارس الثانوية',
    schoolsSub: 'التعليم الثانوي (Grades 9-12)',
    universities: 'الجامعات والكليات',
    universitiesSub: 'التعليم العالي والدراسات العليا',
    trainingCenters: 'المعاهد المهنية والتقنية',
    trainingSub: 'تطوير الكفاءات والمهارات',
    independentLearners: 'المتعلمون المستقلون',
    independentSub: 'مسارات تعليمية ذاتية الوتيرة',
    popularCourses: 'أبرز الدورات في السوق',
    popularCoursesSub: 'دورات خضعت لمراجعة الجودة يقدمها مدربون ذوو خبرة وتخصص.',
    viewAll: 'تصفح جميع الدورات',
    activeLearnersCount: 'متعلم نشط',
    certifiedCoursesCount: 'وحدة تعليمية',
    accreditedInstitutionsCount: 'مسار تخصصي',
    expertInstructorsCount: 'مدرب معتمد',

    signInTitle: 'تسجيل الدخول إلى EduSphere',
    signInSubtitle: 'ادخل إلى دوراتك أو استوديو التدريب أو مساحة عملك',
    signUpTitle: 'إنشاء حساب متعلم',
    signUpSubtitle: 'ابدأ التعلم اليوم. يمكنك التقدم لتصبح مدرباً من لوحة التحكم.',
    fullNameLabel: 'الاسم الكامل',
    fullNamePlaceholder: 'أدخل اسمك الكامل',
    emailLabel: 'البريد الإلكتروني',
    emailPlaceholder: 'name@domain.com',
    passwordLabel: 'كلمة المرور الآمنة',
    passwordPlaceholder: '8 خانات على الأقل تحتوي أرقاماً ورموزاً',
    roleLabel: 'نوع الحساب',
    institutionLabel: 'مجال الاهتمام (اختياري)',
    institutionPlaceholder: 'مثال: علوم الحاسوب، الأعمال، الهندسة...',
    rememberMe: 'تذكر بياناتي',
    forgotPassword: 'نسيت كلمة المرور؟',
    signInBtn: 'دخول الحساب',
    signUpBtn: 'إنشاء حساب مجاني',
    alreadyHaveAccount: 'هل لديك حساب بالفعل؟',
    dontHaveAccount: 'جديد على EduSphere؟',
    orContinueWith: 'أو المتابعة بالبريد الإلكتروني',

    roleStudent: 'متعلم (Learner)',
    roleTeacher: 'مدرب (Instructor)',
    roleInstitutionAdmin: 'مدير السوق (Admin)',
    roleIndependent: 'متعلم مستقل',

    footerAccreditation: 'يقدم EduSphere دورات إلكترونية عالية الجودة واختبارات كفاءة وفصولاً مباشرة وشهادات PDF موثوقة قابلة للتنزيل.',
    footerAboutTitle: 'سوق EduSphere',
    footerAboutDesc: 'منصة EduSphere هي سوق موحد للتعلم عبر الإنترنت يربط المتعلمين المستقلين والمدربين الخبراء عبر دورات تفاعلية وشهادات رقمية.',
    footerQuickLinks: 'روابط سريعة',
    footerAcademicTitle: 'الجودة والمعايير',
    footerSupportTitle: 'دعم المتعلمين',
    footerPrivacy: 'سياسة الخصوصية وحماية البيانات',
    footerTerms: 'شروط الاستخدام',
    footerSecurity: 'الأمان والنزاهة',
    footerRights: 'جميع الحقوق محفوظة لسوق EduSphere للتعلم عبر الإنترنت © 2026',
    footerSystemStatus: 'جميع خدمات المنصة تعمل بكفاءة',
  },

  // French (Français)
  fr: {
    ministryBadge: 'Place de Marché EduSphere',
    nationalPortal: 'Plateforme Unifiée d\'Apprentissage en Ligne',
    hotline: 'Support : Centre d\'Aide',

    home: 'Accueil',
    courses: 'Cours',
    institutions: 'Catégories',
    verifyCertificate: 'Mes Certificats',
    getCertificate: 'Mes Certificats',
    helpSupport: 'Aide & Support',
    signIn: 'Connexion',
    signUp: 'Créer un Compte',
    myDashboard: 'Tableau de Bord',
    logout: 'Déconnexion',
    welcome: 'Bienvenue',

    heroBadge: 'Place de Marché d\'Apprentissage en Ligne',
    heroTitle: 'Apprenez Sans',
    heroHighlight: 'Limites',
    heroSubtitle: 'Développez des compétences clés grâce à des cours dirigés par des experts, des évaluations interactives, des classes en direct et des certificats PDF téléchargeables.',
    searchPlaceholder: 'Rechercher un cours par titre, sujet, catégorie ou formateur...',
    searchBtn: 'Rechercher',
    schools: 'Lycées & Écoles Secondaires',
    schoolsSub: 'Enseignement Secondaire',
    universities: 'Universités & Grandes Écoles',
    universitiesSub: 'Enseignement Supérieur',
    trainingCenters: 'Instituts Techniques (TVET)',
    trainingSub: 'Formations Professionnelles',
    independentLearners: 'Apprenants Indépendants',
    independentSub: 'Formation Continue Autonome',
    popularCourses: 'Cours à la Une',
    popularCoursesSub: 'Des programmes vérifiés conçus par des formateurs expérimentés.',
    viewAll: 'Voir Tous les Cours',
    activeLearnersCount: 'Apprenants Actifs',
    certifiedCoursesCount: 'Modules de Cours',
    accreditedInstitutionsCount: 'Parcours Thématiques',
    expertInstructorsCount: 'Formateurs Vérifiés',

    signInTitle: 'Connexion à EduSphere',
    signInSubtitle: 'Accédez à vos cours, votre studio formateur ou votre espace de travail',
    signUpTitle: 'Créer Votre Compte Apprenant',
    signUpSubtitle: 'Commencez à apprendre dès aujourd\'hui. Demandez le statut formateur depuis votre tableau de bord.',
    fullNameLabel: 'Nom Complet',
    fullNamePlaceholder: 'Entrez votre nom complet',
    emailLabel: 'Adresse E-mail',
    emailPlaceholder: 'nom@domaine.com',
    passwordLabel: 'Mot de Passe Sécurisé',
    passwordPlaceholder: '8 caractères minimum (chiffres & symboles)',
    roleLabel: 'Type de Compte',
    institutionLabel: 'Domaine d\'Intérêt (Optionnel)',
    institutionPlaceholder: 'ex. Informatique, Gestion, Ingénierie...',
    rememberMe: 'Rester connecté',
    forgotPassword: 'Mot de passe oublié ?',
    signInBtn: 'Se Connecter',
    signUpBtn: 'Créer un Compte Gratuit',
    alreadyHaveAccount: 'Vous avez déjà un compte ?',
    dontHaveAccount: 'Nouveau sur EduSphere ?',
    orContinueWith: 'Ou continuez par e-mail',

    roleStudent: 'Apprenant',
    roleTeacher: 'Formateur',
    roleInstitutionAdmin: 'Administrateur Plateforme',
    roleIndependent: 'Apprenant Indépendant',

    footerAccreditation: 'EduSphere propose des cours en ligne évalués, des examens de validation, des classes en direct et des certificats PDF téléchargeables sécurisés.',
    footerAboutTitle: 'Place de Marché EduSphere',
    footerAboutDesc: 'EduSphere est une plateforme d\'apprentissage en ligne unifiée reliant apprenants indépendants et formateurs experts grâce à des cours interactifs et des certificats numériques.',
    footerQuickLinks: 'Accès Rapides',
    footerAcademicTitle: 'Qualité & Normes',
    footerSupportTitle: 'Support Apprenants',
    footerPrivacy: 'Confidentialité & Données',
    footerTerms: 'Conditions Générales',
    footerSecurity: 'Intégrité & Sécurité',
    footerRights: 'Tous droits réservés. Place de Marché EduSphere © 2026',
    footerSystemStatus: 'Tous les services de la plateforme sont opérationnels',
  },
};
