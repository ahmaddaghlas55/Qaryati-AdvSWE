# مصفوفة متطلبات Qaryati النهائية

المصدر هو الملف الرسمي `Qaryati  - 2026 Fall.pdf`، الصفحات 1–6. الموعد المطبوع 1 ديسمبر 2026. نقطة البداية `bff59a5`. راجع [أدلة التحقق](final-validation.md) لأوامر التشغيل والنتائج. عوملت المشكلات المكتشفة لاحقاً كأدلة جديدة على حالة اللقطة الأساسية.

`COMPLETE` قدرة تقنية تثبتها الأدلة المحلية. `PARTIALLY COMPLETE` قدرة جزئية أو شرط تقنية لم يتحقق. `NOT APPLICABLE` بند اختياري مستبعد من المقام، مع أن تخزين الارتفاع والمساحة مدعوم. قرار اعتماد الأداة من الفريق موثق، وقد يتطلب القبول الأكاديمي تأكيد المدرس.

- A: Architecture, Modularity & API Design
- G: Software Engineering Process & Version Control
- D: Database & Data Modeling
- Q: Correctness & Security & Quality
- E: External API Integrations
- P: Performance & Operational Quality
- W: Documentation & Engineering Decisions

| ID والفئة | صفحة المواصفة | المتطلب ومعيار القبول | النوع | البدء | النهائي | التنفيذ والوثائق | دليل التحقق | العمل المتبقي |
|---|---|---|---|---|---|---|---|---|
| A01 (25%) | 3–4 | حدود وحدات ومسؤوليات واضحة | إلزامي | COMPLETE | COMPLETE | src/container.ts؛ docs/architecture.md | unit / HTTP | — |
| A02 (25%) | 4 | فصل منطق المجال عن HTTP وPrisma | إلزامي | COMPLETE | COMPLETE | src/modules/*/*.service.ts؛ Repository interfaces | unit | — |
| A03 (25%) | 3–4 | اتجاه تبعيات واضح وموثق | إلزامي | COMPLETE | COMPLETE | src/shared؛ docs/architecture.md | typecheck / lint | — |
| A04 (25%) | 4 | تقليل تكرار القواعد والإعداد الثابت والاقتران | إلزامي | PARTIALLY COMPLETE | COMPLETE | src/shared/auth/auth-actor.ts؛ auth routes؛ config | Auth unit / HTTP | — |
| A05 (25%) | 3 | DTOs وتحويل أنواع persistence | إلزامي | COMPLETE | COMPLETE | Prisma repositories؛ docs/architecture.md | public-api / unit | — |
| A06 (25%) | 5 | مسارات REST لموارد واضحة | إلزامي | COMPLETE | COMPLETE | src/app.ts؛ docs/api/openapi.yaml | public-api / domain-read | — |
| A07 (25%) | 5 | HTTP methods وstatus codes مناسبة | إلزامي | COMPLETE | COMPLETE | controllers؛ docs/api/openapi.yaml | HTTP / PostgreSQL | — |
| A08 (25%) | 1،5 | Pagination للقوائم | إلزامي | COMPLETE | COMPLETE | villages / sources / population / heritage | public-api / domain-read | — |
| A09 (25%) | 1،5 | Filtering للقوائم | إلزامي | COMPLETE | COMPLETE | villages.schemas.ts؛ sources.schemas.ts | public-api | — |
| A10 (25%) | 1،5 | Sorting للقوائم | إلزامي | COMPLETE | COMPLETE | villages.prisma-repository.ts؛ governorates؛ sources | public-api | — |
| A11 (25%) | 3،5 | Structured errors موحدة | إلزامي | COMPLETE | COMPLETE | src/shared/http/error-handler.ts؛ OpenAPI | HTTP / production smoke | — |
| A12 (25%) | 3،5 | Versioning وتناسق الأسماء | إلزامي | COMPLETE | COMPLETE | src/app.ts؛ OpenAPI | HTTP | — |
| A13 (25%) | 1 | البحث في القرى | إلزامي | COMPLETE | COMPLETE | villages.prisma-repository.ts؛ villages.k6.js | public-api | — |
| A14 (25%) | 2 | استرجاع التاريخ السكاني للقرية | إلزامي | PARTIALLY COMPLETE | COMPLETE | population.routes.ts؛ population.prisma-repository.ts | domain-read؛ linked lineage / سجل قرية موروث عبر سلسلة مراجعات | — |
| A15 (25%) | 3–4 | اختيار architecture وتبرير البدائل | إلزامي | COMPLETE | COMPLETE | docs/adr/0002-modular-monolith.md؛ docs/architecture.md | مراجعة التصميم | — |
| A16 (25%) | 1–3 | Backend API ومرافق معلوماتية ضمن النطاق | إلزامي | COMPLETE | COMPLETE | README؛ src/app.ts | domain-read | — |
| G01 (15%) | 4 | مشاركة كل عضو عبر Git قابل للتتبع | إلزامي | COMPLETE | COMPLETE | Git authors؛ tasks/ | فحص Git | — |
| G02 (15%) | 4 | Feature branches | إلزامي | COMPLETE | COMPLETE | Git refs | فحص Git | — |
| G03 (15%) | 4 | Pull Requests للدمج | إلزامي | COMPLETE | COMPLETE | Git history؛ docs/team-decisions.md | فحص Git وGitHub السابق | — |
| G04 (15%) | 4 | رسائل commits مركزة وواضحة | إلزامي | COMPLETE | COMPLETE | Git history | فحص history | — |
| G05 (15%) | 4 | سياق وقرارات واختبارات في PRs | إلزامي | COMPLETE | COMPLETE | PR #31–33؛ PR template | مراجعة PR السابقة | — |
| G06 (15%) | 4 | نظافة المستودع وحماية المعلومات الحساسة | إلزامي | PARTIALLY COMPLETE | COMPLETE | .gitignore؛ .dockerignore؛ CI fixtures | Gitleaks + log smoke | — |
| D01 (15%) | 1 | هوية منظّمة للقرية | إلزامي | COMPLETE | COMPLETE | prisma/schema.prisma؛ Village | public-api | — |
| D02 (15%) | 1 | الاسم الحالي أو الشائع | إلزامي | COMPLETE | COMPLETE | VillageName؛ villages.prisma-repository.ts | public-api؛ linked lineage | — |
| D03 (15%) | 1 | تمثيل إنجليزي عند توفره | إلزامي | COMPLETE | COMPLETE | VillageName.language؛ village DTOs | public-api | — |
| D04 (15%) | 1 | هجاءات بديلة وtransliterations وأسماء سابقة | إلزامي | COMPLETE | COMPLETE | VillageName؛ villages.names.prisma-repository.ts | public-api | — |
| D05 (15%) | 1 | معنى الاسم أو أصله | إلزامي | COMPLETE | COMPLETE | VillageName.meaningOrOrigin | public-api | — |
| D06 (15%) | 1–2 | الارتباط بالمحافظة | إلزامي | COMPLETE | COMPLETE | Governorate؛ routes | public-api | — |
| D07 (15%) | 1 | البلدية أو العلاقة الإدارية المحلية | إلزامي | COMPLETE | COMPLETE | Village.municipality | domain-read | — |
| D08 (15%) | 2 | تخزين الإحداثيات | إلزامي | COMPLETE | COMPLETE | VillageLocation | domain-read / review-audit | — |
| D09 (15%) | 2 | وصف جغرافي منظم | إلزامي | COMPLETE | COMPLETE | VillageLocation.description | domain-read | — |
| D10 (15%) | 2 | أماكن قريبة وعلاقات جغرافية | إلزامي | COMPLETE | COMPLETE | GeographicRelation | domain-read | — |
| D11 (15%) | 2 | الارتفاع عند توفر بيانات موثوقة | اختياري | NOT APPLICABLE | NOT APPLICABLE | Village.elevationM | public-api | — |
| D12 (15%) | 2 | مساحة الأراضي عند توفر بيانات موثوقة | اختياري | NOT APPLICABLE | NOT APPLICABLE | Village.areaKm2 | public-api | — |
| D13 (15%) | 2 | سلسلة سجلات للسكان | إلزامي | COMPLETE | COMPLETE | PopulationRecord | domain-read | — |
| D14 (15%) | 2 | عدد السكان | إلزامي | COMPLETE | COMPLETE | PopulationRecord.value | domain-read | — |
| D15 (15%) | 2 | سنة أو تاريخ مرجعي | إلزامي | COMPLETE | COMPLETE | PopulationRecord.referenceDate | domain-read / unit | — |
| D16 (15%) | 2 | النبذة التاريخية | إلزامي | COMPLETE | COMPLETE | Village.overview | domain-read | — |
| D17 (15%) | 2 | الأحداث والتسلسل التاريخي | إلزامي | PARTIALLY COMPLETE | COMPLETE | HistoricalEvent؛ history repository | domain-read؛ linked lineage / سجل قرية موروث عبر سلسلة مراجعات | — |
| D18 (15%) | 2 | مواقع التراث والمعالم | إلزامي | COMPLETE | COMPLETE | Landmark | domain-read | — |
| D19 (15%) | 2 | الثقافة والتراث المحلي | إلزامي | COMPLETE | COMPLETE | CulturalItem | domain-read | — |
| D20 (15%) | 2 | الزراعة والاقتصاد المحلي | إلزامي | COMPLETE | COMPLETE | EconomicActivity | domain-read | — |
| D21 (15%) | 2 | المرافق العامة | إلزامي | COMPLETE | COMPLETE | Facility | domain-read | — |
| D22 (15%) | 2–3 | المصادر لسجلات السكان والحقائق التاريخية | إلزامي | COMPLETE | COMPLETE | Source؛ relation FKs؛ sources.routes.ts | domain-read / public-api | — |
| D23 (15%) | 3 | سياسة التعارض والنقص دون الكتابة الصامتة فوق التاريخ | إلزامي | PARTIALLY COMPLETE | COMPLETE | submissions.prisma-repository.ts؛ docs/domain-workflows.md | unit / PostgreSQL | — |
| D24 (15%) | 3 | قاعدة علائقية | إلزامي | COMPLETE | COMPLETE | PostgreSQL؛ prisma/schema.prisma | سبع migrations جديدة على قاعدة مؤقتة | — |
| D25 (15%) | 3 | ORM | إلزامي | COMPLETE | COMPLETE | Prisma adapters | prisma generate / validate | — |
| D26 (15%) | 3 | Native SQL لحالات مختارة | إلزامي | COMPLETE | COMPLETE | villages.prisma-repository.ts؛ population report | public-api / domain-read | — |
| D27 (15%) | 3 | فهارس مناسبة للاستعلامات | إلزامي | COMPLETE | COMPLETE | prisma/migrations؛ docs/database.md | plans Phase 3 / review-audit | — |
| D28 (15%) | 3 | معاملات واتساق العمليات المتعددة | إلزامي | PARTIALLY COMPLETE | COMPLETE | UnitOfWork؛ auth / verification repositories | auth-persistence / review-audit / اختبارات سباق المراجعة والتراجع | — |
| Q01 (10%) | 3 | مصادقة فعلية | إلزامي | COMPLETE | COMPLETE | auth.service.ts؛ auth.routes.ts | HTTP / auth-persistence / Compose | — |
| Q02 (10%) | 4 | معالجة آمنة لكلمات المرور | إلزامي | COMPLETE | COMPLETE | auth.crypto.ts؛ bcrypt | auth.crypto.spec.ts / Compose | — |
| Q03 (10%) | 4 | عمر التوكن ودورة الجلسة | إلزامي | COMPLETE | COMPLETE | config/token-ttl.ts؛ auth.prisma-repository.ts | unit / auth-persistence | — |
| Q04 (10%) | 3 | Authorization قابلة لإعادة الاستخدام | إلزامي | COMPLETE | COMPLETE | shared/auth؛ Bearer middleware | HTTP / unit | — |
| Q05 (10%) | 3 | تعريف صلاحيات الإنشاء والتعديل والتحقق والإزالة | إلزامي | COMPLETE | COMPLETE | docs/team-decisions.md؛ docs/auth-security.md | authorization policies | — |
| Q06 (10%) | 3 | إنفاذ صلاحيات الإنشاء والتعديل | إلزامي | COMPLETE | COMPLETE | submissions.service.ts | HTTP / lifecycle / benchmark | — |
| Q07 (10%) | 3 | إنفاذ التحقق والمراجعة | إلزامي | COMPLETE | COMPLETE | verification.service.ts؛ review routes | lifecycle / review-audit | — |
| Q08 (10%) | 3 | الإزالة والاستعادة بحسب الدور | إلزامي | COMPLETE | COMPLETE | submissions.routes.ts؛ submissions.service.ts | lifecycle / HTTP | — |
| Q09 (10%) | 3 | Audit للمهم مع الفاعل والوقت | إلزامي | COMPLETE | COMPLETE | AuditLog؛ DB triggers؛ mutations | review-audit / reconciliation | — |
| Q10 (10%) | 4 | CORS مضبوط | إلزامي | COMPLETE | COMPLETE | env.ts؛ src/app.ts | Compose / auth.security.spec.ts | — |
| Q11 (10%) | 4 | Inbound Rate Limiting | إلزامي | COMPLETE | COMPLETE | security.middleware.ts؛ auth.routes.ts | Compose / auth.security.spec.ts | — |
| Q12 (10%) | 4 | إدارة الأسرار وإعداد تشغيلي آمن | إلزامي | PARTIALLY COMPLETE | COMPLETE | config؛ logger؛ Docker Compose | Compose happy / negative | — |
| Q13 (10%) | 2،5 | التحقق من المدخلات واتساق سجلات السكان | إلزامي | PARTIALLY COMPLETE | COMPLETE | schemas؛ submissions.service.ts؛ conflict guards | domain / HTTP / unit | — |
| Q14 (10%) | 4 | فصل unit وintegration | إلزامي | COMPLETE | COMPLETE | jasmine configs؛ CI workflow | Unit and integration runs | — |
| Q15 (10%) | 4 | استراتيجية بيانات الاختبار | إلزامي | COMPLETE | COMPLETE | test/integration/fixtures.ts؛ load dataset | post-test counts | — |
| Q16 (10%) | 4 | Mocking وfakes ملائمة | إلزامي | COMPLETE | COMPLETE | unit specs؛ fake repositories / clock | unit | — |
| Q17 (10%) | 4 | Unit وHTTP للوظائف | إلزامي | COMPLETE | COMPLETE | src/**/*.spec.ts | CI-equivalent unit / HTTP | — |
| Q18 (10%) | 4 | PostgreSQL integration معزولة | إلزامي | PARTIALLY COMPLETE | COMPLETE | auth-persistence؛ review-audit؛ domain-read | الجولات المتكررة | — |
| E01 (5%) | 2 | مزود خارجي يثري معلومات القرية | إلزامي | COMPLETE | COMPLETE | Nominatim؛ geocoding routes | provider / service unit | — |
| E02 (5%) | 2 | عدم الانهيار عند Timeout أو تعطل المزود | إلزامي | COMPLETE | COMPLETE | Nominatim adapter | mocked timeout / failure | — |
| E03 (5%) | 2 | Retry موثق أو سبب الامتناع عنه | إلزامي | COMPLETE | COMPLETE | ADR-0008؛ provider | mocked no-retry | — |
| E04 (5%) | 2 | احترام حدود المزود | إلزامي | COMPLETE | COMPLETE | provider throttle | unit scheduling | — |
| E05 (5%) | 2 | Caching مناسب للتكامل | إلزامي | COMPLETE | COMPLETE | Nominatim TTL cache | unit cache hits / misses | — |
| E06 (5%) | 2 | عزل المزود خلف abstraction | إلزامي | COMPLETE | COMPLETE | geocoding-provider.ts | provider / service unit | — |
| P01 (20%) | 3 | Docker للتطبيق والبنية التحتية | إلزامي | COMPLETE | COMPLETE | Dockerfile؛ docker-compose.yml | production-like Compose | — |
| P02 (20%) | 4 | فصل إعداد dev/test والتشغيل | إلزامي | COMPLETE | COMPLETE | src/config؛ test/integration/database.ts | Compose / env tests | — |
| P03 (20%) | 5 | التقييم باستخدام k6 | إلزامي | COMPLETE | COMPLETE | test/load/run-experiment.cjs | Phase 3 + final completion | — |
| P04 (20%) | 5 | Read-heavy workload للبحث والقائمة والتفاصيل | إلزامي | COMPLETE | COMPLETE | test/load/villages.k6.js؛ البحث الموروث وتحسين SQL | Phase 3؛ search-closure-comparison.json | اجتازت جولات الإغلاق 14–16 حد البحث المحلي؛ p95 هو 110.96 و91.03 و97.56 ms. |
| P05 (20%) | 5 | Authenticated create/update workload | إلزامي | PARTIALLY COMPLETE | COMPLETE | test/load/submissions.k6.js؛ updates.k6.js | runtime / DB reconciliation | — |
| P06 (20%) | 5 | متوسط الاستجابة | إلزامي | COMPLETE | COMPLETE | summary.js؛ docs/performance.md | runtime JSON | — |
| P07 (20%) | 5 | p95 | إلزامي | COMPLETE | COMPLETE | summary.js؛ docs/performance.md | runtime JSON | — |
| P08 (20%) | 5 | Throughput | إلزامي | COMPLETE | COMPLETE | summary.js؛ docs/performance.md | runtime JSON | — |
| P09 (20%) | 5 | Error rate | إلزامي | COMPLETE | COMPLETE | summary.js؛ reporting probe | k6 exit / metrics | — |
| P10 (20%) | 5 | تحديد الاختناق وأسبابه المحتملة | إلزامي | COMPLETE | COMPLETE | profile.cjs؛ docs/performance.md | EXPLAIN / pg_stat_statements | — |
| P11 (20%) | 5 | تحسين واحد قائم على القياس | إلزامي | COMPLETE | COMPLETE | Village SQL CTE؛ 8ebcbe9 | Phase 3 / public-api | — |
| P12 (20%) | 5 | قبل/بعد وتفسير النتائج | إلزامي | COMPLETE | COMPLETE | Phase 3 comparison.json | ثلاث جولات لكل نسخة | — |
| P13 (20%) | 4 | استراتيجية caching وما يستثنى منها | إلزامي | COMPLETE | COMPLETE | ADR-0006؛ Nominatim | unit / مراجعة التصميم | — |
| P14 (20%) | 4 | Logging منظّم | إلزامي | COMPLETE | COMPLETE | src/shared/logging/logger.ts؛ src/app.ts | Compose | — |
| P15 (20%) | 4 | Log levels قابلة للتعديل | إلزامي | COMPLETE | COMPLETE | env.ts؛ logger.ts | env / Compose | — |
| P16 (20%) | 4 | Request correlation | إلزامي | COMPLETE | COMPLETE | request-id.middleware.ts؛ logger.ts | Compose | — |
| P17 (20%) | 4 | حماية البيانات الحساسة في logs | إلزامي | COMPLETE | COMPLETE | request serializer؛ JSON error handling | Compose sentinel | — |
| W01 (10%) | 5 | نظرة عامة ونطاق النظام | إلزامي | COMPLETE | COMPLETE | README.md | مراجعة الوثائق | — |
| W02 (10%) | 5 | Architecture diagram والحدود | إلزامي | COMPLETE | COMPLETE | docs/architecture.md | مراجعة الوثائق | — |
| W03 (10%) | 5 | ERD | إلزامي | COMPLETE | COMPLETE | docs/database.md | مطابقة Prisma | — |
| W04 (10%) | 5 | تفسير قرارات نمذجة البيانات | إلزامي | COMPLETE | COMPLETE | docs/database.md؛ ADRs | مراجعة SQL | — |
| W05 (10%) | 5 | REST design conventions | إلزامي | COMPLETE | COMPLETE | docs/api/current-public-api.md؛ OpenAPI | contract review | — |
| W06 (10%) | 5 | Error model موثّق | إلزامي | COMPLETE | COMPLETE | OpenAPI ErrorResponse | HTTP / Redocly | — |
| W07 (10%) | 5 | Auth وAuthorization والأمن | إلزامي | COMPLETE | COMPLETE | docs/auth-security.md | مراجعة مع التطبيق | — |
| W08 (10%) | 5 | تصميم التكامل الخارجي | إلزامي | COMPLETE | COMPLETE | ADR-0008؛ docs/nominatim-smoke.md | provider unit | — |
| W09 (10%) | 5 | تقرير الأداء والتحسين وإعادة الاختبار | إلزامي | COMPLETE | COMPLETE | docs/performance.md | artifacts | — |
| W10 (10%) | 5 | تعليمات deployment/configuration | إلزامي | COMPLETE | COMPLETE | README؛ Compose smoke | تشغيل Compose | — |
| W11 (10%) | 6 | ثلاثة ADRs على الأقل | إلزامي | COMPLETE | COMPLETE | docs/adr/ | مراجعة الوثائق | — |
| W12 (10%) | 1،3،6 | تبرير قرارات trade-offs | إلزامي | COMPLETE | COMPLETE | ADRs؛ docs/team-decisions.md | مراجعة الوثائق | — |
| W13 (10%) | 5 | توثيق API-Dog أو بديل متفق عليه | إلزامي | COMPLETE | COMPLETE | docs/api/openapi.yaml؛ القرار #33 | Redocly؛ اعتماد المدرس غير مثبت | القبول الأكاديمي لـ OpenAPI قرار خارجي؛ الفريق اختاره تقنياً. |
| W14 (10%) | 5 | أوصاف endpoints | إلزامي | COMPLETE | COMPLETE | OpenAPI paths | Redocly / HTTP | — |
| W15 (10%) | 5 | توثيق Authentication flow | إلزامي | COMPLETE | COMPLETE | docs/auth-security.md؛ OpenAPI auth paths | Auth integration | — |
| W16 (10%) | 5 | Request/response schemas | إلزامي | COMPLETE | COMPLETE | OpenAPI؛ submission update schemas | Redocly / API validation / PATCH وHTTP 409 | — |

الاكتمال التقني بحسب نص المواصفة 105/105. التحقق المحلي النهائي 105/105 و100% موزونة بعد اجتياز بوابة p95 للبحث في ثلاث جولات. القبول الأكاديمي وCI البعيد خارج المقامين.
