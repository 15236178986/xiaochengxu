(function () {
  "use strict";

  const DATA = window.QINGBAN_DEMO_DATA;
  const TODAY = DATA.today || "2026-12-29";

  const POOL_NAMES = {
    real: "真实数据",
    demo: "演示数据",
    anomaly: "待处理异常",
    archived: "已归档"
  };

  const PKG_STATUS_LABEL = {
    active: "使用中",
    pending_close: "待结单",
    closed: "已结单",
    frozen: "已冻结"
  };

  const state = {
    role: "admin", // admin | teacher | student
    dataMode: "demo", // demo | real — ACTUALLY filters all views!
    isoDismissed: false,
    subnav: {
      admin: "overview", // overview | accounts | teachers | students | data
      teacher: "workbench", // workbench | receipts | students | profile
      student: "book" // book | courses | replays | complaint
    },
    // Admin navigation state
    accountFilter: "all", // all | teacher | student | disabled
    accountSearch: "",
    selectedAccountId: null,
    teacherTab: "active", // active | pending
    selectedTeacherId: null,
    teacherCourseTab: "regular", // regular | trial
    selectedStudentId: null,
    // Admin Data Governance state
    dataMainTab: "pools", // pools | logs | ops
    dataPool: "anomaly", // real | demo | anomaly | archived
    dataCollectionFilter: "全部",
    dataSearch: "",
    logModuleFilter: "全部",
    logModeFilter: "全部",
    logSearch: "",
    exportFormat: "csv", // csv | json
    // Undo stack (for reversible toast + audit log undo)
    undoMap: {},
    lastUndoId: null,
    // Teacher receipt form selection
    selectedReceiptBookingId: null,
    // Teacher sub-tab
    teacherStudentsTab: "list", // list | requests
    teacherProfileEditing: false,
    // Student perspective switcher (for testing 3 gate states)
    selectedStudentPerspectiveId: null,
    // Student receipt confirmation choice map
    receiptConfirmChoice: {},
    // Student filters
    studentSubjectFilter: "全部",
    // Modal state
    modal: null
  };

  /* ---------------- HELPERS ---------------- */
  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nowTimeStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${TODAY} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function addDays(baseStr, days) {
    const d = new Date(baseStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  }

  // Dual-mode scoped getters
  function modeAccounts() { return DATA.accounts.filter((a) => a.dataMode === state.dataMode); }
  function modeTeachers() { return DATA.teachers.filter((t) => t.dataMode === state.dataMode); }
  function modeStudents() { return DATA.students.filter((s) => s.dataMode === state.dataMode); }
  function modeBookings() { return DATA.bookings.filter((b) => b.dataMode === state.dataMode); }
  function modeComplaints() { return DATA.complaints.filter((c) => c.dataMode === state.dataMode); }
  function modeInvites() { return DATA.invites.filter((i) => i.dataMode === state.dataMode); }
  function modeCompRequests() { return (DATA.compRequests || []).filter((r) => r.dataMode === state.dataMode); }
  function modeBookingRequests() { return (DATA.bookingRequests || []).filter((r) => r.dataMode === state.dataMode); }

  function pendingCompReqCount() {
    return modeCompRequests().filter((r) => r.status === "pending").length;
  }

  function pendingBookingReqCount() {
    const t = currentTeacher();
    if (!t) return 0;
    return modeBookingRequests().filter((r) => r.teacherId === t.id && r.status === "pending").length;
  }

  function pendingReceiptConfirmCount() {
    const s = currentStudent();
    if (!s) return 0;
    return modeBookings().filter((b) => b.studentId === s.id && b.status === "completed_replay" && (b.studentConfirmStatus || "pending") === "pending").length;
  }

  function pendingAdminReceiptsCount() {
    return modeBookings().filter((b) => b.status === "pending_receipt").length;
  }

  function studentCreditSummary(s) {
    if (!s) return { trial: 0, comp: 0, regular: 0, canBookRegular: false, gateReason: "" };
    const trial = (s.packages || []).reduce((a, p) => a + (p.trialCredits || 0), 0);
    const comp = (s.packages || []).reduce((a, p) => a + (p.compCredits || 0), 0);
    const regular = (s.packages || []).reduce((a, p) => a + (p.regularCredits || 0), 0);
    const converted = Boolean(s.converted);
    const canBookRegular = converted && regular > 0;
    let gateReason = "";
    if (!converted) {
      gateReason = "当前为试课阶段，正式开通正课后即可预约";
    } else if (regular <= 0) {
      gateReason = "已转化成功，等待教务发放正课额度";
    }
    return { trial, comp, regular, converted, canBookRegular, gateReason };
  }

  function teacherAvatarInner(t) {
    if (t && t.avatarUrl) {
      return `<img class="avatar-img" src="${esc(t.avatarUrl)}" alt="${esc(t.name)}" />`;
    }
    return esc(t && t.name ? t.name.slice(0, 1) : "师");
  }

  function currentTeacher() {
    const list = modeTeachers().filter((t) => t.status === "active");
    const preferred = state.dataMode === "real" ? DATA.currentRealTeacherId : DATA.currentTeacherId;
    return list.find((t) => t.id === preferred) || list[0] || modeTeachers()[0] || null;
  }

  function currentStudent() {
    const list = modeStudents();
    if (state.selectedStudentPerspectiveId) {
      const picked = list.find((s) => s.id === state.selectedStudentPerspectiveId);
      if (picked) return picked;
    }
    const preferred = state.dataMode === "real" ? DATA.currentRealStudentId : DATA.currentStudentId;
    return list.find((s) => s.id === preferred) || list[0] || null;
  }

  function getTeacher(id) { return DATA.teachers.find((t) => t.id === id); }
  function getStudent(id) { return DATA.students.find((s) => s.id === id); }
  function getAccount(id) { return DATA.accounts.find((a) => a.id === id); }
  function getBooking(id) { return DATA.bookings.find((b) => b.id === id); }
  function getDataRecord(id) { return DATA.dataRecords.find((r) => r.id === id); }

  function findPackage(studentId, packageId) {
    const s = getStudent(studentId);
    if (!s) return null;
    const pkg = s.packages.find((p) => p.packageId === packageId);
    return pkg ? { student: s, pkg } : null;
  }

  function pendingTeacherCount() {
    return modeTeachers().filter((t) => t.status === "pending").length;
  }

  function pendingReceiptCount() {
    const t = currentTeacher();
    if (!t) return 0;
    return modeBookings().filter((b) => b.status === "pending_receipt" && b.teacherId === t.id).length;
  }

  function anomalyCount() {
    return DATA.dataRecords.filter((r) => r.pool === "anomaly").length;
  }

  function openComplaintCount() {
    return modeComplaints().filter((c) => c.status !== "已办结").length;
  }

  function registerUndo(undoFn, label) {
    const undoId = uid("undo");
    state.undoMap[undoId] = { fn: undoFn, label: label || "撤销", used: false };
    state.lastUndoId = undoId;
    return undoId;
  }

  function runUndo(undoId) {
    const entry = state.undoMap[undoId];
    if (!entry || entry.used) {
      showToast("该操作已撤销或无法再次撤销");
      return;
    }
    entry.used = true;
    entry.fn();
    render();
  }

  function addAuditLog({ module, dataMode, target, action, beforeVal, afterVal, detail, operator, undoId }) {
    const id = uid("log");
    DATA.operationLogs.unshift({
      id,
      time: nowTimeStr(),
      operator: operator || (state.role === "admin" ? (state.dataMode === "real" ? "青伴主管理员" : "陈思远") : state.role === "teacher" ? (currentTeacher()?.name || "老师") : (currentStudent()?.name || "学生")),
      module,
      dataMode: dataMode || state.dataMode,
      target,
      action,
      beforeVal: beforeVal || "无",
      afterVal: afterVal || "已更新",
      detail: detail || "",
      undoId: undoId || null
    });
    return id;
  }

  function syncLinkedEntityMode(refId, nextPool) {
    if (nextPool !== "real" && nextPool !== "demo") return;
    const acc = DATA.accounts.find((a) => a.id === refId);
    if (acc) acc.dataMode = nextPool;
    const tch = DATA.teachers.find((t) => t.id === refId);
    if (tch) tch.dataMode = nextPool;
    const stu = DATA.students.find((s) => s.id === refId);
    if (stu) stu.dataMode = nextPool;
    const bk = DATA.bookings.find((b) => b.id === refId);
    if (bk) bk.dataMode = nextPool;
    const cmp = DATA.complaints.find((c) => c.id === refId);
    if (cmp) cmp.dataMode = nextPool;
    for (const s of DATA.students) {
      const pkg = s.packages.find((p) => p.packageId === refId);
      if (pkg) pkg.dataMode = nextPool;
    }
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => showToast(successMsg));
    } else {
      showToast(successMsg);
    }
  }

  let toastTimer = null;
  function showToast(msg, undoLabel, undoId) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const btnHtml = undoLabel && undoId
      ? ` <button class="iso-btn" style="margin-left:8px;pointer-events:auto;" data-action="run-undo" data-undo-id="${esc(undoId)}">${esc(undoLabel)}</button>`
      : "";
    root.innerHTML = `<div class="toast">${esc(msg)}${btnHtml}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { root.innerHTML = ""; }, undoLabel ? 4600 : 2500);
  }

  function openConfirmModal({ title, desc, confirmLabel, danger, onConfirm }) {
    state.modal = {
      type: "confirm-modal",
      title,
      desc,
      confirmLabel: confirmLabel || "确认执行",
      danger: !!danger,
      onConfirm
    };
    renderModal();
  }

  /* ---------------- ICONS ---------------- */
  const ICONS = {
    overview: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    accounts: `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/></svg>`,
    teachers: `<svg viewBox="0 0 24 24"><path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z"/><path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5"/></svg>`,
    students: `<svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    data: `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>`,
    workbench: `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/></svg>`,
    receipts: `<svg viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>`,
    book: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
    courses: `<svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
    replays: `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/></svg>`,
    complaint: `<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 8v4M12 15h.01"/></svg>`,
    play: `<svg viewBox="0 0 24 24"><polygon points="8,5 19,12 8,19"/></svg>`
  };

  /* ---------------- HEADER & BOTTOM TAB BAR ---------------- */
  function renderHeader() {
    const isReal = state.dataMode === "real";
    const strip = state.isoDismissed ? "" : `
      <div class="iso-strip ${isReal ? "is-real" : ""}">
        <div><span class="iso-dot"></span>${isReal ? "当前：真实数据（独立运行）" : "当前：演示数据（独立运行）"}</div>
        <div class="iso-actions">
          <div class="mode-pill-toggle" role="group" aria-label="切换数据模式">
            <button class="mode-pill-btn ${!isReal ? "active" : ""}" data-set-data-mode="demo">演示</button>
            <button class="mode-pill-btn ${isReal ? "active" : ""}" data-set-data-mode="real">真实</button>
          </div>
          <button class="iso-close" data-action="dismiss-iso" aria-label="收起提示">×</button>
        </div>
      </div>
    `;
    return `
      <header class="top-header">
        <div class="header-main">
          <div class="brand-wrap">
            <div class="brand-mark">青</div>
            <div class="brand-text">
              <div class="brand-title">青伴课堂</div>
              <div class="brand-ver">管理小程序 v${esc(DATA.version)}</div>
            </div>
          </div>
          <div class="role-segment" role="tablist" aria-label="切换端视角">
            <button class="role-pill ${state.role === "admin" ? "active" : ""}" data-role="admin">管理端</button>
            <button class="role-pill ${state.role === "teacher" ? "active" : ""}" data-role="teacher">老师端</button>
            <button class="role-pill ${state.role === "student" ? "active" : ""}" data-role="student">学生端</button>
          </div>
        </div>
        ${strip}
      </header>
    `;
  }

  function renderBottomTabbar() {
    const defs = {
      admin: [
        { key: "overview", label: "总览", icon: ICONS.overview, badge: 0 },
        { key: "accounts", label: "账号", icon: ICONS.accounts, badge: 0 },
        { key: "teachers", label: "教师", icon: ICONS.teachers, badge: pendingTeacherCount() },
        { key: "students", label: "学生", icon: ICONS.students, badge: 0 },
        { key: "data", label: "数据", icon: ICONS.data, badge: anomalyCount() + pendingCompReqCount() }
      ],
      teacher: [
        { key: "workbench", label: "工作台", icon: ICONS.workbench, badge: 0 },
        { key: "receipts", label: "待回执", icon: ICONS.receipts, badge: pendingReceiptCount() },
        { key: "students", label: "我的学生", icon: ICONS.students, badge: pendingBookingReqCount() },
        { key: "profile", label: "我的资料", icon: ICONS.accounts, badge: 0 }
      ],
      student: [
        { key: "book", label: "约课", icon: ICONS.book, badge: 0 },
        { key: "courses", label: "课程", icon: ICONS.courses, badge: 0 },
        { key: "replays", label: "回放", icon: ICONS.replays, badge: 0 },
        { key: "complaint", label: "回执确认", icon: ICONS.complaint, badge: pendingReceiptConfirmCount() }
      ]
    };

    const items = defs[state.role];
    const current = state.subnav[state.role];
    return `
      <nav class="bottom-tabbar" aria-label="底部导航">
        ${items.map((it) => `
          <button class="tab-item ${current === it.key ? "active" : ""}" data-subnav="${it.key}">
            <span class="tab-icon-wrap">
              ${it.icon}
              ${it.badge > 0 ? `<span class="tab-badge">${it.badge}</span>` : ""}
            </span>
            <span class="tab-label">${it.label}</span>
          </button>
        `).join("")}
      </nav>
    `;
  }

  /* ---------------- ADMIN: OVERVIEW ---------------- */
  function renderAdminOverview() {
    const teachers = modeTeachers();
    const students = modeStudents();
    const bookings = modeBookings();
    const activeTeachers = teachers.filter((t) => t.status === "active").length;
    const activeStudents = students.filter((s) => s.status === "active").length;
    const totalPackages = students.reduce((sum, s) => sum + s.packages.length, 0);
    const anom = anomalyCount();
    const pendingTch = pendingTeacherCount();
    const openCmp = openComplaintCount();
    const modeLabel = state.dataMode === "real" ? "真实数据" : "演示数据";

    return `
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-title">教务运营工作台</div>
            <div class="hero-sub">视角复用真实页面 · 今日 ${esc(TODAY)}</div>
          </div>
          <span class="hero-tag">${modeLabel}</span>
        </div>
        <div class="hero-stats four-col">
          <button class="hero-stat-btn" data-action="jump-admin" data-target="teachers" data-teacher-tab="pending">
            <div class="hero-stat-label">待审核老师</div>
            <div class="hero-stat-val">${pendingTch}</div>
          </button>
          <button class="hero-stat-btn" data-action="jump-admin" data-target="teachers" data-teacher-tab="active">
            <div class="hero-stat-label">待回执</div>
            <div class="hero-stat-val">${pendingAdminReceiptsCount()}</div>
          </button>
          <button class="hero-stat-btn" data-action="jump-admin" data-target="data" data-data-tab="approvals">
            <div class="hero-stat-label">待审批补偿</div>
            <div class="hero-stat-val">${pendingCompReqCount()}</div>
          </button>
          <button class="hero-stat-btn" data-action="jump-admin" data-target="data" data-data-tab="pools" data-pool="anomaly">
            <div class="hero-stat-label">待处理异常</div>
            <div class="hero-stat-val">${anom}</div>
          </button>
        </div>
      </div>

      <div class="kpi-grid">
        <button class="kpi-card" style="text-align:left;cursor:pointer;" data-action="jump-admin" data-target="teachers" data-teacher-tab="active">
          <div class="kpi-label">在岗授课老师</div>
          <div class="kpi-value">${activeTeachers}</div>
          <div class="kpi-foot">${modeLabel} · 在岗老师</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;" data-action="jump-admin" data-target="students">
          <div class="kpi-label">活跃在读学生</div>
          <div class="kpi-value">${activeStudents}</div>
          <div class="kpi-foot">共关联 ${totalPackages} 个课程包</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;" data-action="jump-admin" data-target="data" data-data-tab="ops">
          <div class="kpi-label">待处理反馈</div>
          <div class="kpi-value">${openCmp}</div>
          <div class="kpi-foot ${openCmp > 0 ? "warn" : ""}">点击进入处理队列</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;" data-action="jump-admin" data-target="data" data-data-tab="logs">
          <div class="kpi-label">操作记录</div>
          <div class="kpi-value">${DATA.operationLogs.length}</div>
          <div class="kpi-foot">${bookings.filter((b) => b.status === "completed_replay").length} 节 7 天有效回放</div>
        </button>
      </div>

      <div class="section-bar">
        <h3 class="section-heading">快捷入口</h3>
      </div>
      <div class="quick-grid">
        <button class="quick-btn" data-action="jump-admin" data-target="data" data-data-tab="pools" data-pool="anomaly">
          <div class="quick-btn-title">四池双向治理</div>
          <div class="quick-btn-sub">${anom} 条待归类 · 演示/真实互通</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="teachers" data-teacher-tab="pending">
          <div class="quick-btn-title">老师审核工作台</div>
          <div class="quick-btn-sub">${pendingTch} 份新申请待评级</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="accounts">
          <div class="quick-btn-title">账号与防自锁</div>
          <div class="quick-btn-sub">有效期 / 停用 / 撤销误删</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="students">
          <div class="quick-btn-title">课程包与追加录</div>
          <div class="quick-btn-sub">建包防重 / 追加撤回 / 删单</div>
        </button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">最近操作记录</h3>
          <button class="btn btn-xs btn-soft" data-action="jump-admin" data-target="data" data-data-tab="logs">查看全部</button>
        </div>
        <div class="timeline">
          ${DATA.operationLogs.slice(0, 4).map((l) => `
            <div class="tl-item">
              <div class="tl-head">
                <div class="tl-time">${esc(l.time)} · ${esc(l.operator)} · ${esc(l.module)}</div>
                <span class="pill ${l.dataMode === "real" ? "pill-teal" : "pill-blue"}">${l.dataMode === "real" ? "真实" : "演示"}</span>
              </div>
              <div class="tl-title">${esc(l.action)} · ${esc(l.target)}</div>
              <div class="tl-note">${esc(l.detail)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- ADMIN: ACCOUNTS ---------------- */
  function renderAdminAccounts() {
    if (state.selectedAccountId) {
      return renderAdminAccountDetail(state.selectedAccountId);
    }
    const all = modeAccounts();
    const q = state.accountSearch.trim().toLowerCase();
    const list = all.filter((a) => {
      if (state.accountFilter === "teacher" && a.role !== "teacher") return false;
      if (state.accountFilter === "student" && a.role !== "student") return false;
      if (state.accountFilter === "disabled" && a.status !== "disabled") return false;
      if (q && !(`${a.name}${a.subject}${a.roleLabel}`.toLowerCase().includes(q))) return false;
      return true;
    });

    return `
      <div class="section-bar">
        <h3 class="section-heading">账号管理（${state.dataMode === "real" ? "真实" : "演示"}）</h3>
        <button class="btn btn-primary btn-xs" data-action="open-create-account-modal">+ 新建账号</button>
      </div>

      <input class="input" id="account-search-input" type="search" placeholder="搜索姓名、身份或科目…" value="${esc(state.accountSearch)}" />

      <div class="chip-row">
        ${[
          ["all", `全部 (${all.length})`],
          ["teacher", "老师端"],
          ["student", "学生端"],
          ["disabled", "已停用"]
        ].map(([k, lbl]) => `<button class="chip ${state.accountFilter === k ? "active" : ""}" data-account-filter="${k}">${lbl}</button>`).join("")}
      </div>

      <div class="list-stack">
        ${list.map((a) => `
          <button class="row-card" data-action="open-account-detail" data-id="${a.id}">
            <div class="row-left">
              <div class="avatar ${a.role === "teacher" ? "teal" : a.role === "student" ? "blue" : ""}">${esc(a.name.slice(0, 1))}</div>
              <div class="row-main">
                <div class="row-title">${esc(a.name)} <span class="pill ${a.status === "active" ? "pill-teal" : "pill-rose"}">${a.status === "active" ? "正常" : "已停用"}</span></div>
                <div class="row-meta">${esc(a.roleLabel)} · ${esc(a.subject)}</div>
                <div class="row-meta num">有效期至：${esc(a.validUntil)}</div>
              </div>
            </div>
            <div class="row-right"><span class="chevron">›</span></div>
          </button>
        `).join("")}
        ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无匹配账号</div></div></div>` : ""}
      </div>
    `;
  }

  function renderAdminAccountDetail(accountId) {
    const a = getAccount(accountId);
    if (!a) { state.selectedAccountId = null; return renderAdminAccounts(); }
    const isAdmin = a.role === "admin";
    return `
      <div class="back-bar">
        <button class="back-btn" data-action="back-accounts">‹ 返回账号列表</button>
        <span class="pill ${a.status === "active" ? "pill-teal" : "pill-rose"}">${a.status === "active" ? "正常" : "已停用"}</span>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${esc(a.name)} · 账号详情</h3>
            <div class="card-subtitle">尾号 ${esc(a.phoneTail)} · ${esc(a.roleLabel)} · ${a.dataMode === "real" ? "真实数据" : "演示数据"}</div>
          </div>
          <div class="avatar ${a.role === "teacher" ? "teal" : a.role === "student" ? "blue" : ""}">${esc(a.name.slice(0, 1))}</div>
        </div>
        <div class="kv-list">
          <div class="kv-row">
            <span class="kv-key">账号类型</span>
            <span class="kv-val">${esc(a.roleLabel)}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">所属科目 / 范围</span>
            <span class="kv-val">${esc(a.subject)}</span>
          </div>
          <div class="kv-row">
            <span class="kv-key">有效期至</span>
            <span class="kv-val kv-val-inline">
              <span id="account-expiry-value" class="num">${esc(a.validUntil)}</span>
              <button class="btn btn-xs btn-soft" data-action="open-expiry-modal" data-id="${a.id}">调整有效期</button>
            </span>
          </div>
        </div>

        <div class="notice amber" style="margin-top:12px;">
          停用后将冻结剩余课时并取消未开课预约，已完课仍按 48 小时自动确认。${isAdmin ? "管理员账号豁免停用、豁免有效期且禁止自删或自签发覆写邀请码。" : ""}
        </div>

        <div class="btn-row" style="margin-top:12px;">
          ${isAdmin
            ? `<button class="btn btn-outline" disabled style="opacity:0.55;">管理员豁免停用</button>`
            : `<button class="btn ${a.status === "active" ? "btn-amber-soft" : "btn-soft"}" data-action="toggle-account-status" data-id="${a.id}">${a.status === "active" ? "停用账号" : "恢复启用"}</button>`}
          <button class="btn btn-primary" data-action="open-expiry-modal" data-id="${a.id}">手动调整有效期</button>
        </div>
        ${!isAdmin ? `
          <div style="margin-top:8px;">
            <button class="btn btn-danger-soft btn-block btn-sm" data-action="confirm-delete-account" data-id="${a.id}">删除账号（可撤销）</button>
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">账号操作记录</h3>
          <span class="section-meta num">${a.logs.length} 条</span>
        </div>
        <div class="timeline">
          ${a.logs.map((l) => `
            <div class="tl-item">
              <div class="tl-time">${esc(l.time)}</div>
              <div class="tl-title">${esc(l.action)}</div>
              <div class="tl-note">${esc(l.note)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- ADMIN: TEACHERS ---------------- */
  function renderAdminTeachers() {
    if (state.selectedTeacherId) {
      return renderAdminTeacherDetail(state.selectedTeacherId);
    }
    const list = modeTeachers();
    const actives = list.filter((t) => t.status === "active" || t.status === "disabled");
    const pendings = list.filter((t) => t.status === "pending");

    return `
      <div class="section-bar">
        <h3 class="section-heading">老师管理（${state.dataMode === "real" ? "真实" : "演示"}）</h3>
        <span class="section-meta num">在册 ${actives.length} · 待审 ${pendings.length}</span>
      </div>

      <div class="seg-control">
        <button class="seg-btn ${state.teacherTab === "active" ? "active" : ""}" data-teacher-tab="active">在岗老师 <span class="seg-count">${actives.length}</span></button>
        <button class="seg-btn ${state.teacherTab === "pending" ? "active" : ""}" data-teacher-tab="pending">待审核 <span class="seg-count">${pendings.length}</span></button>
      </div>

      ${state.teacherTab === "active" ? `
        <div class="list-stack">
          ${actives.map((t) => {
            const totalReg = t.regularRecords.reduce((s, r) => s + r.completedCount, 0);
            const totalTri = t.trialRecords.reduce((s, r) => s + r.trialCount, 0);
            const conv = t.trialRecords.length ? Math.round((t.trialRecords.filter((r) => r.converted === "converted").length / t.trialRecords.length) * 100) : 0;
            return `
              <button class="row-card" data-action="open-teacher-detail" data-id="${t.id}">
                <div class="row-left">
                  <div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>
                  <div class="row-main">
                    <div class="row-title">${esc(t.name)} <span class="pill pill-blue">${esc(t.level)} 级</span> <span class="pill pill-gray">${esc(t.subject)}</span> ${t.status === "disabled" ? `<span class="pill pill-rose">已停用</span>` : t.listed === false ? `<span class="pill pill-amber">已下架</span>` : ""}</div>
                    <div class="row-meta num">正课 ${totalReg} 节 · 试课 ${totalTri} 次 · 转化率 ${conv}%</div>
                    <div class="row-meta num">关联学生 ${t.regularRecords.length} 人 · 赠课额度 ${t.giftCredits} 节</div>
                  </div>
                </div>
                <div class="row-right"><span class="chevron">›</span></div>
              </button>
            `;
          }).join("")}
          ${actives.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无在岗老师</div></div></div>` : ""}
        </div>
      ` : `
        <div class="list-stack">
          ${pendings.map((t) => `
            <div class="card">
              <div class="card-header" style="margin-bottom:6px;">
                <div class="row-left">
                  <div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>
                  <div>
                    <div class="row-title">${esc(t.name)} <span class="pill pill-amber">待审核</span></div>
                    <div class="row-meta">${esc(t.subject)} · ${esc(t.school)} · 申请 ${esc(t.applyDate)}</div>
                  </div>
                </div>
              </div>
              <div class="notice" style="margin-bottom:10px;">试讲意见：${esc(t.trialNote)}</div>
              <div class="btn-row">
                <button class="btn btn-primary btn-sm" data-action="approve-teacher" data-id="${t.id}" data-level="${esc(t.level)}">通过为 ${esc(t.level)} 级</button>
                <button class="btn btn-outline btn-sm" data-action="open-approve-modal" data-id="${t.id}">自定义评级</button>
                <button class="btn btn-danger-soft btn-sm" data-action="confirm-delete-teacher" data-id="${t.id}">驳回删除</button>
              </div>
            </div>
          `).join("")}
          ${pendings.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">审核工作台已清空</div><div class="empty-desc">暂无新的老师入驻申请。</div></div></div>` : ""}
        </div>
      `}
    `;
  }

  function renderAdminTeacherDetail(teacherId) {
    const t = getTeacher(teacherId);
    if (!t) { state.selectedTeacherId = null; return renderAdminTeachers(); }

    const totalReg = t.regularRecords.reduce((s, r) => s + r.completedCount, 0);
    const totalTri = t.trialRecords.reduce((s, r) => s + r.trialCount, 0);
    const convCount = t.trialRecords.filter((r) => r.converted === "converted").length;
    const convRate = t.trialRecords.length ? Math.round((convCount / t.trialRecords.length) * 100) : 0;

    return `
      <div class="back-bar">
        <button class="back-btn" data-action="back-teachers">‹ 返回老师管理</button>
        <span class="pill ${t.status === "disabled" ? "pill-rose" : "pill-blue"}">${t.status === "disabled" ? "已停用" : `${esc(t.level)} 级 · ${esc(t.subject)}`}</span>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${esc(t.name)} · 课程数据</h3>
            <div class="card-subtitle">${esc(t.school)} · 赠课额度 ${t.giftCredits} 节</div>
          </div>
          <div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>
        </div>

        <div class="stat-strip" style="margin-bottom:12px;">
          <div class="stat-tile">
            <div class="stat-num">${totalReg}</div>
            <div class="stat-lbl">累计正课(节)</div>
          </div>
          <div class="stat-tile">
            <div class="stat-num">${totalTri}</div>
            <div class="stat-lbl">累计试课(次)</div>
          </div>
          <div class="stat-tile accent">
            <div class="stat-num">${convRate}%</div>
            <div class="stat-lbl">试课转化率</div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">调整等级（A / B / C / D）</label>
          <div class="preset-row" style="margin-bottom:0;">
            ${["A", "B", "C", "D"].map((lv) => `
              <button class="preset-btn ${t.level === lv ? "active" : ""}" data-action="set-teacher-level" data-id="${t.id}" data-level="${lv}">${lv} 级</button>
            `).join("")}
          </div>
        </div>

        <div class="btn-row" style="margin-top:10px;">
          <button class="btn btn-outline btn-xs" data-action="toggle-teacher-listed" data-id="${t.id}">${t.listed === false ? "重新上架" : "下架隐藏"}</button>
          <button class="btn ${t.status === "disabled" ? "btn-soft" : "btn-amber-soft"} btn-xs" data-action="toggle-teacher-status" data-id="${t.id}">${t.status === "disabled" ? "恢复启用" : "停用老师"}</button>
          <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-teacher" data-id="${t.id}">删除</button>
        </div>
      </div>

      <div class="seg-control">
        <button class="seg-btn ${state.teacherCourseTab === "regular" ? "active" : ""}" data-teacher-course-tab="regular">正课 <span class="seg-count">${t.regularRecords.length}</span></button>
        <button class="seg-btn ${state.teacherCourseTab === "trial" ? "active" : ""}" data-teacher-course-tab="trial">试课 <span class="seg-count">${t.trialRecords.length}</span></button>
      </div>

      ${state.teacherCourseTab === "regular" ? `
        <div class="list-stack">
          ${t.regularRecords.map((r) => `
            <button class="row-card" data-action="open-regular-timeline" data-teacher-id="${t.id}" data-student-id="${r.studentId}">
              <div class="row-left">
                <div class="avatar sm soft">${esc(r.studentName.slice(0, 1))}</div>
                <div class="row-main">
                  <div class="row-title">${esc(r.studentName)} <span class="pill pill-gray">${esc(r.grade)}</span> <span class="pill ${r.receiptStatus === "已回执" ? "pill-teal" : r.receiptStatus === "待回执" ? "pill-amber" : "pill-gray"}">${esc(r.receiptStatus)}</span></div>
                  <div class="row-meta num">已上正课 <strong>${r.completedCount}</strong> 节 · 剩余正课课时 <strong>${r.remainingRegular}</strong> 节</div>
                  <div class="row-meta num">最近上课：${esc(r.lastClassDate)}（点击查看课次时间轴）</div>
                </div>
              </div>
              <div class="row-right"><span class="chevron">›</span></div>
            </button>
          `).join("")}
          ${t.regularRecords.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无正课关联学生</div></div></div>` : ""}
        </div>
      ` : `
        <div class="notice teal">转化汇总：共跟进 ${t.trialRecords.length} 名试课学生，已转化 ${convCount} 名（转化率 ${convRate}%）。</div>
        <div class="list-stack">
          ${t.trialRecords.map((r) => {
            const pillCls = r.converted === "converted" ? "pill-teal" : r.converted === "following" ? "pill-amber" : "pill-gray";
            const pillTxt = r.converted === "converted" ? "已转化" : r.converted === "following" ? "跟进中" : "试课中";
            return `
              <div class="row-card static">
                <div class="row-left">
                  <div class="avatar sm blue">${esc(r.studentName.slice(0, 1))}</div>
                  <div class="row-main">
                    <div class="row-title">${esc(r.studentName)} <span class="pill pill-gray">${esc(r.grade)}</span></div>
                    <div class="row-meta num">试课次数：<strong>${r.trialCount} 次</strong> · 最近 ${esc(r.lastDate)}</div>
                    <div class="row-meta">${esc(r.note)}</div>
                  </div>
                </div>
                <div class="row-right"><span class="pill ${pillCls}">${pillTxt}</span></div>
              </div>
            `;
          }).join("")}
          ${t.trialRecords.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无试课学生记录</div></div></div>` : ""}
        </div>
      `}
    `;
  }

  /* ---------------- ADMIN: STUDENTS ---------------- */
  function renderAdminStudents() {
    if (state.selectedStudentId) {
      return renderAdminStudentDetail(state.selectedStudentId);
    }
    const students = modeStudents();

    return `
      <div class="section-bar">
        <h3 class="section-heading">学生管理（${state.dataMode === "real" ? "真实" : "演示"}）</h3>
        <span class="section-meta num">共 ${students.length} 名学生</span>
      </div>

      <div class="list-stack">
        ${students.map((s) => {
          const totalTrial = s.packages.reduce((a, p) => a + p.trialCredits, 0);
          const totalComp = s.packages.reduce((a, p) => a + p.compCredits, 0);
          const totalReg = s.packages.reduce((a, p) => a + p.regularCredits, 0);
          const teacherNames = s.packages.length ? [...new Set(s.packages.map((p) => getTeacher(p.teacherId)?.name || "未分配"))].join("、") : "暂无关联";
          return `
            <button class="row-card" data-action="open-student-detail" data-id="${s.id}">
              <div class="row-left">
                <div class="avatar blue">${esc(s.name.slice(0, 1))}</div>
                <div class="row-main">
                  <div class="row-title">${esc(s.name)} <span class="pill pill-gray">${esc(s.grade)}</span> <span class="pill ${s.status === "active" ? "pill-teal" : "pill-rose"}">${s.status === "active" ? "活跃" : "已冻结"}</span></div>
                  <div class="row-meta">关联老师：${esc(teacherNames)}（${s.packages.length} 个课程包）</div>
                  <div class="row-meta num">试课额度 ${totalTrial} · 补偿试课额度 ${totalComp} · 正课课时 ${totalReg}</div>
                </div>
              </div>
              <div class="row-right"><span class="chevron">›</span></div>
            </button>
          `;
        }).join("")}
        ${students.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无学生记录</div></div></div>` : ""}
      </div>
    `;
  }

  function renderAdminStudentDetail(studentId) {
    const s = getStudent(studentId);
    if (!s) { state.selectedStudentId = null; return renderAdminStudents(); }

    const totalTrial = s.packages.reduce((a, p) => a + p.trialCredits, 0);
    const totalComp = s.packages.reduce((a, p) => a + p.compCredits, 0);
    const totalReg = s.packages.reduce((a, p) => a + p.regularCredits, 0);

    const byTeacher = {};
    for (const p of s.packages) {
      if (!byTeacher[p.teacherId]) byTeacher[p.teacherId] = [];
      byTeacher[p.teacherId].push(p);
    }

    return `
      <div class="back-bar">
        <button class="back-btn" data-action="back-students">‹ 返回学生管理</button>
        <span class="pill ${s.status === "active" ? "pill-teal" : "pill-rose"}">${s.status === "active" ? "活跃" : "已冻结"}</span>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${esc(s.name)} · 课程与课时记录</h3>
            <div class="card-subtitle">${esc(s.grade)} · 有效期至 ${esc(s.validUntil)} · 试听阶梯 ${s.trialUsedCount || 0}/6</div>
          </div>
          <div class="avatar blue">${esc(s.name.slice(0, 1))}</div>
        </div>
        <div class="stat-strip" style="margin-bottom:10px;">
          <div class="stat-tile">
            <div class="stat-num">${totalTrial}</div>
            <div class="stat-lbl">试课额度</div>
          </div>
          <div class="stat-tile amber">
            <div class="stat-num">${totalComp}</div>
            <div class="stat-lbl">补偿试课额度</div>
          </div>
          <div class="stat-tile accent">
            <div class="stat-num">${totalReg}</div>
            <div class="stat-lbl">正课课时</div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn ${s.status === "active" ? "btn-amber-soft" : "btn-soft"} btn-sm" data-action="toggle-student-status" data-id="${s.id}">${s.status === "active" ? "停用冻结学生" : "恢复启用"}</button>
          <button class="btn btn-primary btn-sm" id="open-create-pkg-btn" data-action="open-create-pkg-modal" data-student-id="${s.id}">+ 新建课程包/订单</button>
        </div>
      </div>

      <div class="section-bar">
        <h3 class="section-heading">学生 → 关联老师 → 课程包</h3>
        <span class="section-meta">同组合禁建第二个使用中包</span>
      </div>

      ${Object.keys(byTeacher).map((tid) => {
        const tch = getTeacher(tid);
        const pkgs = byTeacher[tid];
        return `
          <div class="teacher-group-card">
            <div class="teacher-group-head">
              <div class="row-left">
                <div class="avatar sm ${esc(tch ? tch.avatarBg : "slate")}">${esc(tch ? tch.name.slice(0, 1) : "师")}</div>
                <div>
                  <div class="row-title">${esc(tch ? tch.name : "未分配老师")} ${tch ? `<span class="pill pill-blue">${esc(tch.level)} 级</span>` : ""}</div>
                  <div class="row-meta">${esc(tch ? tch.subject : "待分配")} · 名下 ${pkgs.length} 个课程包</div>
                </div>
              </div>
              <span class="pill pill-gray">关联老师</span>
            </div>

            ${pkgs.map((p) => {
              const stLabel = PKG_STATUS_LABEL[p.status] || p.status;
              const pillCls = p.status === "active" ? "pill-teal" : p.status === "pending_close" ? "pill-amber" : p.status === "closed" ? "pill-gray" : "pill-rose";
              return `
                <button class="pkg-card" data-action="open-package-detail" data-student-id="${s.id}" data-package-id="${p.packageId}">
                  <div class="pkg-card-top">
                    <span class="pkg-id">${esc(p.packageId)}</span>
                    <span class="pill ${pillCls}">${esc(stLabel)}</span>
                  </div>
                  <div class="pkg-name">${esc(p.subject)} · ${esc(p.title)}</div>
                  <div class="pkg-credits-mini">
                    <div class="mini-box">
                      <div class="mini-box-num">${p.trialCredits}</div>
                      <div class="mini-box-lbl">试课额度</div>
                    </div>
                    <div class="mini-box">
                      <div class="mini-box-num">${p.compCredits}</div>
                      <div class="mini-box-lbl">补偿试课额度</div>
                    </div>
                    <div class="mini-box">
                      <div class="mini-box-num">${p.regularCredits}</div>
                      <div class="mini-box-lbl">正课课时</div>
                    </div>
                  </div>
                  <div class="pkg-card-foot">
                    <span>建包 ${esc(p.createdAt.slice(0, 10))} · 流水 ${p.appendLogs.length} 条</span>
                    <span>追加 / 撤回 / 删除 ›</span>
                  </div>
                </button>
              `;
            }).join("")}
          </div>
        `;
      }).join("")}
      ${s.packages.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无课程包</div><div class="empty-desc">点击上方「+ 新建课程包/订单」录入。</div></div></div>` : ""}
    `;
  }

  /* ---------------- ADMIN: DATA GOVERNANCE CENTER ---------------- */
  function getFilteredDataRecords() {
    const q = state.dataSearch.trim().toLowerCase();
    return DATA.dataRecords.filter((r) => {
      if (r.pool !== state.dataPool) return false;
      if (state.dataCollectionFilter !== "全部" && r.collection !== state.dataCollectionFilter) return false;
      if (q && !(`${r.title}${r.refId}${r.detail}${r.issueType || ""}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }

  function getFilteredLogs() {
    const q = state.logSearch.trim().toLowerCase();
    return DATA.operationLogs.filter((l) => {
      if (state.logModuleFilter !== "全部" && l.module !== state.logModuleFilter) return false;
      if (state.logModeFilter === "真实" && l.dataMode !== "real") return false;
      if (state.logModeFilter === "演示" && l.dataMode !== "demo") return false;
      if (q && !(`${l.operator}${l.action}${l.target}${l.detail}${l.module}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }

  function renderAdminData() {
    const cReal = DATA.dataRecords.filter((r) => r.pool === "real").length;
    const cDemo = DATA.dataRecords.filter((r) => r.pool === "demo").length;
    const cAnom = anomalyCount();
    const cArch = DATA.dataRecords.filter((r) => r.pool === "archived").length;

    return `
      <div class="section-bar">
        <h3 class="section-heading">数据管理中心</h3>
        <span class="section-meta num">四池互通 · 共 ${DATA.dataRecords.length} 条</span>
      </div>

      <div class="seg-control">
        <button class="seg-btn ${state.dataMainTab === "pools" ? "active" : ""}" data-data-main-tab="pools">数据列表 ${cAnom > 0 ? `<span class="seg-count" style="background:#FEE2E2;color:#991B1B;">${cAnom}</span>` : ""}</button>
        <button class="seg-btn ${state.dataMainTab === "approvals" ? "active" : ""}" data-data-main-tab="approvals">补偿审批 ${pendingCompReqCount() > 0 ? `<span class="seg-count" style="background:#FEE2E2;color:#991B1B;">${pendingCompReqCount()}</span>` : ""}</button>
        <button class="seg-btn ${state.dataMainTab === "ops" ? "active" : ""}" data-data-main-tab="ops">邀请/投诉</button>
        <button class="seg-btn ${state.dataMainTab === "logs" ? "active" : ""}" data-data-main-tab="logs">日志</button>
      </div>

      ${state.dataMainTab === "pools" ? renderDataPoolsView(cReal, cDemo, cAnom, cArch)
        : state.dataMainTab === "approvals" ? renderCompApprovalsView()
        : state.dataMainTab === "logs" ? renderAuditLogsView()
        : renderInvitesAndComplaintsView()}
    `;
  }

  function renderRecordPoolActions(r) {
    if (r.pool === "real") {
      return `
        <div class="action-wrap">
          <button class="btn btn-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="demo">移至演示</button>
          <button class="btn btn-outline btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="anomaly">退回待处理</button>
          <button class="btn btn-amber-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档</button>
          <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">详情</button>
          <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-record" data-id="${r.id}">删除</button>
        </div>
      `;
    }
    if (r.pool === "demo") {
      return `
        <div class="action-wrap">
          <button class="btn btn-primary btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="real">转回真实</button>
          <button class="btn btn-outline btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="anomaly">退回待处理</button>
          <button class="btn btn-amber-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档</button>
          <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">详情</button>
          <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-record" data-id="${r.id}">删除</button>
        </div>
      `;
    }
    if (r.pool === "anomaly") {
      return `
        <div class="action-wrap">
          <button class="btn btn-primary btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="real">移至真实</button>
          <button class="btn btn-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="demo">移至演示</button>
          <button class="btn btn-amber-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档</button>
          <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">详情</button>
          <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-record" data-id="${r.id}">删除</button>
        </div>
      `;
    }
    // archived pool
    return `
      <div class="action-wrap">
        <button class="btn btn-primary btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="real">恢复到真实</button>
        <button class="btn btn-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="demo">恢复到演示</button>
        <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">详情</button>
        <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-record" data-id="${r.id}" data-permanent="1">永久删除</button>
      </div>
    `;
  }

  function renderDataPoolsView(cReal, cDemo, cAnom, cArch) {
    const list = getFilteredDataRecords();
    const archivableCount = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed).length;

    return `
      <div class="kpi-grid">
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "real" ? "var(--teal)" : "var(--border)"};background:${state.dataPool === "real" ? "var(--teal-soft)" : "var(--surface)"};" data-data-pool="real">
          <div class="kpi-label">真实数据</div>
          <div class="kpi-value">${cReal}</div>
          <div class="kpi-foot">可转演示 / 归档 / 退回</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "demo" ? "#2563EB" : "var(--border)"};background:${state.dataPool === "demo" ? "#EFF6FF" : "var(--surface)"};" data-data-pool="demo">
          <div class="kpi-label">演示数据</div>
          <div class="kpi-value">${cDemo}</div>
          <div class="kpi-foot">可转回真实 · 零死胡同</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "anomaly" ? "#DC2626" : "var(--border)"};background:${state.dataPool === "anomaly" ? "var(--rose-soft)" : "var(--surface)"};" data-data-pool="anomaly">
          <div class="kpi-label">待处理异常</div>
          <div class="kpi-value" style="color:${cAnom > 0 ? "#B91C1C" : "var(--slate)"};">${cAnom}</div>
          <div class="kpi-foot ${cAnom > 0 ? "warn" : ""}">${cAnom > 0 ? "需归类或归档" : "已全部清零"}</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "archived" ? "var(--slate)" : "var(--border)"};background:${state.dataPool === "archived" ? "var(--gray-soft)" : "var(--surface)"};" data-data-pool="archived">
          <div class="kpi-label">已归档</div>
          <div class="kpi-value">${cArch}</div>
          <div class="kpi-foot">可恢复真实/演示或删</div>
        </button>
      </div>

      <div class="btn-row">
        <button class="btn btn-outline btn-sm" data-action="open-export-modal">导出表格</button>
        <button class="btn btn-amber-soft btn-sm" data-action="open-archive-completed-modal" ${archivableCount === 0 ? "disabled style='opacity:0.5;'" : ""}>归档已完成 (${archivableCount})</button>
      </div>

      <input class="input" id="data-search-input" type="search" placeholder="搜索名称、编号或异常原因…" value="${esc(state.dataSearch)}" />

      <div class="chip-row">
        ${["全部", "账号", "老师", "学生", "课时包", "回执", "约课/投诉"].map((col) => `
          <button class="chip ${state.dataCollectionFilter === col ? "active" : ""}" data-data-collection="${col}">${col}</button>
        `).join("")}
      </div>

      <div class="list-stack">
        ${list.map((r) => {
          const isAnom = r.pool === "anomaly";
          const pillCls = isAnom ? "pill-rose" : r.pool === "real" ? "pill-teal" : r.pool === "demo" ? "pill-blue" : "pill-gray";
          return `
            <div class="card card-tight" data-record-card="${esc(r.id)}">
              <div class="card-header" style="margin-bottom:6px;">
                <div style="min-width:0;">
                  <div class="row-title">${esc(r.title)}</div>
                  <div class="row-meta num">${esc(r.collection)} · ${esc(r.refId)} · ${esc(r.updatedAt)}</div>
                </div>
                <span class="pill ${pillCls}">${esc(r.status)}</span>
              </div>
              <div class="row-meta" style="margin-bottom:8px;color:var(--text-2);">${isAnom ? `<strong>异常：</strong>${esc(r.issueType)}。` : ""}${esc(r.detail)}</div>
              ${renderRecordPoolActions(r)}
            </div>
          `;
        }).join("")}
        ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">当前筛选无记录</div><div class="empty-desc">可切换上方分类或清空筛选条件。</div></div></div>` : ""}
      </div>
    `;
  }

  function renderAuditLogsView() {
    const list = getFilteredLogs();
    return `
      <input class="input" id="log-search-input" type="search" placeholder="搜索操作人、对象、动作或说明…" value="${esc(state.logSearch)}" />

      <div class="seg-control">
        ${["全部", "真实", "演示"].map((m) => `
          <button class="seg-btn ${state.logModeFilter === m ? "active" : ""}" data-log-mode="${m}">${m === "全部" ? "全部数据类型" : m + "数据"}</button>
        `).join("")}
      </div>

      <div class="chip-row">
        ${["全部", "账号", "老师", "学生", "课时包", "回执", "投诉", "数据治理"].map((mod) => `
          <button class="chip ${state.logModuleFilter === mod ? "active" : ""}" data-log-module="${mod}">${mod}</button>
        `).join("")}
      </div>

      <div class="list-stack">
        ${list.map((l) => {
          const canUndo = l.undoId && state.undoMap[l.undoId] && !state.undoMap[l.undoId].used;
          return `
            <div class="card card-tight">
              <div class="card-header" style="margin-bottom:4px;">
                <div class="row-title" style="min-width:0;">${esc(l.action)} <span class="pill pill-gray">${esc(l.module)}</span> <span class="pill ${l.dataMode === "real" ? "pill-teal" : "pill-blue"}">${l.dataMode === "real" ? "真实" : "演示"}</span></div>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  ${canUndo ? `<button class="btn btn-amber-soft btn-xs" data-action="run-undo" data-undo-id="${esc(l.undoId)}">撤销此操作</button>` : ""}
                  <button class="btn btn-outline btn-xs" data-action="open-log-detail" data-id="${l.id}">详情</button>
                </div>
              </div>
              <div class="row-meta">${esc(l.target)}</div>
              <div class="row-meta num">${esc(l.time)} · 操作人：${esc(l.operator)}</div>
            </div>
          `;
        }).join("")}
        ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无匹配操作记录</div></div></div>` : ""}
      </div>
    `;
  }

  function renderCompApprovalsView() {
    const reqs = modeCompRequests();
    const pendingCount = reqs.filter((r) => r.status === "pending").length;
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">补偿试课额度审批列表（${state.dataMode === "real" ? "真实" : "演示"}）</h3>
            <div class="card-subtitle">老师端提交申请 → 教务同意后自动发放至学生补偿试课额度</div>
          </div>
          <span class="pill ${pendingCount > 0 ? "pill-amber" : "pill-teal"}">待审批 ${pendingCount}</span>
        </div>
        <div class="list-stack">
          ${reqs.map((r) => `
            <div class="card card-tight" style="background:var(--surface-muted);margin:0;">
              <div class="card-header" style="margin-bottom:4px;">
                <div>
                  <div class="row-title">${esc(r.studentName)} <span class="pill pill-blue">${esc(r.reason)}</span> <span class="pill pill-amber">+${r.qty} 节</span></div>
                  <div class="row-meta num">申请人：${esc(r.teacherName)} · ${esc(r.createdAt)}</div>
                </div>
                <span class="pill ${r.status === "pending" ? "pill-amber" : r.status === "approved" ? "pill-teal" : "pill-gray"}">
                  ${r.status === "pending" ? "待审批" : r.status === "approved" ? "已发放" : r.status === "withdrawn" ? "已撤回" : "已驳回"}
                </span>
              </div>
              <div style="font-size:12px;color:var(--text-2);margin:4px 0 6px;">${esc(r.note)}</div>
              ${r.status === "rejected" && r.rejectReason ? `<div class="notice rose" style="margin-bottom:6px;padding:6px 8px;">驳回原因：${esc(r.rejectReason)}</div>` : ""}
              ${r.status === "pending" ? `
                <div class="action-wrap">
                  <button class="btn btn-primary btn-xs" data-action="approve-comp-req" data-id="${r.id}">同意并发放额度</button>
                  <button class="btn btn-danger-soft btn-xs" data-action="open-reject-comp-modal" data-id="${r.id}">驳回</button>
                </div>
              ` : `<div class="row-meta num">${r.handledAt ? `处理时间：${esc(r.handledAt)} · ${esc(r.handler || "陈思远")}` : ""}</div>`}
            </div>
          `).join("")}
          ${reqs.length === 0 ? `<div class="empty-desc">暂无补偿试课额度申请。</div>` : ""}
        </div>
      </div>
    `;
  }

  function renderInvitesAndComplaintsView() {
    const invites = modeInvites();
    const complaints = modeComplaints();
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">邀请码管理（${state.dataMode === "real" ? "真实" : "演示"}）</h3>
            <div class="card-subtitle">支持有效期设置、作废重发，禁覆写管理员</div>
          </div>
          <button class="btn btn-primary btn-xs" data-action="open-invite-modal">签发邀请码</button>
        </div>
        <div class="list-stack">
          ${invites.map((inv) => `
            <div class="card card-tight" style="background:var(--surface-muted);margin:0;">
              <div class="card-header" style="margin-bottom:4px;">
                <div>
                  <div class="row-title num">${esc(inv.code)} <span class="pill pill-blue">${esc(inv.roleLabel)}</span></div>
                  <div class="row-meta num">${esc(inv.note)} · 有效期至 ${esc(inv.validUntil || "长期有效")}</div>
                </div>
                <span class="pill ${inv.status === "未使用" ? "pill-teal" : inv.status === "已作废" ? "pill-rose" : "pill-gray"}">${esc(inv.status)}</span>
              </div>
              <div class="action-wrap" style="margin-top:6px;">
                ${inv.status === "未使用" ? `<button class="btn btn-amber-soft btn-xs" data-action="void-invite" data-code="${esc(inv.code)}">作废</button>` : ""}
                ${inv.status === "已作废" ? `<button class="btn btn-soft btn-xs" data-action="reissue-invite" data-code="${esc(inv.code)}">重发恢复</button>` : ""}
                <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-invite" data-code="${esc(inv.code)}">删除</button>
              </div>
            </div>
          `).join("")}
          ${invites.length === 0 ? `<div class="empty-desc">暂无邀请码。</div>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">学生投诉工单</h3>
          <span class="section-meta num">${complaints.length} 条</span>
        </div>
        <div class="list-stack">
          ${complaints.map((c) => `
            <div class="notice">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>${esc(c.studentName)} → ${esc(c.teacherName)}</strong>
                <span class="pill ${c.status === "已办结" ? "pill-teal" : "pill-amber"}">${esc(c.status)}</span>
              </div>
              <div class="row-meta">${esc(c.courseLabel)} · ${esc(c.category)}</div>
              <div style="margin:5px 0;font-size:12px;">${esc(c.description)}</div>
              <div class="action-wrap">
                ${c.status !== "已办结"
                  ? `<button class="btn btn-soft btn-xs" data-action="resolve-complaint" data-id="${c.id}">标记已办结</button>`
                  : `<button class="btn btn-outline btn-xs" data-action="reopen-complaint" data-id="${c.id}">重新打开</button>`}
                <button class="btn btn-danger-soft btn-xs" data-action="confirm-delete-complaint" data-id="${c.id}">删除</button>
              </div>
            </div>
          `).join("")}
          ${complaints.length === 0 ? `<div class="empty-desc">暂无投诉工单。</div>` : ""}
        </div>
      </div>
    `;
  }

  /* ---------------- TEACHER ROLE ---------------- */
  function renderTeacherView() {
    const sub = state.subnav.teacher;
    const t = currentTeacher();
    if (!t) {
      return `<div class="card"><div class="empty-state"><div class="empty-title">当前${state.dataMode === "real" ? "真实" : "演示"}数据暂无可用老师</div><div class="empty-desc">可切换顶部数据模式或在管理端审核/恢复老师账号。</div></div></div>`;
    }
    const bookings = modeBookings().filter((b) => b.teacherId === t.id);
    const pending = bookings.filter((b) => b.status === "pending_receipt");
    const upcoming = bookings.filter((b) => b.status === "upcoming");
    const completed = bookings.filter((b) => b.status === "completed_replay");

    if (sub === "workbench") {
      return `
        <div class="hero-card">
          <div class="hero-top">
            <div>
              <div class="hero-title">${esc(t.name)}老师，欢迎回来</div>
              <div class="hero-sub">${esc(t.subject)} · ${esc(t.level)} 级教师 · ${state.dataMode === "real" ? "真实数据" : "演示数据"}</div>
            </div>
            <span class="hero-tag">${esc(t.level)} 级</span>
          </div>
          <div class="hero-stats">
            <div><div class="hero-stat-label">待回执</div><div class="hero-stat-val">${pending.length}</div></div>
            <div><div class="hero-stat-label">待上课</div><div class="hero-stat-val">${upcoming.length}</div></div>
            <div><div class="hero-stat-label">赠课额度</div><div class="hero-stat-val">${t.giftCredits}</div></div>
          </div>
        </div>

        ${pending.length > 0 ? `
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">待提交回执</h3>
              <button class="btn btn-primary btn-xs" data-action="jump-teacher-tab" data-tab="receipts">立即处理</button>
            </div>
            <div class="list-stack">
              ${pending.map((b) => `
                <div class="row-card static" style="padding:10px 12px;">
                  <div class="row-main">
                    <div class="row-title">${esc(b.lessonTitle)} <span class="pill pill-amber">待回执</span></div>
                    <div class="row-meta num">${esc(b.studentName)} · ${esc(b.dateTime)}</div>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">近期预约课表</h3>
            <span class="section-meta num">${upcoming.length} 节</span>
          </div>
          <div class="list-stack">
            ${upcoming.map((b) => `
              <div class="row-card static" style="padding:10px 12px;">
                <div class="row-main">
                  <div class="row-title">${esc(b.lessonTitle)} <span class="pill pill-blue">${esc(b.creditType)}</span></div>
                  <div class="row-meta num">学生：${esc(b.studentName)} · ${esc(b.dateTime)}</div>
                </div>
                <span class="pill pill-teal">已确认</span>
              </div>
            `).join("")}
            ${upcoming.length === 0 ? `<div class="empty-desc">近期暂无待上课预约。</div>` : ""}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">已发回执与回放状态</h3>
            <span class="section-meta num">${completed.length} 节</span>
          </div>
          <div class="list-stack">
            ${completed.map((b) => `
              <div class="row-card static" style="padding:10px 12px;">
                <div class="row-main">
                  <div class="row-title">${esc(b.lessonTitle)}</div>
                  <div class="row-meta num">${esc(b.studentName)} · 回放有效至 ${esc(b.replayExpireDate)}</div>
                </div>
                <span class="pill pill-teal">剩 ${b.replayDaysLeft} 天</span>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sub === "receipts") {
      if (pending.length === 0) {
        return `
          <div class="card">
            <div class="empty-state">
              <div class="pill pill-teal">全部完成</div>
              <div class="empty-title">暂无待提交回执</div>
              <div class="empty-desc">所有已完课课程均已提交回执，回放保留 7 天。</div>
            </div>
          </div>
        `;
      }
      const target = pending.find((b) => b.id === state.selectedReceiptBookingId) || pending[0];
      state.selectedReceiptBookingId = target.id;
      return `
        <div class="section-bar">
          <h3 class="section-heading">待回执课程</h3>
          <span class="section-meta num">${pending.length} 节待提交</span>
        </div>

        <div class="card">
          <div class="card-header" style="margin-bottom:8px;">
            <div>
              <h3 class="card-title">${esc(target.lessonTitle)}</h3>
              <div class="card-subtitle num">${esc(target.studentName)} · ${esc(target.dateTime)} · ${esc(target.creditType)}</div>
            </div>
            <span class="pill pill-amber">待回执</span>
          </div>

          <div class="notice teal" style="margin-bottom:12px;">提交后回放自发送起保留 7 天，全部字段为必填项。</div>
          <div class="field-error" id="receipt-error"></div>

          <div class="form-group">
            <label class="form-label">出勤状态<span class="req-star">*</span></label>
            <select class="select" id="rcp-attendance">
              <option value="正常完课">正常完课</option>
              <option value="迟到完课">迟到完课</option>
              <option value="中途重连完课">中途重连完课</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">回放链接<span class="req-star">*</span></label>
            <input class="input" id="rcp-url" type="text" placeholder="请输入云录制链接" />
          </div>
          <div class="form-group">
            <label class="form-label">提取码<span class="req-star">*</span></label>
            <input class="input" id="rcp-code" type="text" maxlength="8" placeholder="例如：4829" />
          </div>
          <div class="form-group">
            <label class="form-label">课堂内容总结<span class="req-star">*</span></label>
            <textarea class="textarea" id="rcp-summary" placeholder="填写本节课核心知识点与讲解进度"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">学生课堂反馈<span class="req-star">*</span></label>
            <textarea class="textarea" id="rcp-feedback" placeholder="填写掌握情况、亮点与需加强处"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">课后作业 / 下一步建议<span class="req-star">*</span></label>
            <textarea class="textarea" id="rcp-homework" placeholder="填写具体练习任务或下节课衔接重点"></textarea>
          </div>
          <button class="btn btn-primary btn-block" id="submit-receipt-btn" data-action="submit-receipt" data-booking-id="${target.id}">提交回执（回放保留 7 天）</button>
        </div>
      `;
    }

    if (sub === "students") {
      // Teacher view: total credits ONLY, NEVER expose admin append logs!
      const linked = modeStudents().filter((s) => s.packages.some((p) => p.teacherId === t.id));
      const incoming = modeBookingRequests().filter((r) => r.teacherId === t.id);
      const pendingIn = incoming.filter((r) => r.status === "pending").length;
      const myCompReqs = modeCompRequests().filter((r) => r.teacherId === t.id);
      return `
        <div class="section-bar">
          <h3 class="section-heading">我的学生</h3>
          <span class="section-meta num">${linked.length} 人</span>
        </div>

        <div class="seg-control">
          <button class="seg-btn ${state.teacherStudentsTab === "list" ? "active" : ""}" data-teacher-stu-tab="list">学生列表 <span class="seg-count">${linked.length}</span></button>
          <button class="seg-btn ${state.teacherStudentsTab === "requests" ? "active" : ""}" data-teacher-stu-tab="requests">收到的申请 ${pendingIn > 0 ? `<span class="seg-count" style="background:#FEE2E2;color:#991B1B;">${pendingIn}</span>` : `<span class="seg-count">${incoming.length}</span>`}</button>
        </div>

        ${state.teacherStudentsTab === "requests" ? `
          <div class="list-stack">
            ${incoming.map((req) => `
              <div class="card card-tight">
                <div class="card-header" style="margin-bottom:6px;">
                  <div>
                    <div class="row-title">${esc(req.studentName)} <span class="pill ${req.type === "试课申请" ? "pill-blue" : "pill-teal"}">${esc(req.type)}</span></div>
                    <div class="row-meta num">${esc(req.subject)} · 期望时间 ${esc(req.requestedTime)}</div>
                  </div>
                  <span class="pill ${req.status === "pending" ? "pill-amber" : req.status === "accepted" ? "pill-teal" : "pill-gray"}">
                    ${req.status === "pending" ? "待处理" : req.status === "accepted" ? "已同意" : "已婉拒"}
                  </span>
                </div>
                <div style="font-size:12px;color:var(--text-2);margin-bottom:8px;">${esc(req.note || "无附加备注")}</div>
                ${req.status === "declined" && req.declineReason ? `<div class="notice rose" style="padding:6px 8px;margin-bottom:6px;">婉拒原因：${esc(req.declineReason)}</div>` : ""}
                ${req.status === "pending" ? `
                  <div class="action-wrap">
                    <button class="btn btn-primary btn-xs" data-action="accept-booking-req" data-id="${req.id}">同意</button>
                    <button class="btn btn-danger-soft btn-xs" data-action="open-decline-req-modal" data-id="${req.id}">婉拒</button>
                  </div>
                ` : ""}
              </div>
            `).join("")}
            ${incoming.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无收到的试课/约课申请</div></div></div>` : ""}
          </div>
        ` : `
          <div class="notice">展示学生当前可用课时。试课后可标记转化或申请补偿课时。</div>
          <div class="list-stack">
            ${linked.map((s) => {
              const pkgs = s.packages.filter((p) => p.teacherId === t.id);
              const tTri = pkgs.reduce((a, p) => a + p.trialCredits, 0);
              const tCmp = pkgs.reduce((a, p) => a + p.compCredits, 0);
              const tReg = pkgs.reduce((a, p) => a + p.regularCredits, 0);
              const stCompReqs = myCompReqs.filter((r) => r.studentId === s.id);
              return `
                <div class="card card-tight">
                  <div class="card-header" style="margin-bottom:8px;">
                    <div class="row-left">
                      <div class="avatar sm blue">${esc(s.name.slice(0, 1))}</div>
                      <div>
                        <div class="row-title">${esc(s.name)} <span class="pill pill-gray">${esc(s.grade)}</span> <span class="pill ${s.converted ? "pill-teal" : "pill-amber"}">${s.converted ? "已转化" : "试课中"}</span></div>
                        <div class="row-meta">${esc(t.subject)}课程 · 有效期至 ${esc(s.validUntil)}</div>
                      </div>
                    </div>
                  </div>
                  <div class="stat-strip">
                    <div class="stat-tile"><div class="stat-num">${tTri}</div><div class="stat-lbl">试课额度</div></div>
                    <div class="stat-tile amber"><div class="stat-num">${tCmp}</div><div class="stat-lbl">补偿试课额度</div></div>
                    <div class="stat-tile accent"><div class="stat-num">${tReg}</div><div class="stat-lbl">正课课时</div></div>
                  </div>
                  <div class="action-wrap" style="margin-top:8px;">
                    <button class="btn btn-soft btn-xs" data-action="open-comp-req-modal" data-student-id="${s.id}">申请补课</button>
                    <button class="btn ${s.converted ? "btn-outline" : "btn-primary"} btn-xs" data-action="toggle-student-converted" data-student-id="${s.id}">
                      ${s.converted ? "撤销转化" : "标记已转化"}
                    </button>
                  </div>
                  ${stCompReqs.length > 0 ? `
                    <div style="margin-top:8px;display:flex;flex-direction:column;gap:5px;">
                      ${stCompReqs.slice(0, 2).map((cr) => `
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;background:var(--surface-muted);border-radius:8px;padding:6px 8px;font-size:11.5px;">
                          <span>补偿申请：${esc(cr.reason)} +${cr.qty} 节（${cr.status === "pending" ? "审批中" : cr.status === "approved" ? "已发放" : cr.status === "withdrawn" ? "已撤回" : "已驳回"}）</span>
                          ${cr.status === "pending" ? `<button class="btn btn-danger-soft btn-xs" data-action="withdraw-comp-req" data-id="${cr.id}">撤回</button>` : ""}
                        </div>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        `}
      `;
    }

    const vLinks = t.videoLinks || [];
    const highlights = t.highlights || [];
    if (!state.teacherProfileEditing) {
      return `
        <div class="section-bar">
          <h3 class="section-heading">我的资料</h3>
          <button class="btn btn-primary btn-xs" data-action="edit-teacher-profile">编辑资料</button>
        </div>
        <div class="card profile-hero-card">
          ${renderTeacherShowcaseBody(t)}
        </div>
      `;
    }

    return `
      <div class="section-bar">
        <h3 class="section-heading">编辑资料</h3>
        <button class="btn btn-outline btn-xs" data-action="cancel-teacher-profile">取消</button>
      </div>

      <div class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <h3 class="card-title">形象展示与本地上传</h3>
          <span class="pill pill-gray">PNG/JPG/WebP ≤ 2MB</span>
        </div>
        <div class="upload-row">
          <div class="upload-box">
            ${t.avatarUrl ? `<img class="upload-preview-avatar" src="${esc(t.avatarUrl)}" alt="头像预览" />` : `<div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>`}
            <div style="font-size:12px;font-weight:600;">头像</div>
            <label class="btn btn-soft btn-xs" style="cursor:pointer;">上传头像<input class="upload-file-input" type="file" accept="image/png,image/jpeg,image/webp" id="tch-avatar-input" /></label>
          </div>
          <div class="upload-box">
            ${t.portraitUrl ? `<img class="upload-preview-portrait" src="${esc(t.portraitUrl)}" alt="形象照预览" />` : `<div class="upload-preview-portrait" style="display:flex;align-items:center;justify-content:center;color:var(--text-3);font-size:11.5px;background:#fff;">未上传形象照</div>`}
            <div style="font-size:12px;font-weight:600;">形象照</div>
            <label class="btn btn-soft btn-xs" style="cursor:pointer;">上传形象照<input class="upload-file-input" type="file" accept="image/png,image/jpeg,image/webp" id="tch-portrait-input" /></label>
          </div>
        </div>
        <div class="field-error" id="tch-upload-error"></div>
      </div>

      <div class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <h3 class="card-title">基础与背景信息</h3>
          <span class="pill pill-blue">${esc(t.level)} 级</span>
        </div>
        <div class="form-group"><label class="form-label">教师姓名</label><input class="input" id="prof-name" type="text" value="${esc(t.name)}" /></div>
        <div class="form-group"><label class="form-label">主授科目</label><input class="input" id="prof-subject" type="text" value="${esc(t.subject)}" /></div>
        <div class="form-group"><label class="form-label">院校专业与学历</label><input class="input" id="prof-education" type="text" value="${esc(t.education || "")}" /></div>
        <div class="form-group"><label class="form-label">教龄与累计辅导概览</label><input class="input" id="prof-experience" type="text" value="${esc(t.experienceSummary || "")}" /></div>
        <div class="form-group"><label class="form-label">授课年级（斜杠或逗号分隔）</label><input class="input" id="prof-grades" type="text" value="${esc((t.grades || []).join("、"))}" /></div>
        <div class="form-group"><label class="form-label">优势标签（逗号分隔）</label><input class="input" id="prof-tags" type="text" value="${esc((t.tags || []).join("、"))}" /></div>
        <div class="form-group"><label class="form-label">个人简介</label><textarea class="textarea" id="prof-intro">${esc(t.intro || "")}</textarea></div>
        <div class="form-group"><label class="form-label">教学风格与适合学生画像</label><textarea class="textarea" id="prof-teaching-style">${esc(t.teachingStyle || "")}</textarea></div>
        <div class="form-group"><label class="form-label">可预约时段偏好</label><input class="input" id="prof-available-slots" type="text" value="${esc(t.availableSlots || "")}" /></div>
      </div>

      <div class="card">
        <div class="card-header" style="margin-bottom:8px;"><h3 class="card-title">核心优势亮点</h3><span class="section-meta num">${highlights.length} 条</span></div>
        <div class="list-stack" style="margin-bottom:10px;">
          ${highlights.map((h, idx) => `<div class="editable-row-item"><span>${esc(h)}</span><button class="btn btn-danger-soft btn-xs" data-action="delete-teacher-highlight" data-idx="${idx}">删除</button></div>`).join("")}
          ${highlights.length === 0 ? `<div class="empty-desc">暂无核心优势亮点，请在下方添加。</div>` : ""}
        </div>
        <div class="form-group" style="margin-bottom:8px;"><input class="input" id="new-highlight-text" type="text" placeholder="例如：每节课输出专属错题复盘清单" /></div>
        <button class="btn btn-soft btn-block" data-action="add-teacher-highlight">添加优势亮点</button>
      </div>

      <div class="card">
        <div class="card-header" style="margin-bottom:8px;"><h3 class="card-title">授课视频链接</h3><span class="section-meta num">${vLinks.length} 条</span></div>
        <div class="list-stack" style="margin-bottom:10px;">
          ${vLinks.map((v) => `<div class="video-link-card"><div class="video-link-info"><div class="video-link-title">${esc(v.title)}</div><div class="video-link-meta num">已关联试讲视频链接 · ${esc(v.addedAt || TODAY)}</div></div><button class="btn btn-danger-soft btn-xs" data-action="delete-teacher-video" data-id="${v.id}">删除</button></div>`).join("")}
          ${vLinks.length === 0 ? `<div class="empty-desc">暂无授课视频链接，请在下方添加。</div>` : ""}
        </div>
        <div class="field-error" id="tch-video-error"></div>
        <div class="form-group"><label class="form-label">视频标题<span class="req-star">*</span></label><input class="input" id="new-video-title" type="text" placeholder="例如：二次函数压轴题 8 分钟试讲" /></div>
        <div class="form-group"><label class="form-label">试讲视频链接<span class="req-star">*</span></label><input class="input" id="new-video-url" type="url" placeholder="https://meeting.tencent.com/..." /></div>
        <button class="btn btn-soft btn-block" data-action="add-teacher-video">添加授课视频链接</button>
      </div>

      <div class="btn-row" style="margin-bottom:8px;">
        <button class="btn btn-outline" style="flex:1;" data-action="cancel-teacher-profile">取消</button>
        <button class="btn btn-primary" style="flex:2;" data-action="save-teacher-profile">保存</button>
      </div>
    `;
  }

  function renderTeacherShowcaseBody(t) {
    const vLinks = t.videoLinks || [];
    const highlights = t.highlights || [];
    const cases = t.cases || [];
    const themePool = ["theme-math", "theme-eng", "theme-phy"];
    return `
      <div class="profile-hero-top">
        ${t.avatarUrl
          ? `<img class="upload-preview-avatar" src="${esc(t.avatarUrl)}" alt="教师头像" />`
          : `<div class="avatar ${esc(t.avatarBg)}" style="width:56px;height:56px;font-size:22px;">${esc(t.name.slice(0, 1))}</div>`}
        <div class="row-main">
          <div class="row-title" style="font-size:17px;">${esc(t.name)} <span class="pill pill-blue">${esc(t.level)} 级</span> <span class="pill pill-teal">${esc(t.subject)}</span></div>
          <div class="row-meta" style="margin-top:3px;">${esc(t.school || "青伴课堂认证教师")}</div>
        </div>
      </div>
      ${t.portraitUrl ? `<img class="profile-portrait-showcase" src="${esc(t.portraitUrl)}" alt="教师形象照" style="margin-top:10px;" />` : ""}
      <div class="showcase-meta-strip" style="margin-top:10px;">
        ${t.education ? `<div class="showcase-meta-line"><span class="showcase-meta-k">学历</span><span>${esc(t.education)}</span></div>` : ""}
        ${t.experienceSummary ? `<div class="showcase-meta-line"><span class="showcase-meta-k">履历</span><span>${esc(t.experienceSummary)}</span></div>` : ""}
      </div>
      <div class="tag-row" style="margin-top:10px;">
        ${(t.tags || []).map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}
        ${(t.grades || []).map((g) => `<span class="tag">${esc(g)}</span>`).join("")}
      </div>
      <div class="showcase-section-lbl">个人简介</div>
      <div class="profile-bio-box">${esc(t.intro || "暂无教学简介。")}</div>
      ${t.teachingStyle ? `<div class="showcase-section-lbl">教学风格与适合学生</div><div class="profile-bio-box">${esc(t.teachingStyle)}</div>` : ""}
      ${highlights.length > 0 ? `<div class="showcase-section-lbl">核心优势亮点 <span class="section-meta num">${highlights.length} 条</span></div><div class="highlight-list">${highlights.map((h) => `<div class="highlight-item"><span class="highlight-dot"></span><span>${esc(h)}</span></div>`).join("")}</div>` : ""}
      ${cases.length > 0 ? `<div class="showcase-section-lbl">辅导案例</div><div class="list-stack">${cases.map((c) => `<div class="case-card"><div class="case-top"><span>${esc(c.studentTag)}</span><span class="pill pill-gray">${esc(c.period)}</span></div><div class="case-outcome">${esc(c.outcome)}</div></div>`).join("")}</div>` : ""}
      ${t.availableSlots ? `<div class="showcase-section-lbl">可预约时段偏好</div><div class="slot-banner">${esc(t.availableSlots)}</div>` : ""}
      <div class="showcase-section-lbl">授课视频展示 <span class="section-meta num">${vLinks.length} 条</span></div>
      ${vLinks.length > 0 ? `<div class="profile-video-grid">${vLinks.map((v, idx) => `<button class="profile-video-card" style="text-align:left;padding:0;cursor:pointer;" data-action="copy-teacher-video" data-title="${esc(v.title)}" data-url="${esc(v.url)}"><div class="video-thumb ${themePool[idx % themePool.length]}"><div class="video-thumb-top"><span class="thumb-badge">${esc(t.subject)} · 试讲视频</span><span class="thumb-countdown">点击复制链接</span></div><div class="thumb-play">${ICONS.play}</div><div class="thumb-bottom"><div class="thumb-title">${esc(v.title)}</div><div class="thumb-dur">${esc(v.addedAt || TODAY)}</div></div></div></button>`).join("")}</div>` : `<div class="empty-desc">暂未上传授课视频。</div>`}
    `;
  }

  /* ---------------- STUDENT ROLE ---------------- */
  function renderStudentView() {
    const sub = state.subnav.student;
    const s = currentStudent();
    if (!s) {
      return `<div class="card"><div class="empty-state"><div class="empty-title">当前${state.dataMode === "real" ? "真实" : "演示"}数据暂无可用学生</div><div class="empty-desc">可切换顶部数据模式或在管理端查看。</div></div></div>`;
    }
    const bookings = modeBookings().filter((b) => b.studentId === s.id);
    const replays = bookings.filter((b) => b.status === "completed_replay");
    const upcoming = bookings.filter((b) => b.status === "upcoming");

    const allModeStudents = modeStudents();
    const creditSum = studentCreditSummary(s);
    const stuSwitcherBar = allModeStudents.length > 1 ? `
      <div class="stu-switcher" aria-label="切换学生视角">
        ${allModeStudents.filter((st) => ["stu_05", "stu_06", "stu_01"].includes(st.id) || st.id === s.id).map((st) => {
          const sm = studentCreditSummary(st);
          const tag = !sm.converted ? "试课中" : sm.regular > 0 ? "正式学员" : "待开正课";
          return `<button class="chip ${st.id === s.id ? "active" : ""}" data-action="switch-student-perspective" data-student-id="${st.id}">${esc(st.name)} · ${tag}</button>`;
        }).join("")}
      </div>
    ` : "";

    if (sub === "book") {
      const subjects = ["全部", "数学", "英语", "物理"];
      const list = modeTeachers().filter((t) => t.status === "active" && t.listed !== false && (state.studentSubjectFilter === "全部" || t.subject === state.studentSubjectFilter));
      return `
        <div class="section-bar">
          <h3 class="section-heading">预约老师</h3>
          <span class="section-meta">${esc(s.name)} · ${esc(s.grade)}</span>
        </div>

        ${stuSwitcherBar}

        ${!creditSum.canBookRegular ? `
          <div class="gate-banner gate-compact" id="regular-gate-banner">
            ${!creditSum.converted ? "试课中：暂未开通正课预约" : "已转化，待教务发放正课额度"}
          </div>
        ` : ""}

        <div class="chip-row">
          ${subjects.map((sb) => `<button class="chip ${state.studentSubjectFilter === sb ? "active" : ""}" data-subject-filter="${sb}">${sb}</button>`).join("")}
        </div>

        <div class="list-stack">
          ${list.map((t) => `
            <div class="teacher-showcase" data-teacher-card="${t.id}">
              <div class="row-left" style="cursor:pointer;" data-action="open-teacher-showcase" data-teacher-id="${t.id}">
                <div class="avatar ${esc(t.avatarBg)}">${teacherAvatarInner(t)}</div>
                <div class="row-main">
                  <div class="row-title">${esc(t.name)} <span class="pill pill-blue">${esc(t.level)} 级</span> <span class="pill pill-teal">${esc(t.subject)}</span></div>
                  <div class="row-meta">${esc(t.school)}</div>
                </div>
                <button class="btn btn-outline btn-xs" style="flex-shrink:0;" data-action="open-teacher-showcase" data-teacher-id="${t.id}">查看主页</button>
              </div>
              <div class="row-meta" style="color:var(--text-2);font-size:12.5px;">${esc(t.intro)}</div>
              <div class="tag-row">${t.tags.map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}${t.grades.slice(0, 2).map((g) => `<span class="tag">${esc(g)}</span>`).join("")}</div>
              <div class="btn-row">
                <button class="btn btn-soft btn-sm" data-action="open-book-modal" data-teacher-id="${t.id}" data-credit-type="试课额度">预约试课</button>
                <button class="btn btn-primary btn-sm" ${creditSum.canBookRegular ? "" : "disabled"} data-action="open-book-modal" data-teacher-id="${t.id}" data-credit-type="正课课时">预约正课</button>
              </div>
            </div>
          `).join("")}
          ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无可选老师</div></div></div>` : ""}
        </div>
      `;
    }

    if (sub === "courses") {
      // Student view: matched regular-course teachers ONLY, 4 exact metrics, NO 试课预约, NEVER expose admin append logs!
      const matchedPkgs = (s.packages || []).filter((p) => p.teacherId && ((p.totalRegular || 0) > 0 || (p.regularCredits || 0) > 0));
      return `
        <div class="section-bar">
          <h3 class="section-heading">我的课程与已匹配老师</h3>
          <span class="section-meta">${esc(s.name)} · ${esc(s.grade)}</span>
        </div>

        ${stuSwitcherBar}

        <div class="list-stack">
          ${matchedPkgs.map((p) => {
            const tch = getTeacher(p.teacherId);
            const matchedRec = tch && (tch.regularRecords || []).find((r) => r.studentId === s.id);
            const totalPkg = p.totalRegular || 0;
            const bonusBal = p.compCredits || 0;
            const usedLessons = matchedRec ? matchedRec.completedCount : Math.max(0, totalPkg - (p.regularCredits || 0));
            const remainingLessons = p.regularCredits || 0;
            const stLabel = PKG_STATUS_LABEL[p.status] || p.status;
            return `
              <div class="card card-tight matched-teacher-card">
                <div class="card-header" style="margin-bottom:8px;">
                  <div class="row-left">
                    ${tch ? `<div class="avatar ${esc(tch.avatarBg)}">${teacherAvatarInner(tch)}</div>` : ""}
                    <div class="row-main">
                      <div class="row-title">${esc(tch ? tch.name : "待分配")} <span class="pill pill-teal">${esc(p.subject)}</span>${tch ? ` <span class="pill pill-blue">${esc(tch.level)} 级</span>` : ""}</div>
                      <div class="row-meta num">有效期至 ${esc(p.validUntil)} · ${esc(stLabel)}</div>
                    </div>
                  </div>
                </div>
                <div class="metric-grid-4">
                  <div class="metric-cell"><div class="metric-val">${totalPkg}</div><div class="metric-lbl">课程包总额</div></div>
                  <div class="metric-cell amber"><div class="metric-val">${bonusBal}</div><div class="metric-lbl">赠课余额</div></div>
                  <div class="metric-cell"><div class="metric-val">${usedLessons}</div><div class="metric-lbl">已上课时</div></div>
                  <div class="metric-cell accent"><div class="metric-val">${remainingLessons}</div><div class="metric-lbl">剩余课时</div></div>
                </div>
                <div style="margin-top:10px;">
                  <button class="btn btn-primary btn-sm btn-block" ${creditSum.canBookRegular ? "" : "disabled"} data-action="open-book-modal" data-teacher-id="${esc(p.teacherId)}" data-credit-type="正课课时">约课</button>
                </div>
              </div>
            `;
          }).join("")}
          ${matchedPkgs.length === 0 ? `
            <div class="card">
              <div class="empty-state">
                <div class="empty-title">暂无已匹配的正课老师</div>
                <div class="empty-desc">${!creditSum.converted ? "开通正课后，为你匹配的老师会显示在这里。" : "已转为正式学员，开通正课额度后即可在此约课。"}</div>
              </div>
            </div>
          ` : ""}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">待上课预约</h3>
            <span class="section-meta num">${upcoming.length} 节</span>
          </div>
          <div class="list-stack">
            ${upcoming.map((b) => `
              <div class="row-card static" style="padding:10px 12px;">
                <div class="row-main">
                  <div class="row-title">${esc(b.lessonTitle)} <span class="pill pill-blue">${esc(b.creditType)}</span></div>
                  <div class="row-meta num">${esc(b.teacherName)} · ${esc(b.dateTime)}</div>
                </div>
                <button class="btn btn-danger-soft btn-xs" data-action="cancel-booking" data-id="${b.id}">取消</button>
              </div>
            `).join("")}
            ${upcoming.length === 0 ? `<div class="empty-desc">暂无待上课预约，去「约课」页选择时段吧。</div>` : ""}
          </div>
        </div>
      `;
    }

    if (sub === "replays") {
      return `
        <div class="section-bar">
          <h3 class="section-heading">课堂回放</h3>
          <span class="section-meta">回执发送后 7 天内可看</span>
        </div>
        <div class="replay-grid">
          ${replays.map((b) => `
            <button class="video-card" data-action="open-replay-modal" data-booking-id="${b.id}">
              <div class="video-thumb ${esc(b.coverTheme || "theme-math")}">
                <div class="video-thumb-top">
                  <span class="thumb-badge">${esc(b.subject)} · ${esc(b.teacherName)}</span>
                  <span class="thumb-countdown">剩余 ${b.replayDaysLeft} 天有效</span>
                </div>
                <div class="thumb-play">${ICONS.play}</div>
                <div class="thumb-bottom">
                  <div class="thumb-title">${esc(b.lessonTitle)}</div>
                  <div class="thumb-dur">${esc(b.duration || "60 分钟")}</div>
                </div>
              </div>
              <div class="video-body">
                <div>
                  <div class="video-meta-title">${esc(b.subject)} · ${esc(b.teacherName)}</div>
                  <div class="video-meta-sub num">${esc(b.dateTime)} · 点击复制链接与提取码</div>
                </div>
                <span class="pill pill-teal">回放</span>
              </div>
            </button>
          `).join("")}
          ${replays.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无有效回放</div></div></div>` : ""}
        </div>
      `;
    }

    const myReceipts = bookings.filter((b) => b.status === "completed_replay");
    const pendingConfirms = myReceipts.filter((b) => (b.studentConfirmStatus || "pending") === "pending").length;
    const myComplaints = modeComplaints().filter((c) => c.studentId === s.id);
    return `
      <div class="section-bar">
        <h3 class="section-heading">回执确认</h3>
        <span class="section-meta num">待确认 ${pendingConfirms} 节</span>
      </div>
      ${stuSwitcherBar}
      <div class="notice teal" style="margin-bottom:10px;">收到回执后请选择：<strong>确认无误</strong>，或 <strong>投诉建议</strong>（将反馈给教务跟进）。</div>

      <div class="list-stack">
        ${myReceipts.map((b) => {
          const st = b.studentConfirmStatus || "pending";
          const picked = state.receiptConfirmChoice[b.id] || "normal";
          return `
            <div class="card card-tight">
              <div class="card-header" style="margin-bottom:6px;">
                <div>
                  <div class="row-title">${esc(b.lessonTitle)}</div>
                  <div class="row-meta num">${esc(b.teacherName)} · ${esc(b.subject)} · ${esc(b.dateTime)}</div>
                </div>
                <span class="pill ${st === "pending" ? "pill-amber" : st === "normal" ? "pill-teal" : "pill-rose"}">
                  ${st === "pending" ? "待确认" : st === "normal" ? "已确认无误" : "已提交投诉建议"}
                </span>
              </div>
              <div style="margin-bottom:8px;">
                <button class="btn btn-outline btn-xs" data-action="open-replay-modal" data-booking-id="${b.id}">查看 16:9 回放与提取码</button>
              </div>
              ${st === "pending" ? `
                <div class="choice-grid">
                  <button class="choice-btn normal ${picked === "normal" ? "active" : ""}" data-action="pick-receipt-choice" data-booking-id="${b.id}" data-choice="normal">正常回执</button>
                  <button class="choice-btn complaint ${picked === "complaint" ? "active" : ""}" data-action="pick-receipt-choice" data-booking-id="${b.id}" data-choice="complaint">投诉建议</button>
                </div>
                <div class="field-error" id="rcp-confirm-err-${b.id}"></div>
                <textarea class="textarea" id="rcp-confirm-note-${b.id}" style="min-height:60px;margin-bottom:8px;" placeholder="${picked === "normal" ? "可选填写学习收获或确认备注" : "请描述具体问题或改进建议（必填）"}"></textarea>
                <button class="btn btn-primary btn-block btn-sm" data-action="submit-receipt-confirm" data-booking-id="${b.id}">
                  ${picked === "normal" ? "确认正常回执" : "提交投诉建议"}
                </button>
              ` : `
                <div class="notice" style="padding:7px 9px;font-size:12px;">
                  <div><strong>确认结果：</strong>${st === "normal" ? "正常回执" : "投诉建议"} · ${esc(b.studentConfirmedAt || "")}</div>
                  ${b.studentConfirmNote ? `<div style="margin-top:3px;">${esc(b.studentConfirmNote)}</div>` : ""}
                </div>
              `}
            </div>
          `;
        }).join("")}
        ${myReceipts.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无待确认回执</div><div class="empty-desc">老师完成授课并提交回执后将自动出现在这里。</div></div></div>` : ""}
      </div>

      <div class="card" style="margin-top:12px;">
        <div class="card-header">
          <h3 class="card-title">我的投诉建议记录</h3>
          <span class="section-meta num">${myComplaints.length} 条</span>
        </div>
        <div class="list-stack">
          ${myComplaints.map((c) => `
            <div class="notice">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>${esc(c.category)} · ${esc(c.teacherName)}</strong>
                <span class="pill ${c.status === "已办结" ? "pill-teal" : "pill-amber"}">${esc(c.status)}</span>
              </div>
              <div class="row-meta">${esc(c.courseLabel)}</div>
              <div style="margin:4px 0 6px;font-size:12px;">${esc(c.description)}</div>
              ${c.status !== "已办结" ? `<button class="btn btn-danger-soft btn-xs" data-action="withdraw-complaint" data-id="${c.id}">撤回投诉</button>` : ""}
            </div>
          `).join("")}
          ${myComplaints.length === 0 ? `<div class="empty-desc">暂无投诉建议记录。</div>` : ""}
        </div>
      </div>
    `;
  }

  /* ---------------- MODALS & DRAWERS ---------------- */
  function csvEscape(val) {
    const s = val == null ? "" : String(val);
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function buildExportCsv(withBom) {
    const rows = getFilteredDataRecords();
    const header = ["编号", "数据类型", "业务模块", "名称", "状态", "异常或说明", "更新时间"];
    const lines = rows.map((r) => [
      r.refId || r.id,
      POOL_NAMES[r.pool] || r.pool,
      r.collection,
      r.title,
      r.status,
      r.issueType || r.detail || "",
      r.updatedAt
    ].map(csvEscape).join(","));
    const body = [header.join(","), ...lines].join("\r\n");
    return (withBom ? "\uFEFF" : "") + body;
  }

  function buildExportText() {
    const rows = getFilteredDataRecords();
    if (state.exportFormat === "json") {
      return JSON.stringify(rows.map((r) => ({
        编号: r.refId || r.id,
        数据类型: POOL_NAMES[r.pool] || r.pool,
        业务模块: r.collection,
        名称: r.title,
        状态: r.status,
        异常或说明: r.issueType || r.detail || "",
        更新时间: r.updatedAt
      })), null, 2);
    }
    return buildExportCsv(false);
  }

  function downloadExportCsv() {
    const csv = buildExportCsv(true);
    const filename = `青伴课堂_数据列表_${TODAY}.csv`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已生成下载：${filename}`);
  }

  function renderModal() {
    const root = document.getElementById("modal-root");
    if (!state.modal) {
      root.innerHTML = "";
      return;
    }

    const m = state.modal;
    let body = "";

    if (m.type === "confirm-modal") {
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(m.title)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">取消</button>
        </div>
        <div class="notice ${m.danger ? "rose" : "amber"}" style="margin-bottom:14px;">${esc(m.desc)}</div>
        <div class="btn-row">
          <button class="btn btn-outline" data-action="close-modal">取消</button>
          <button class="btn ${m.danger ? "btn-danger" : "btn-primary"}" id="confirm-modal-ok-btn" data-action="confirm-modal-ok">${esc(m.confirmLabel)}</button>
        </div>
      `;
    } else if (m.type === "expiry-modal") {
      const a = getAccount(m.id);
      const isDateVal = /^\d{4}-\d{2}-\d{2}$/.test(a.validUntil) ? a.validUntil : addDays(TODAY, 90);
      body = `
        <div class="modal-header">
          <div class="modal-title">调整账号有效期 · ${esc(a.name)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-row" style="margin-bottom:10px;">
          <span class="kv-key">当前有效期</span>
          <span class="kv-val num">${esc(a.validUntil)}</span>
        </div>
        <div class="form-label" style="margin-bottom:6px;">快捷预设</div>
        <div class="preset-row">
          <button class="preset-btn" data-action="pick-expiry-preset" data-days="30">30天</button>
          <button class="preset-btn" data-action="pick-expiry-preset" data-days="90">90天</button>
          <button class="preset-btn" data-action="pick-expiry-preset" data-days="180">180天</button>
          <button class="preset-btn" data-action="pick-expiry-preset" data-days="forever">长期有效</button>
        </div>
        <div class="form-group">
          <label class="form-label">自定义到期日期</label>
          <input class="input" id="expiry-date-input" type="date" value="${esc(isDateVal)}" />
        </div>
        <div class="form-group">
          <label class="form-label">备注说明</label>
          <input class="input" id="expiry-note-input" type="text" placeholder="例如：续期沟通完成 / 教务统一顺延" />
        </div>
        <button class="btn btn-primary btn-block" id="save-expiry-btn" data-action="save-expiry" data-id="${a.id}">保存有效期</button>
      `;
    } else if (m.type === "create-account-modal") {
      body = `
        <div class="modal-header">
          <div class="modal-title">新建账号（${state.dataMode === "real" ? "真实" : "演示"}）</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="field-error" id="create-account-error"></div>
        <div class="form-group">
          <label class="form-label">姓名<span class="req-star">*</span></label>
          <input class="input" id="new-acc-name" type="text" placeholder="请输入姓名" />
        </div>
        <div class="form-group">
          <label class="form-label">身份（禁创建/覆盖管理员）</label>
          <select class="select" id="new-acc-role">
            <option value="student">学生端账号</option>
            <option value="teacher">老师端账号</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">科目 / 年级范围</label>
          <input class="input" id="new-acc-subject" type="text" placeholder="例如：八年级 · 数学" />
        </div>
        <div class="form-group">
          <label class="form-label">有效期至</label>
          <input class="input" id="new-acc-expiry" type="date" value="${addDays(TODAY, 180)}" />
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-create-account">创建账号</button>
      `;
    } else if (m.type === "create-pkg-modal") {
      const s = getStudent(m.studentId);
      const teachers = modeTeachers().filter((t) => t.status === "active");
      body = `
        <div class="modal-header">
          <div class="modal-title">新建课程包/订单 · ${esc(s.name)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice amber" style="margin-bottom:10px;">规则：同一「学生 + 老师 + 科目」禁止重复新建第二个使用中课程包；已有时请直接走「追加录」。</div>
        <div class="field-error" id="create-pkg-error"></div>
        <div class="form-group">
          <label class="form-label">关联老师<span class="req-star">*</span></label>
          <select class="select" id="new-pkg-teacher">
            ${teachers.map((t) => `<option value="${t.id}" data-subject="${esc(t.subject)}">${esc(t.name)}（${esc(t.subject)} · ${esc(t.level)}级）</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">科目<span class="req-star">*</span></label>
          <select class="select" id="new-pkg-subject">
            <option value="数学">数学</option>
            <option value="英语">英语</option>
            <option value="物理">物理</option>
            <option value="语文">语文</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">课程包名称<span class="req-star">*</span></label>
          <input class="input" id="new-pkg-title" type="text" placeholder="例如：春季专题巩固包" />
        </div>
        <div class="btn-row-3" style="margin-bottom:10px;">
          <div>
            <label class="form-label">试课额度</label>
            <input class="input" id="new-pkg-trial" type="number" min="0" value="1" />
          </div>
          <div>
            <label class="form-label">补偿试课</label>
            <input class="input" id="new-pkg-comp" type="number" min="0" value="0" />
          </div>
          <div>
            <label class="form-label">正课课时</label>
            <input class="input" id="new-pkg-reg" type="number" min="0" value="8" />
          </div>
        </div>
        <button class="btn btn-primary btn-block" id="confirm-create-pkg-btn" data-action="confirm-create-pkg" data-student-id="${s.id}">确认建包</button>
      `;
    } else if (m.type === "regular-timeline") {
      const t = getTeacher(m.teacherId);
      const r = t && t.regularRecords.find((x) => x.studentId === m.studentId);
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(r ? r.studentName : "")} · 正课课次时间轴</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="stat-strip" style="margin-bottom:12px;">
          <div class="stat-tile"><div class="stat-num">${r ? r.completedCount : 0}</div><div class="stat-lbl">已上正课</div></div>
          <div class="stat-tile accent"><div class="stat-num">${r ? r.remainingRegular : 0}</div><div class="stat-lbl">剩余正课课时</div></div>
          <div class="stat-tile"><div class="stat-num" style="font-size:13px;padding-top:4px;">${esc(r ? r.receiptStatus : "")}</div><div class="stat-lbl">最近回执</div></div>
        </div>
        <div class="timeline">
          ${(r ? r.timeline : []).map((it) => `
            <div class="tl-item">
              <div class="tl-time">${esc(it.date)}</div>
              <div class="tl-title">${esc(it.topic)}</div>
              <div class="tl-note">${esc(it.status)}</div>
            </div>
          `).join("")}
        </div>
      `;
    } else if (m.type === "package-detail") {
      const found = findPackage(m.studentId, m.packageId);
      if (found) {
        const { student: s, pkg: p } = found;
        const tch = getTeacher(p.teacherId);
        const stLabel = PKG_STATUS_LABEL[p.status] || p.status;
        const pillCls = p.status === "active" ? "pill-teal" : p.status === "pending_close" ? "pill-amber" : p.status === "closed" ? "pill-gray" : "pill-rose";
        body = `
          <div class="modal-header">
            <div class="modal-title">课程包详情 · ${esc(p.subject)}</div>
            <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
          </div>

          <div class="notice" style="margin-bottom:10px;">
            <div class="pkg-status-bar">
              <strong style="color:var(--slate);">${esc(p.title)}</strong>
              <span class="pill ${pillCls}">${esc(stLabel)}</span>
            </div>
            <div class="kv-list">
              <div class="kv-row" style="padding:4px 0;"><span class="kv-key">建包编号</span><span class="kv-val num">${esc(p.packageId)}</span></div>
              <div class="kv-row" style="padding:4px 0;"><span class="kv-key">关联老师 / 科目</span><span class="kv-val">${esc(tch ? tch.name : "未分配")} · ${esc(p.subject)}</span></div>
              <div class="kv-row" style="padding:4px 0;"><span class="kv-key">原始录入记录（仅查看）</span><span class="kv-val num">试课 ${p.initialTrial} / 补偿 ${p.initialComp} / 正课 ${p.initialRegular}</span></div>
            </div>
            <div class="pkg-meta-grid">
              <div class="pkg-meta-item"><div class="num" id="pkg-total-trial">${p.totalTrial != null ? p.totalTrial : p.initialTrial}</div><div class="lbl">总试课额度</div></div>
              <div class="pkg-meta-item"><div class="num" id="pkg-total-comp">${p.totalComp != null ? p.totalComp : p.initialComp}</div><div class="lbl">总补偿试课</div></div>
              <div class="pkg-meta-item"><div class="num" id="pkg-total-reg">${p.totalRegular != null ? p.totalRegular : p.initialRegular}</div><div class="lbl">总正课课时</div></div>
            </div>
          </div>

          <div class="form-label" style="margin-bottom:6px;">当前剩余课时构成</div>
          <div class="stat-strip" style="margin-bottom:10px;">
            <div class="stat-tile"><div class="stat-num" id="pkg-trial-val">${p.trialCredits}</div><div class="stat-lbl">试课额度</div></div>
            <div class="stat-tile amber"><div class="stat-num" id="pkg-comp-val">${p.compCredits}</div><div class="stat-lbl">补偿试课额度</div></div>
            <div class="stat-tile accent"><div class="stat-num" id="pkg-reg-val">${p.regularCredits}</div><div class="stat-lbl">正课课时</div></div>
          </div>

          <div class="card card-tight" style="background:var(--surface-muted);margin-bottom:10px;">
            <div class="form-label" style="margin-bottom:6px;">追加课时（同步增减总课时）</div>
            <div class="btn-row" style="margin-bottom:8px;">
              <select class="select" id="append-credit-type">
                <option value="regularCredits">正课课时</option>
                <option value="compCredits">补偿试课额度</option>
                <option value="trialCredits">试课额度</option>
              </select>
              <input class="input" id="append-credit-qty" type="number" min="1" max="50" value="2" />
            </div>
            <input class="input" id="append-credit-note" type="text" placeholder="追加说明（如：寒假衔接 / 网络补偿）" style="margin-bottom:8px;" />
            <button class="btn btn-primary btn-block btn-sm" id="confirm-append-credit-btn" data-action="confirm-append-credit" data-student-id="${s.id}" data-package-id="${p.packageId}">确认追加并写入时间轴</button>
          </div>

          <div class="form-label" style="margin-bottom:6px;">状态与删除管理</div>
          <div class="action-wrap" style="margin-bottom:12px;">
            ${p.status === "active" ? `<button class="btn btn-amber-soft btn-xs" data-action="set-pkg-status" data-student-id="${s.id}" data-package-id="${p.packageId}" data-next-status="frozen">停用/冻结</button>` : `<button class="btn btn-soft btn-xs" data-action="set-pkg-status" data-student-id="${s.id}" data-package-id="${p.packageId}" data-next-status="active">恢复使用中</button>`}
            ${p.status === "active" ? `<button class="btn btn-outline btn-xs" data-action="set-pkg-status" data-student-id="${s.id}" data-package-id="${p.packageId}" data-next-status="pending_close">申请结单</button>` : ""}
            ${p.status === "pending_close" ? `<button class="btn btn-primary btn-xs" data-action="set-pkg-status" data-student-id="${s.id}" data-package-id="${p.packageId}" data-next-status="closed">确认结单</button>` : ""}
            <button class="btn btn-danger-soft btn-xs" id="delete-pkg-btn" data-action="confirm-delete-pkg" data-student-id="${s.id}" data-package-id="${p.packageId}">删除课时包（可撤销）</button>
          </div>

          <div class="form-label" style="margin-bottom:8px;">管理端追加记录时间轴（${p.appendLogs.length} 条）</div>
          <div class="timeline">
            ${p.appendLogs.map((l) => {
              const canRevert = (l.type === "append" || l.type === "comp") && l.qty > 0;
              return `
                <div class="tl-item ${l.type === "init" ? "init" : l.type === "comp" ? "comp" : ""}">
                  <div class="tl-head">
                    <div class="tl-time">${esc(l.time)} · ${esc(l.operator)}</div>
                    ${canRevert ? `<button class="btn btn-danger-soft btn-xs" data-action="confirm-revert-append" data-student-id="${s.id}" data-package-id="${p.packageId}" data-log-id="${esc(l.id)}">撤销/删除</button>` : `<span class="pill pill-gray">原始只读</span>`}
                  </div>
                  <div class="tl-title">${esc(l.deltaText)}</div>
                  <div class="tl-note">${esc(l.note)}</div>
                </div>
              `;
            }).join("")}
          </div>
        `;
      }
    } else if (m.type === "approve-modal") {
      const t = getTeacher(m.id);
      body = `
        <div class="modal-header">
          <div class="modal-title">审核并评级 · ${esc(t.name)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice" style="margin-bottom:12px;">试讲意见：${esc(t.trialNote)}</div>
        <div class="btn-row">
          ${["A", "B", "C", "D"].map((lv) => `<button class="btn btn-primary btn-sm" data-action="approve-teacher" data-id="${t.id}" data-level="${lv}">通过为 ${lv} 级</button>`).join("")}
        </div>
      `;
    } else if (m.type === "data-detail") {
      const r = getDataRecord(m.id);
      body = `
        <div class="modal-header">
          <div class="modal-title">记录详情 · ${esc(r.collection)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-list" style="margin-bottom:10px;">
          <div class="kv-row"><span class="kv-key">记录标题</span><span class="kv-val">${esc(r.title)}</span></div>
          <div class="kv-row"><span class="kv-key">业务编号</span><span class="kv-val num">${esc(r.refId)}</span></div>
          <div class="kv-row"><span class="kv-key">当前数据类型</span><span class="kv-val">${esc(POOL_NAMES[r.pool] || r.pool)}</span></div>
          <div class="kv-row"><span class="kv-key">更新时间</span><span class="kv-val num">${esc(r.updatedAt)}</span></div>
        </div>
        <div class="notice" style="margin-bottom:10px;">${esc(r.detail)}</div>
        ${r.missingFields ? `
          <div class="notice amber" style="margin-bottom:12px;">
            <strong>缺失字段：</strong>${esc(r.missingFields.join("、"))}<br/>
            <strong>建议修复：</strong>${esc(r.suggestedFix)}
          </div>
        ` : ""}
        ${renderRecordPoolActions(r)}
      `;
    } else if (m.type === "log-detail") {
      const l = DATA.operationLogs.find((x) => x.id === m.id);
      const canUndo = l.undoId && state.undoMap[l.undoId] && !state.undoMap[l.undoId].used;
      body = `
        <div class="modal-header">
          <div class="modal-title">变更详情</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-list" style="margin-bottom:10px;">
          <div class="kv-row"><span class="kv-key">操作时间</span><span class="kv-val num">${esc(l.time)}</span></div>
          <div class="kv-row"><span class="kv-key">操作人</span><span class="kv-val">${esc(l.operator)}</span></div>
          <div class="kv-row"><span class="kv-key">所属模块 / 数据类型</span><span class="kv-val">${esc(l.module)} · ${l.dataMode === "real" ? "真实数据" : "演示数据"}</span></div>
          <div class="kv-row"><span class="kv-key">操作对象</span><span class="kv-val">${esc(l.target)}</span></div>
        </div>
        <div class="notice" style="margin-bottom:8px;"><strong>变更前：</strong>${esc(l.beforeVal)}</div>
        <div class="notice teal" style="margin-bottom:10px;"><strong>变更后：</strong>${esc(l.afterVal)}</div>
        <div class="row-meta" style="margin-bottom:12px;">${esc(l.detail)}</div>
        ${canUndo ? `<button class="btn btn-amber-soft btn-block" data-action="run-undo" data-undo-id="${esc(l.undoId)}">撤销此操作</button>` : ""}
      `;
    } else if (m.type === "export-modal") {
      const txt = buildExportText();
      const rowCount = getFilteredDataRecords().length;
      body = `
        <div class="modal-header">
          <div class="modal-title">导出表格（${rowCount} 条）</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice teal" style="margin-bottom:10px;">下载文件已采用 UTF-8 BOM 编码，Excel / WPS 打开中文不乱码；若手机浏览器限制下载，可点下方「复制表格内容」。</div>
        <div class="seg-control" style="margin-bottom:10px;">
          <button class="seg-btn ${state.exportFormat === "csv" ? "active" : ""}" data-export-format="csv">CSV 表格</button>
          <button class="seg-btn ${state.exportFormat === "json" ? "active" : ""}" data-export-format="json">JSON 数据</button>
        </div>
        <textarea class="textarea num" readonly style="min-height:160px;font-size:11.5px;margin-bottom:10px;">${esc(txt)}</textarea>
        <div class="btn-row">
          <button class="btn btn-primary btn-block" id="download-csv-btn" data-action="download-export-csv">下载 CSV 表格</button>
          <button class="btn btn-outline btn-block" data-action="copy-export-snapshot">复制表格内容</button>
        </div>
      `;
    } else if (m.type === "archive-confirm") {
      const targets = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed);
      body = `
        <div class="modal-header">
          <div class="modal-title">归档已完成记录</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice amber" style="margin-bottom:12px;">将 <strong>${targets.length} 条</strong>已完成记录移至「已归档」，操作后支持撤销恢复。</div>
        <div class="btn-row">
          <button class="btn btn-outline" data-action="close-modal">取消</button>
          <button class="btn btn-primary" data-action="confirm-archive-completed">确认归档</button>
        </div>
      `;
    } else if (m.type === "replay-modal") {
      const b = getBooking(m.bookingId);
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(b.lessonTitle)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice teal" style="margin-bottom:10px;">
          回放有效期至 <strong>${esc(b.replayExpireDate)}</strong>（剩余 ${b.replayDaysLeft} 天）。界面不展示裸链接，请使用下方按钮一键复制。
        </div>
        <div class="form-group">
          <label class="form-label">腾讯会议提取码</label>
          <div class="code-box">${esc(b.replayCode)}</div>
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button class="btn btn-soft" data-action="copy-replay-code" data-code="${esc(b.replayCode)}">复制提取码</button>
          <button class="btn btn-primary" data-action="copy-replay-all" data-id="${b.id}">复制链接与提取码</button>
        </div>
        <div class="notice">
          <div><strong>课堂总结：</strong>${esc(b.summary)}</div>
          <div style="margin-top:4px;"><strong>老师反馈：</strong>${esc(b.feedback)}</div>
          <div style="margin-top:4px;"><strong>课后任务：</strong>${esc(b.homework)}</div>
        </div>
      `;
    } else if (m.type === "book-modal") {
      const t = getTeacher(m.teacherId);
      body = `
        <div class="modal-header">
          <div class="modal-title">预约确认 · ${esc(t.name)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-list" style="margin-bottom:10px;">
          <div class="kv-row"><span class="kv-key">授课老师</span><span class="kv-val">${esc(t.name)}（${esc(t.level)} 级 · ${esc(t.subject)}）</span></div>
          <div class="kv-row"><span class="kv-key">使用额度类型</span><span class="kv-val"><span class="pill pill-blue">${esc(m.creditType)}</span></span></div>
        </div>
        <div class="form-group">
          <label class="form-label">选择上课日期</label>
          <input class="input" id="book-date" type="date" value="${addDays(TODAY, 2)}" />
        </div>
        <div class="form-group">
          <label class="form-label">选择时段</label>
          <select class="select" id="book-slot">
            <option value="18:30-19:30">18:30 - 19:30</option>
            <option value="19:30-20:30">19:30 - 20:30</option>
            <option value="20:00-21:00">20:00 - 21:00</option>
          </select>
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-booking" data-teacher-id="${t.id}" data-credit-type="${esc(m.creditType)}">确认预约</button>
      `;
    } else if (m.type === "invite-modal") {
      body = `
        <div class="modal-header">
          <div class="modal-title">签发邀请码（${state.dataMode === "real" ? "真实" : "演示"}）</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice amber" style="margin-bottom:10px;">管理员账号豁免有效期且禁止自签发覆写身份，仅可签发老师端或学生端邀请码。</div>
        <div class="form-group">
          <label class="form-label">目标身份</label>
          <select class="select" id="inv-role">
            <option value="老师端">老师端</option>
            <option value="学生端">学生端</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">有效天数</label>
          <select class="select" id="inv-days">
            <option value="7">7 天有效</option>
            <option value="30" selected>30 天有效</option>
            <option value="90">90 天有效</option>
            <option value="forever">长期有效</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">用途备注</label>
          <input class="input" id="inv-note" type="text" placeholder="例如：春季英语体验学员" />
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-issue-invite">立即签发邀请码</button>
      `;
    }

    if (m.type === "comp-req-modal") {
      const stu = getStudent(m.studentId);
      body = `
        <div class="modal-header">
          <h3 class="modal-title">申请补课</h3>
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="notice" style="margin-bottom:10px;">关联学生：<strong>${esc(stu ? stu.name : "")}</strong>（${esc(stu ? stu.grade : "")}）</div>
        <div class="field-error" id="comp-req-error"></div>
        <div class="form-group">
          <label class="form-label">补偿原因分类<span class="req-star">*</span></label>
          <select class="select" id="comp-req-reason">
            <option value="学生迟到">学生迟到</option>
            <option value="设备异常">设备异常</option>
            <option value="客情补偿">客情补偿</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">申请额度（1–3 节）<span class="req-star">*</span></label>
          <select class="select" id="comp-req-qty">
            <option value="1">1 节补偿试课额度</option>
            <option value="2">2 节补偿试课额度</option>
            <option value="3">3 节补偿试课额度</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">情况说明<span class="req-star">*</span></label>
          <textarea class="textarea" id="comp-req-note" placeholder="请说明具体时间与补偿原因，提交后由教务审批"></textarea>
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-submit-comp-req" data-student-id="${m.studentId}">提交补偿申请</button>
      `;
    } else if (m.type === "reject-comp-modal") {
      body = `
        <div class="modal-header">
          <h3 class="modal-title">驳回补偿申请</h3>
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="field-error" id="reject-comp-error"></div>
        <div class="form-group">
          <label class="form-label">驳回原因<span class="req-star">*</span></label>
          <textarea class="textarea" id="reject-comp-reason" placeholder="请填写驳回原因，老师端可见"></textarea>
        </div>
        <button class="btn btn-danger btn-block" data-action="confirm-reject-comp-req" data-id="${m.reqId}">确认驳回</button>
      `;
    } else if (m.type === "decline-req-modal") {
      body = `
        <div class="modal-header">
          <h3 class="modal-title">婉拒申请</h3>
          <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="field-error" id="decline-req-error"></div>
        <div class="form-group">
          <label class="form-label">婉拒原因<span class="req-star">*</span></label>
          <textarea class="textarea" id="decline-req-reason" placeholder="例如：该时段已排满，建议改约周六下午"></textarea>
        </div>
        <button class="btn btn-danger btn-block" data-action="confirm-decline-booking-req" data-id="${m.reqId}">确认婉拒</button>
      `;
    } else if (m.type === "teacher-showcase-modal") {
      const tch = getTeacher(m.teacherId);
      const stu = currentStudent();
      const cs = stu ? studentCreditSummary(stu) : { canBookRegular: false };
      if (!tch) { root.innerHTML = ""; return; }
      root.innerHTML = `
        <div class="modal-backdrop" data-action="close-modal-backdrop">
          <div class="modal-sheet showcase-sheet">
            <div class="modal-handle"></div>
            <div class="modal-header" style="flex-shrink:0;">
              <h3 class="modal-title">老师展示主页</h3>
              <button class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
            </div>
            <div class="showcase-scroll">${renderTeacherShowcaseBody(tch)}</div>
            <div class="showcase-sticky-footer">
              <button class="btn btn-soft btn-sm" style="flex:1;" data-action="open-book-modal" data-teacher-id="${tch.id}" data-credit-type="试课额度">预约试课</button>
              <button class="btn btn-primary btn-sm" style="flex:1;" ${cs.canBookRegular ? "" : "disabled"} data-action="open-book-modal" data-teacher-id="${tch.id}" data-credit-type="正课课时">预约正课</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    root.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-handle"></div>
          ${body}
        </div>
      </div>
    `;
  }

  /* ---------------- RENDER ---------------- */
  function render() {
    const app = document.getElementById("app");
    let content = "";

    if (state.role === "admin") {
      const sub = state.subnav.admin;
      content = sub === "overview" ? renderAdminOverview()
        : sub === "accounts" ? renderAdminAccounts()
        : sub === "teachers" ? renderAdminTeachers()
        : sub === "students" ? renderAdminStudents()
        : renderAdminData();
    } else if (state.role === "teacher") {
      content = renderTeacherView();
    } else {
      content = renderStudentView();
    }

    app.innerHTML = `
      ${renderHeader()}
      <main class="main-content">
        ${content}
        <div class="footer-note">青伴课堂管理小程序 v${esc(DATA.version)} · 数据隔离预览</div>
      </main>
      ${renderBottomTabbar()}
    `;
    renderModal();
  }

  /* ---------------- DELEGATED EVENTS ---------------- */
  document.addEventListener("input", (e) => {
    if (e.target.id === "account-search-input") {
      state.accountSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = document.getElementById("account-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    } else if (e.target.id === "data-search-input") {
      state.dataSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = document.getElementById("data-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    } else if (e.target.id === "log-search-input") {
      state.logSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = document.getElementById("log-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "cmp-booking") {
      const b = getBooking(e.target.value);
      const disp = document.getElementById("cmp-teacher-display");
      if (disp) disp.value = b ? `${b.teacherName}（${b.subject}）` : "";
    } else if (e.target.id === "new-pkg-teacher") {
      const opt = e.target.options[e.target.selectedIndex];
      const subSel = document.getElementById("new-pkg-subject");
      if (opt && subSel && opt.dataset.subject) subSel.value = opt.dataset.subject;
    }
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-role],[data-subnav],[data-action],[data-set-data-mode],[data-account-filter],[data-teacher-tab],[data-teacher-course-tab],[data-data-main-tab],[data-data-pool],[data-data-collection],[data-log-module],[data-log-mode],[data-subject-filter],[data-export-format]");
    if (!el) return;

    if (el.dataset.setDataMode) {
      state.dataMode = el.dataset.setDataMode;
      state.selectedAccountId = null;
      state.selectedTeacherId = null;
      state.selectedStudentId = null;
      state.selectedReceiptBookingId = null;
      state.modal = null;
      showToast(state.dataMode === "real" ? "已切换至真实数据" : "已切换至演示数据");
      render();
      return;
    }

    if (el.dataset.role) {
      state.role = el.dataset.role;
      state.modal = null;
      render();
      return;
    }

    if (el.dataset.subnav) {
      state.subnav[state.role] = el.dataset.subnav;
      state.selectedAccountId = null;
      state.selectedTeacherId = null;
      state.selectedStudentId = null;
      state.modal = null;
      render();
      return;
    }

    if (el.dataset.accountFilter) { state.accountFilter = el.dataset.accountFilter; render(); return; }
    if (!el.dataset.action && el.dataset.teacherTab) { state.teacherTab = el.dataset.teacherTab; render(); return; }
    if (el.dataset.teacherCourseTab) { state.teacherCourseTab = el.dataset.teacherCourseTab; render(); return; }
    if (el.dataset.dataMainTab) { state.dataMainTab = el.dataset.dataMainTab; render(); return; }
    if (el.dataset.dataPool) { state.dataPool = el.dataset.dataPool; state.dataCollectionFilter = "全部"; render(); return; }
    if (el.dataset.dataCollection) { state.dataCollectionFilter = el.dataset.dataCollection; render(); return; }
    if (el.dataset.logModule) { state.logModuleFilter = el.dataset.logModule; render(); return; }
    if (el.dataset.logMode) { state.logModeFilter = el.dataset.logMode; render(); return; }
    if (el.dataset.subjectFilter) { state.studentSubjectFilter = el.dataset.subjectFilter; render(); return; }
    if (el.dataset.exportFormat) { state.exportFormat = el.dataset.exportFormat; renderModal(); return; }

    const action = el.dataset.action;

    if (action === "run-undo") {
      runUndo(el.dataset.undoId);
      state.modal = null;
      showToast("已撤销该操作");
    } else if (action === "confirm-modal-ok") {
      const fn = state.modal && state.modal.onConfirm;
      state.modal = null;
      if (typeof fn === "function") fn();
    } else if (action === "dismiss-iso") {
      state.isoDismissed = true;
      render();
    } else if (action === "close-modal" || (action === "close-modal-backdrop" && e.target === el)) {
      state.modal = null;
      renderModal();
    } else if (action === "jump-admin") {
      state.role = "admin";
      state.subnav.admin = el.dataset.target;
      state.selectedAccountId = null;
      state.selectedTeacherId = null;
      state.selectedStudentId = null;
      if (el.dataset.dataTab) state.dataMainTab = el.dataset.dataTab;
      if (el.dataset.pool) state.dataPool = el.dataset.pool;
      if (el.dataset.teacherTab) state.teacherTab = el.dataset.teacherTab;
      render();
    } else if (action === "jump-teacher-tab") {
      state.subnav.teacher = el.dataset.tab;
      render();
    } else if (action === "open-account-detail") {
      state.selectedAccountId = el.dataset.id;
      render();
    } else if (action === "back-accounts") {
      state.selectedAccountId = null;
      render();
    } else if (action === "open-create-account-modal") {
      state.modal = { type: "create-account-modal" };
      renderModal();
    } else if (action === "confirm-create-account") {
      const name = (document.getElementById("new-acc-name").value || "").trim();
      const role = document.getElementById("new-acc-role").value;
      const subject = (document.getElementById("new-acc-subject").value || "").trim() || (role === "teacher" ? "数学" : "七年级");
      const validUntil = document.getElementById("new-acc-expiry").value || addDays(TODAY, 180);
      const err = document.getElementById("create-account-error");
      if (!name) { err.textContent = "请输入账号姓名。"; err.classList.add("show"); return; }
      const id = uid("acc");
      const newAcc = {
        id,
        dataMode: state.dataMode,
        name,
        role,
        roleLabel: role === "teacher" ? "老师端账号" : "学生端账号",
        subject,
        status: "active",
        validUntil,
        phoneTail: String(Math.floor(1000 + Math.random() * 9000)),
        logs: [{ time: nowTimeStr(), action: "新建账号", note: `归属 ${state.dataMode === "real" ? "真实" : "演示"} 数据` }]
      };
      DATA.accounts.unshift(newAcc);
      const undoId = registerUndo(() => {
        const idx = DATA.accounts.findIndex((x) => x.id === id);
        if (idx >= 0) DATA.accounts.splice(idx, 1);
      });
      addAuditLog({ module: "账号", dataMode: state.dataMode, target: `${name}（${id}）`, action: "新建账号", beforeVal: "无", afterVal: `${newAcc.roleLabel} · 有效期至 ${validUntil}`, detail: subject, undoId });
      state.modal = null;
      render();
      showToast(`已创建账号 ${name}`, "撤销", undoId);
    } else if (action === "confirm-delete-account") {
      const a = getAccount(el.dataset.id);
      if (!a || a.role === "admin") return;
      openConfirmModal({
        title: `删除账号 · ${a.name}`,
        desc: "删除仅用于撤回误建记录（常规管理建议停用）。确认后可在顶部提示栏撤销恢复。",
        confirmLabel: "确认删除",
        danger: true,
        onConfirm: () => {
          const idx = DATA.accounts.findIndex((x) => x.id === a.id);
          if (idx < 0) return;
          const removed = DATA.accounts.splice(idx, 1)[0];
          const undoId = registerUndo(() => { DATA.accounts.splice(idx, 0, removed); });
          addAuditLog({ module: "账号", dataMode: removed.dataMode, target: `${removed.name}（${removed.id}）`, action: "删除账号", beforeVal: `存在（${removed.roleLabel}）`, afterVal: "已删除", detail: "撤回误建账号，支持撤销", undoId });
          state.selectedAccountId = null;
          render();
          showToast(`已删除账号 ${removed.name}`, "撤销", undoId);
        }
      });
    } else if (action === "open-expiry-modal") {
      state.modal = { type: "expiry-modal", id: el.dataset.id };
      renderModal();
    } else if (action === "pick-expiry-preset") {
      const inp = document.getElementById("expiry-date-input");
      document.querySelectorAll(".preset-btn[data-action='pick-expiry-preset']").forEach((b) => b.classList.remove("active"));
      el.classList.add("active");
      if (inp) {
        if (el.dataset.days === "forever") { inp.value = ""; inp.dataset.forever = "1"; }
        else { inp.dataset.forever = ""; inp.value = addDays(TODAY, Number(el.dataset.days)); }
      }
    } else if (action === "save-expiry") {
      const a = getAccount(el.dataset.id);
      const inp = document.getElementById("expiry-date-input");
      const noteInp = document.getElementById("expiry-note-input");
      const nextVal = inp && inp.dataset.forever === "1" ? "长期有效" : (inp && inp.value ? inp.value : "长期有效");
      const oldVal = a.validUntil;
      const note = (noteInp && noteInp.value.trim()) || "管理端手动调整有效期";
      a.validUntil = nextVal;
      a.logs.unshift({ time: nowTimeStr(), action: "调整有效期", note: `${oldVal} → ${nextVal}（${note}）` });
      const undoId = registerUndo(() => { a.validUntil = oldVal; });
      addAuditLog({ module: "账号", dataMode: a.dataMode, target: `${a.name}（${a.id}）`, action: "调整账号有效期", beforeVal: `有效期至：${oldVal}`, afterVal: `有效期至：${nextVal}`, detail: note, undoId });
      state.modal = null;
      render();
      showToast(`已更新有效期至 ${nextVal}`, "撤销", undoId);
    } else if (action === "toggle-account-status") {
      const a = getAccount(el.dataset.id);
      if (!a || a.role === "admin") return;
      const oldStatus = a.status === "active" ? "正常" : "已停用";
      a.status = a.status === "active" ? "disabled" : "active";
      const newStatus = a.status === "active" ? "正常" : "已停用";
      a.logs.unshift({ time: nowTimeStr(), action: a.status === "active" ? "恢复启用" : "停用冻结账号", note: `${oldStatus} → ${newStatus}` });
      addAuditLog({ module: "账号", dataMode: a.dataMode, target: `${a.name}（${a.id}）`, action: a.status === "active" ? "恢复启用账号" : "停用冻结账号", beforeVal: `状态：${oldStatus}`, afterVal: `状态：${newStatus}`, detail: a.status === "active" ? "恢复可用并解除课时冻结" : "冻结剩余课时并取消未完课预约，已完课走48h自动消课" });
      showToast(`已将 ${a.name} 设为「${newStatus}」`);
      render();
    } else if (action === "open-teacher-detail") {
      state.selectedTeacherId = el.dataset.id;
      state.teacherCourseTab = "regular";
      render();
    } else if (action === "back-teachers") {
      state.selectedTeacherId = null;
      render();
    } else if (action === "set-teacher-level") {
      const t = getTeacher(el.dataset.id);
      const oldLv = t.level;
      t.level = el.dataset.level;
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: `${t.name}（${t.id}）`, action: "调整老师等级", beforeVal: `等级：${oldLv} 级`, afterVal: `等级：${t.level} 级`, detail: "管理端在老师详情页手动调整" });
      showToast(`已将 ${t.name} 调整为 ${t.level} 级`);
      render();
    } else if (action === "toggle-teacher-listed") {
      const t = getTeacher(el.dataset.id);
      t.listed = t.listed === false;
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: `${t.name}（${t.id}）`, action: t.listed ? "重新上架老师" : "下架隐藏老师", beforeVal: t.listed ? "已下架" : "展示中", afterVal: t.listed ? "展示中" : "已下架", detail: "控制学生端约课广场可见性" });
      showToast(t.listed ? "已重新上架展示" : "已下架隐藏");
      render();
    } else if (action === "toggle-teacher-status") {
      const t = getTeacher(el.dataset.id);
      const next = t.status === "disabled" ? "active" : "disabled";
      const old = t.status === "disabled" ? "已停用" : "正常";
      t.status = next;
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: `${t.name}（${t.id}）`, action: next === "disabled" ? "停用老师" : "恢复启用老师", beforeVal: old, afterVal: next === "disabled" ? "已停用" : "正常", detail: "常规最高管理动作" });
      showToast(next === "disabled" ? `已停用 ${t.name}` : `已恢复启用 ${t.name}`);
      render();
    } else if (action === "confirm-delete-teacher") {
      const t = getTeacher(el.dataset.id);
      if (!t) return;
      openConfirmModal({
        title: `删除老师 · ${t.name}`,
        desc: "常规最高管理动作为「停用」或「下架」，删除仅用于错建无效档案。确认后支持通过提示栏撤销恢复。",
        confirmLabel: "确认删除",
        danger: true,
        onConfirm: () => {
          const idx = DATA.teachers.findIndex((x) => x.id === t.id);
          if (idx < 0) return;
          const removed = DATA.teachers.splice(idx, 1)[0];
          const undoId = registerUndo(() => { DATA.teachers.splice(idx, 0, removed); });
          addAuditLog({ module: "老师", dataMode: removed.dataMode, target: `${removed.name}（${removed.id}）`, action: "删除老师", beforeVal: `在册（${removed.level}级）`, afterVal: "已删除", detail: "撤回误建记录，支持撤销", undoId });
          state.selectedTeacherId = null;
          render();
          showToast(`已删除老师 ${removed.name}`, "撤销", undoId);
        }
      });
    } else if (action === "open-approve-modal") {
      state.modal = { type: "approve-modal", id: el.dataset.id };
      renderModal();
    } else if (action === "approve-teacher") {
      const t = getTeacher(el.dataset.id);
      t.status = "active";
      t.listed = true;
      t.level = el.dataset.level;
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: `${t.name}（${t.id}）`, action: "审核通过入驻", beforeVal: "状态：待审核", afterVal: `状态：正常 / 等级 ${t.level} 级`, detail: "在待审核列表确认入驻" });
      state.modal = null;
      showToast(`${t.name} 已通过审核（${t.level} 级）`);
      render();
    } else if (action === "open-regular-timeline") {
      state.modal = { type: "regular-timeline", teacherId: el.dataset.teacherId, studentId: el.dataset.studentId };
      renderModal();
    } else if (action === "open-student-detail") {
      state.selectedStudentId = el.dataset.id;
      render();
    } else if (action === "back-students") {
      state.selectedStudentId = null;
      render();
    } else if (action === "toggle-student-status") {
      const s = getStudent(el.dataset.id);
      const next = s.status === "active" ? "disabled" : "active";
      s.status = next;
      s.packages.forEach((p) => { if (next === "disabled" && p.status === "active") p.status = "frozen"; else if (next === "active" && p.status === "frozen") p.status = "active"; });
      addAuditLog({ module: "学生", dataMode: s.dataMode, target: `${s.name}（${s.id}）`, action: next === "disabled" ? "停用冻结学生" : "恢复启用学生", beforeVal: next === "disabled" ? "活跃" : "已冻结", afterVal: next === "disabled" ? "已冻结" : "活跃", detail: "联动课程包冻结/解冻状态" });
      showToast(next === "disabled" ? "已停用并冻结该生剩余课时" : "已恢复启用并解冻课程包");
      render();
    } else if (action === "open-create-pkg-modal") {
      state.modal = { type: "create-pkg-modal", studentId: el.dataset.studentId };
      renderModal();
    } else if (action === "confirm-create-pkg") {
      const s = getStudent(el.dataset.studentId);
      const teacherId = document.getElementById("new-pkg-teacher").value;
      const subject = document.getElementById("new-pkg-subject").value;
      const title = (document.getElementById("new-pkg-title").value || "").trim();
      const tri = Math.max(0, parseInt(document.getElementById("new-pkg-trial").value || "0", 10));
      const cmp = Math.max(0, parseInt(document.getElementById("new-pkg-comp").value || "0", 10));
      const reg = Math.max(0, parseInt(document.getElementById("new-pkg-reg").value || "0", 10));
      const err = document.getElementById("create-pkg-error");

      if (!title) { err.textContent = "请填写课程包名称。"; err.classList.add("show"); return; }
      const dup = s.packages.find((p) => p.teacherId === teacherId && p.subject === subject && p.status === "active");
      if (dup) {
        err.innerHTML = `同一「学生 + 老师 + 科目」已存在使用中课程包（${esc(dup.packageId)}），禁止重复新建，请直接走「追加录」。 <button class="btn btn-soft btn-xs" style="margin-left:4px;" data-action="open-package-detail" data-student-id="${s.id}" data-package-id="${dup.packageId}">去追加课时</button>`;
        err.classList.add("show");
        return;
      }
      const pkgId = `PKG-${TODAY.replace(/-/g, "")}-${Math.floor(10 + Math.random() * 89)}`;
      const newPkg = {
        packageId: pkgId,
        dataMode: s.dataMode,
        teacherId,
        subject,
        title,
        createdAt: nowTimeStr(),
        status: "active",
        initialTrial: tri,
        initialComp: cmp,
        initialRegular: reg,
        totalTrial: tri,
        totalComp: cmp,
        totalRegular: reg,
        trialCredits: tri,
        compCredits: cmp,
        regularCredits: reg,
        validUntil: s.validUntil,
        appendLogs: [{ id: uid("ap"), time: nowTimeStr(), type: "init", creditKey: "init", qty: 0, deltaText: `试课 ${tri} / 补偿 ${cmp} / 正课 ${reg}`, note: "首次建包录入（仅查看）", operator: "陈思远" }]
      };
      s.packages.unshift(newPkg);
      const undoId = registerUndo(() => {
        const idx = s.packages.findIndex((p) => p.packageId === pkgId);
        if (idx >= 0) s.packages.splice(idx, 1);
      });
      addAuditLog({ module: "课时包", dataMode: s.dataMode, target: `${pkgId}（${s.name}）`, action: "新建课程包/订单", beforeVal: "无", afterVal: `${subject} · ${title}（试${tri}/补${cmp}/正${reg}）`, detail: "已通过单进行中包校验", undoId });
      state.modal = null;
      render();
      showToast(`已创建课程包 ${pkgId}`, "撤销", undoId);
    } else if (action === "open-package-detail") {
      state.modal = { type: "package-detail", studentId: el.dataset.studentId, packageId: el.dataset.packageId };
      renderModal();
    } else if (action === "set-pkg-status") {
      const found = findPackage(el.dataset.studentId, el.dataset.packageId);
      if (!found) return;
      const { student: s, pkg: p } = found;
      const oldSt = p.status;
      const nextSt = el.dataset.nextStatus;
      p.status = nextSt;
      addAuditLog({ module: "课时包", dataMode: p.dataMode || s.dataMode, target: `${p.packageId}（${s.name}）`, action: `切换课程包状态：${PKG_STATUS_LABEL[nextSt]}`, beforeVal: PKG_STATUS_LABEL[oldSt] || oldSt, afterVal: PKG_STATUS_LABEL[nextSt] || nextSt, detail: "课程包生命周期流转" });
      showToast(`已将 ${p.packageId} 设为「${PKG_STATUS_LABEL[nextSt]}」`);
      render();
    } else if (action === "confirm-append-credit") {
      const found = findPackage(el.dataset.studentId, el.dataset.packageId);
      if (!found) return;
      const { student: s, pkg: p } = found;
      const typeKey = document.getElementById("append-credit-type").value;
      const qty = Math.max(1, parseInt(document.getElementById("append-credit-qty").value || "1", 10));
      const note = (document.getElementById("append-credit-note").value || "").trim() || "管理端手动追加";
      const labelMap = { regularCredits: "正课课时", compCredits: "补偿试课额度", trialCredits: "试课额度" };
      const totalKeyMap = { regularCredits: "totalRegular", compCredits: "totalComp", trialCredits: "totalTrial" };
      const label = labelMap[typeKey] || "正课课时";
      const totalKey = totalKeyMap[typeKey] || "totalRegular";
      const oldVal = p[typeKey];
      const oldTotal = p[totalKey] != null ? p[totalKey] : p[typeKey];
      p[typeKey] += qty;
      p[totalKey] = oldTotal + qty;
      const logId = uid("ap");
      p.appendLogs.unshift({ id: logId, time: nowTimeStr(), type: typeKey === "compCredits" ? "comp" : "append", creditKey: typeKey, qty, deltaText: `${label} +${qty}`, note, operator: "陈思远" });
      addAuditLog({ module: "课时包", dataMode: p.dataMode || s.dataMode, target: `${p.packageId}（${s.name}）`, action: `追加${label}`, beforeVal: `${label}：${oldVal} / 总 ${oldTotal}`, afterVal: `${label}：${p[typeKey]} / 总 ${p[totalKey]}`, detail: note });
      showToast(`已为 ${s.name} 追加${label} +${qty}`);
      render();
    } else if (action === "confirm-revert-append") {
      const found = findPackage(el.dataset.studentId, el.dataset.packageId);
      if (!found) return;
      const { student: s, pkg: p } = found;
      const apIdx = p.appendLogs.findIndex((x) => x.id === el.dataset.logId);
      if (apIdx < 0) return;
      const entry = p.appendLogs[apIdx];
      const key = entry.creditKey;
      const qty = entry.qty || 0;
      const totalKeyMap = { regularCredits: "totalRegular", compCredits: "totalComp", trialCredits: "totalTrial" };
      const totalKey = totalKeyMap[key];
      const labelMap = { regularCredits: "正课课时", compCredits: "补偿试课额度", trialCredits: "试课额度" };
      const label = labelMap[key] || "课时";

      openConfirmModal({
        title: `撤销/删除追加记录 · ${entry.deltaText}`,
        desc: `确认撤销该条追加记录？将同步撤回当前剩余${label}（-${qty}）与总${label}（-${qty}），保留原始录入记录不变。`,
        confirmLabel: "确认撤销",
        danger: true,
        onConfirm: () => {
          const oldRem = p[key] || 0;
          const oldTot = totalKey && p[totalKey] != null ? p[totalKey] : oldRem;
          p[key] = Math.max(0, oldRem - qty);
          if (totalKey) p[totalKey] = Math.max(0, oldTot - qty);
          p.appendLogs.splice(apIdx, 1);
          addAuditLog({ module: "课时包", dataMode: p.dataMode || s.dataMode, target: `${p.packageId}（${s.name}）`, action: `撤销追加${label}`, beforeVal: `${label}：${oldRem} / 总 ${oldTot}`, afterVal: `${label}：${p[key]} / 总 ${totalKey ? p[totalKey] : p[key]}`, detail: `已撤回并删除追加记录：${entry.note}` });
          state.modal = { type: "package-detail", studentId: s.id, packageId: p.packageId };
          showToast(`已撤销追加，${label}已撤回 -${qty}`);
          render();
        }
      });
    } else if (action === "confirm-delete-pkg") {
      const found = findPackage(el.dataset.studentId, el.dataset.packageId);
      if (!found) return;
      const { student: s, pkg: p } = found;
      openConfirmModal({
        title: `删除课时包 · ${p.packageId}`,
        desc: `确认删除「${p.subject} · ${p.title}」课程包？删除仅用于撤回误建记录，可在顶部提示栏撤销恢复。`,
        confirmLabel: "确认删除订单",
        danger: true,
        onConfirm: () => {
          const idx = s.packages.findIndex((x) => x.packageId === p.packageId);
          if (idx < 0) return;
          const removed = s.packages.splice(idx, 1)[0];
          const undoId = registerUndo(() => { s.packages.splice(idx, 0, removed); });
          addAuditLog({ module: "课时包", dataMode: removed.dataMode || s.dataMode, target: `${removed.packageId}（${s.name}）`, action: "删除课时包", beforeVal: `存在（${removed.title}）`, afterVal: "已删除", detail: "撤回误建账号，支持撤销", undoId });
          state.modal = null;
          render();
          showToast(`已删除课程包 ${removed.packageId}`, "撤销", undoId);
        }
      });
    } else if (action === "open-data-detail") {
      state.modal = { type: "data-detail", id: el.dataset.id };
      renderModal();
    } else if (action === "classify-record") {
      const r = getDataRecord(el.dataset.id);
      if (!r) return;
      const oldPool = r.pool;
      const oldStatus = r.status;
      const nextPool = el.dataset.targetPool;
      r.pool = nextPool;
      r.status = nextPool === "archived" ? "已归档" : nextPool === "anomaly" ? "待排查" : "正常";
      r.updatedAt = nowTimeStr();
      syncLinkedEntityMode(r.refId, nextPool);
      const undoId = registerUndo(() => {
        r.pool = oldPool;
        r.status = oldStatus;
        r.updatedAt = nowTimeStr();
        syncLinkedEntityMode(r.refId, oldPool);
      });
      addAuditLog({
        module: "数据治理",
        dataMode: nextPool === "real" ? "real" : "demo",
        target: `${r.title}（${r.refId}）`,
        action: `数据类型变更：${POOL_NAMES[nextPool]}`,
        beforeVal: `数据类型：${POOL_NAMES[oldPool]}`,
        afterVal: `数据类型：${POOL_NAMES[nextPool]}`,
        detail: `已从「${POOL_NAMES[oldPool]}」迁移至「${POOL_NAMES[nextPool]}」，支持随时迁回`,
        undoId
      });
      state.modal = null;
      render();
      showToast(`已将记录移至「${POOL_NAMES[nextPool]}」`, "撤销", undoId);
    } else if (action === "confirm-delete-record") {
      const r = getDataRecord(el.dataset.id);
      if (!r) return;
      const isPerm = el.dataset.permanent === "1";
      openConfirmModal({
        title: isPerm ? `永久删除记录 · ${r.refId}` : `删除记录 · ${r.refId}`,
        desc: isPerm ? `确认从「已归档」永久删除「${r.title}」？可在顶部提示栏撤销恢复。` : `确认删除「${r.title}」？可在顶部提示栏撤销恢复。`,
        confirmLabel: isPerm ? "确认永久删除" : "确认删除",
        danger: true,
        onConfirm: () => {
          const idx = DATA.dataRecords.findIndex((x) => x.id === r.id);
          if (idx < 0) return;
          const removed = DATA.dataRecords.splice(idx, 1)[0];
          const undoId = registerUndo(() => { DATA.dataRecords.splice(idx, 0, removed); });
          addAuditLog({ module: "数据治理", dataMode: removed.pool === "real" ? "real" : "demo", target: `${removed.title}（${removed.refId}）`, action: isPerm ? "永久删除归档记录" : "删除数据记录", beforeVal: `数据类型：${POOL_NAMES[removed.pool]}`, afterVal: "已删除", detail: "撤回误建记录，操作已留痕", undoId });
          state.modal = null;
          render();
          showToast(`已删除 ${removed.title}`, "撤销", undoId);
        }
      });
    } else if (action === "open-log-detail") {
      state.modal = { type: "log-detail", id: el.dataset.id };
      renderModal();
    } else if (action === "open-export-modal") {
      state.modal = { type: "export-modal" };
      renderModal();
    } else if (action === "download-export-csv") {
      downloadExportCsv();
    } else if (action === "copy-export-snapshot") {
      copyText(buildExportText(), "已复制表格内容");
    } else if (action === "open-archive-completed-modal") {
      state.modal = { type: "archive-confirm" };
      renderModal();
    } else if (action === "confirm-archive-completed") {
      const targets = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed);
      const snap = targets.map((r) => ({ id: r.id, pool: r.pool, status: r.status }));
      targets.forEach((r) => { r.pool = "archived"; r.status = "已归档"; r.updatedAt = nowTimeStr(); });
      const undoId = registerUndo(() => {
        snap.forEach((s) => { const rr = getDataRecord(s.id); if (rr) { rr.pool = s.pool; rr.status = s.status; } });
      });
      addAuditLog({ module: "数据治理", dataMode: state.dataMode, target: `批量已完成记录（${targets.length} 条）`, action: "归档已完成记录", beforeVal: `待归档：${targets.length} 条`, afterVal: "已全部移至已归档", detail: "支持通过操作记录或提示栏撤销恢复", undoId });
      state.modal = null;
      render();
      showToast(`已归档 ${targets.length} 条已完成记录`, "撤销", undoId);
    } else if (action === "open-invite-modal") {
      state.modal = { type: "invite-modal" };
      renderModal();
    } else if (action === "confirm-issue-invite") {
      const roleLabel = document.getElementById("inv-role").value;
      const daysVal = document.getElementById("inv-days").value;
      const validUntil = daysVal === "forever" ? "长期有效" : addDays(TODAY, Number(daysVal));
      const note = (document.getElementById("inv-note").value || "").trim() || "签发邀请码";
      const code = `QB-${roleLabel === "老师端" ? "T" : "S"}-${Math.floor(1000 + Math.random() * 9000)}`;
      DATA.invites.unshift({ code, dataMode: state.dataMode, roleLabel, note, status: "未使用", validUntil, createdAt: TODAY });
      addAuditLog({ module: "账号", dataMode: state.dataMode, target: `${code}（${roleLabel}）`, action: "签发邀请码", beforeVal: "无", afterVal: `未使用 · 有效期至 ${validUntil}`, detail: note });
      state.modal = null;
      showToast(`已签发邀请码 ${code}`);
      render();
    } else if (action === "void-invite") {
      const inv = DATA.invites.find((x) => x.code === el.dataset.code);
      if (!inv) return;
      inv.status = "已作废";
      addAuditLog({ module: "账号", dataMode: inv.dataMode, target: inv.code, action: "作废邀请码", beforeVal: "未使用", afterVal: "已作废", detail: "可随时重发恢复" });
      showToast(`已作废邀请码 ${inv.code}`);
      render();
    } else if (action === "reissue-invite") {
      const inv = DATA.invites.find((x) => x.code === el.dataset.code);
      if (!inv) return;
      inv.status = "未使用";
      inv.validUntil = addDays(TODAY, 30);
      addAuditLog({ module: "账号", dataMode: inv.dataMode, target: inv.code, action: "重发恢复邀请码", beforeVal: "已作废", afterVal: `未使用 · 有效期至 ${inv.validUntil}`, detail: "延期 30 天重新启用" });
      showToast(`已恢复邀请码 ${inv.code}（延期30天）`);
      render();
    } else if (action === "confirm-delete-invite") {
      const inv = DATA.invites.find((x) => x.code === el.dataset.code);
      if (!inv) return;
      openConfirmModal({
        title: `删除邀请码 · ${inv.code}`,
        desc: "常规作废请使用「作废」，确认删除将移除该邀请码记录。",
        confirmLabel: "确认删除",
        danger: true,
        onConfirm: () => {
          const idx = DATA.invites.findIndex((x) => x.code === inv.code);
          if (idx >= 0) DATA.invites.splice(idx, 1);
          addAuditLog({ module: "账号", dataMode: inv.dataMode, target: inv.code, action: "删除邀请码", beforeVal: inv.status, afterVal: "已删除", detail: "撤回误建记录" });
          showToast(`已删除邀请码 ${inv.code}`);
          render();
        }
      });
    } else if (action === "resolve-complaint") {
      const c = DATA.complaints.find((x) => x.id === el.dataset.id);
      if (c) {
        c.status = "已办结";
        addAuditLog({ module: "投诉", dataMode: c.dataMode, target: `${c.id}（${c.studentName} → ${c.teacherName}）`, action: "投诉工单办结", beforeVal: "状态：处理中", afterVal: "状态：已办结", detail: c.category });
        showToast("投诉工单已标记办结");
        render();
      }
    } else if (action === "reopen-complaint") {
      const c = DATA.complaints.find((x) => x.id === el.dataset.id);
      if (c) {
        c.status = "处理中";
        addAuditLog({ module: "投诉", dataMode: c.dataMode, target: `${c.id}（${c.studentName} → ${c.teacherName}）`, action: "重新打开投诉", beforeVal: "状态：已办结", afterVal: "状态：处理中", detail: "可继续跟进处理" });
        showToast("投诉工单已重新打开");
        render();
      }
    } else if (action === "confirm-delete-complaint" || action === "withdraw-complaint") {
      const c = DATA.complaints.find((x) => x.id === el.dataset.id);
      if (!c) return;
      const isWithdraw = action === "withdraw-complaint";
      openConfirmModal({
        title: isWithdraw ? "撤回投诉工单" : "删除投诉工单",
        desc: isWithdraw ? "确认撤回您提交的该条投诉工单？" : "确认删除该条误建投诉工单？执行后写入操作记录。",
        confirmLabel: isWithdraw ? "确认撤回" : "确认删除",
        danger: true,
        onConfirm: () => {
          const idx = DATA.complaints.findIndex((x) => x.id === c.id);
          if (idx < 0) return;
          const removed = DATA.complaints.splice(idx, 1)[0];
          const undoId = registerUndo(() => { DATA.complaints.splice(idx, 0, removed); });
          addAuditLog({ module: "投诉", dataMode: removed.dataMode, target: `${removed.id}（${removed.studentName}）`, action: isWithdraw ? "学生撤回投诉" : "删除投诉", beforeVal: removed.status, afterVal: "已撤回/删除", detail: removed.category, undoId });
          render();
          showToast(isWithdraw ? "已撤回投诉工单" : "已删除投诉工单", "撤销", undoId);
        }
      });
    } else if (action === "submit-receipt") {
      const errBox = document.getElementById("receipt-error");
      const attendance = (document.getElementById("rcp-attendance").value || "").trim();
      const url = (document.getElementById("rcp-url").value || "").trim();
      const code = (document.getElementById("rcp-code").value || "").trim();
      const summary = (document.getElementById("rcp-summary").value || "").trim();
      const feedback = (document.getElementById("rcp-feedback").value || "").trim();
      const homework = (document.getElementById("rcp-homework").value || "").trim();

      if (!attendance || !url || !code || !summary || !feedback || !homework) {
        errBox.textContent = "所有回执字段均为必填项，请完整填写后再提交。";
        errBox.classList.add("show");
        return;
      }
      errBox.classList.remove("show");
      const b = getBooking(el.dataset.bookingId);
      const expire = addDays(TODAY, 7);
      b.status = "completed_replay";
      b.receiptSentAt = nowTimeStr();
      b.replayExpireDate = expire;
      b.replayDaysLeft = 7;
      b.replayUrl = url;
      b.replayCode = code;
      b.summary = summary;
      b.feedback = feedback;
      b.homework = homework;
      addAuditLog({ module: "回执", dataMode: b.dataMode, target: `${b.studentName} · ${b.lessonTitle}`, action: "提交课堂回执", beforeVal: "状态：待回执 / 回放未设置", afterVal: `状态：已回执 / 回放有效至 ${expire}`, detail: `出勤：${attendance}；已完成 6 项必填校验` });
      showToast(`回执已提交，回放有效期至 ${expire}`);
      render();
    } else if (action === "open-replay-modal") {
      state.modal = { type: "replay-modal", bookingId: el.dataset.bookingId };
      renderModal();
    } else if (action === "copy-replay-code") {
      copyText(el.dataset.code, `已复制提取码 ${el.dataset.code}`);
    } else if (action === "copy-replay-all") {
      const b = getBooking(el.dataset.id);
      copyText(`回放链接：${b.replayUrl}\n提取码：${b.replayCode}`, "已复制回放链接与提取码");
    } else if (action === "open-book-modal") {
      state.modal = { type: "book-modal", teacherId: el.dataset.teacherId, creditType: el.dataset.creditType };
      renderModal();
    } else if (action === "confirm-booking") {
      const t = getTeacher(el.dataset.teacherId);
      const s = currentStudent();
      const dt = document.getElementById("book-date").value || addDays(TODAY, 2);
      const slot = document.getElementById("book-slot").value || "18:30-19:30";
      const creditType = el.dataset.creditType;
      const id = uid("bk");
      DATA.bookings.unshift({
        id,
        dataMode: state.dataMode,
        studentId: s.id,
        studentName: s.name,
        teacherId: t.id,
        teacherName: t.name,
        subject: t.subject,
        lessonTitle: `${t.subject}预约辅导`,
        creditType,
        dateTime: `${dt} ${slot}`,
        status: "upcoming",
        coverTheme: t.subject === "英语" ? "theme-eng" : t.subject === "物理" ? "theme-phy" : "theme-math",
        duration: "60 分钟"
      });
      addAuditLog({ module: "学生", dataMode: state.dataMode, target: `${s.name} → ${t.name}`, action: "新建课程预约", beforeVal: "无", afterVal: `${dt} ${slot}（${creditType}）`, detail: `${t.subject} · 学生端预约确认` });
      state.modal = null;
      state.subnav.student = "courses";
      showToast(`已预约 ${t.name} 老师 ${dt} ${slot}`);
      render();
    } else if (action === "cancel-booking") {
      const idx = DATA.bookings.findIndex((b) => b.id === el.dataset.id);
      if (idx >= 0) {
        const b = DATA.bookings[idx];
        DATA.bookings.splice(idx, 1);
        const undoId = registerUndo(() => { DATA.bookings.splice(idx, 0, b); });
        addAuditLog({ module: "学生", dataMode: b.dataMode, target: `${b.studentName} · ${b.lessonTitle}`, action: "取消未开课预约", beforeVal: `已预约（${b.dateTime}）`, afterVal: "已取消", detail: "学生端主动取消预约", undoId });
        render();
        showToast("已取消该预约", "撤销", undoId);
      }
    } else if (action === "submit-complaint") {
      const errBox = document.getElementById("complaint-error");
      const bookingId = document.getElementById("cmp-booking").value;
      const category = document.getElementById("cmp-category").value;
      const desc = (document.getElementById("cmp-desc").value || "").trim();
      if (!bookingId || !category || !desc) {
        errBox.textContent = "三要素均为必填：请选择课程预约、问题分类并填写描述。";
        errBox.classList.add("show");
        return;
      }
      errBox.classList.remove("show");
      const b = getBooking(bookingId);
      const s = currentStudent();
      const cmpId = uid("cmp");
      DATA.complaints.unshift({
        id: cmpId,
        dataMode: state.dataMode,
        studentId: s.id,
        studentName: s.name,
        bookingId: b.id,
        courseLabel: `${b.dateTime.slice(0, 10)} ${b.subject} · ${b.lessonTitle}`,
        teacherId: b.teacherId,
        teacherName: b.teacherName,
        category,
        description: desc,
        status: "处理中",
        createdAt: nowTimeStr()
      });
      addAuditLog({ module: "投诉", dataMode: state.dataMode, target: `关联${b.teacherName}（${b.id}）`, action: "提交课程投诉", beforeVal: "无", afterVal: `新建工单 ${cmpId}（处理中）`, detail: `分类：${category}；${desc}` });
      showToast("投诉已提交，教务将尽快核实处理");
      render();
    }
  });

  // Delegated teacher student sub-tab click + file upload listener
  document.addEventListener("click", (e) => {
    const stuTabBtn = e.target.closest("[data-teacher-stu-tab]");
    if (stuTabBtn) {
      state.teacherStudentsTab = stuTabBtn.dataset.teacherStuTab;
      render();
      return;
    }
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "switch-student-perspective") {
      state.selectedStudentPerspectiveId = el.dataset.studentId;
      render();
    } else if (action === "pick-receipt-choice") {
      state.receiptConfirmChoice[el.dataset.bookingId] = el.dataset.choice;
      render();
    } else if (action === "submit-receipt-confirm") {
      const bid = el.dataset.bookingId;
      const b = getBooking(bid);
      if (!b) return;
      const choice = state.receiptConfirmChoice[bid] || "normal";
      const note = (document.getElementById(`rcp-confirm-note-${bid}`).value || "").trim();
      const err = document.getElementById(`rcp-confirm-err-${bid}`);
      if (choice === "complaint" && !note) {
        err.textContent = "选择投诉建议时请填写具体问题或建议。";
        err.classList.add("show");
        return;
      }
      b.studentConfirmStatus = choice;
      b.studentConfirmNote = note || (choice === "normal" ? "已确认正常回执" : "");
      b.studentConfirmedAt = nowTimeStr();
      if (choice === "complaint") {
        const cmpId = uid("cmp");
        b.linkedComplaintId = cmpId;
        DATA.complaints.unshift({
          id: cmpId,
          dataMode: b.dataMode,
          studentId: b.studentId,
          studentName: b.studentName,
          bookingId: b.id,
          courseLabel: `${b.dateTime.slice(0, 10)} ${b.subject} · ${b.lessonTitle}`,
          teacherId: b.teacherId,
          teacherName: b.teacherName,
          category: "回执反馈/投诉建议",
          description: note,
          status: "处理中",
          createdAt: nowTimeStr()
        });
        addAuditLog({ module: "投诉", dataMode: b.dataMode, target: `${b.studentName} → ${b.teacherName}`, action: "回执转投诉建议", beforeVal: "待确认", afterVal: `投诉工单 ${cmpId}`, detail: note });
        showToast("已提交投诉建议并进入教务处理队列");
      } else {
        addAuditLog({ module: "回执", dataMode: b.dataMode, target: `${b.studentName} · ${b.lessonTitle}`, action: "确认正常回执", beforeVal: "待确认", afterVal: "正常回执已归档", detail: note || "学生确认课堂回执正常" });
        showToast("已确认正常回执并归档");
      }
      render();
    } else if (action === "open-comp-req-modal") {
      state.modal = { type: "comp-req-modal", studentId: el.dataset.studentId };
      renderModal();
    } else if (action === "confirm-submit-comp-req") {
      const sid = el.dataset.studentId;
      const stu = getStudent(sid);
      const t = currentTeacher();
      const reason = document.getElementById("comp-req-reason").value;
      const qty = parseInt(document.getElementById("comp-req-qty").value, 10) || 1;
      const note = (document.getElementById("comp-req-note").value || "").trim();
      const err = document.getElementById("comp-req-error");
      if (!note) {
        err.textContent = "请填写补偿申请说明。";
        err.classList.add("show");
        return;
      }
      const reqId = uid("cr");
      DATA.compRequests.unshift({
        id: reqId,
        dataMode: state.dataMode,
        studentId: stu.id,
        studentName: stu.name,
        teacherId: t.id,
        teacherName: t.name,
        reason,
        qty,
        note,
        status: "pending",
        rejectReason: "",
        createdAt: nowTimeStr(),
        handledAt: "",
        handler: ""
      });
      addAuditLog({ module: "老师", dataMode: state.dataMode, target: `${t.name} → ${stu.name}`, action: "提交补偿试课额度申请", beforeVal: "无", afterVal: `待审批 +${qty} 节（${reason}）`, detail: note });
      state.modal = null;
      showToast("补偿申请已提交，等待教务审批");
      render();
    } else if (action === "withdraw-comp-req") {
      const r = DATA.compRequests.find((x) => x.id === el.dataset.id);
      if (r && r.status === "pending") {
        r.status = "withdrawn";
        addAuditLog({ module: "老师", dataMode: r.dataMode, target: `${r.teacherName} → ${r.studentName}`, action: "撤回补偿申请", beforeVal: "待审批", afterVal: "已撤回", detail: r.note });
        showToast("已撤回补偿申请");
        render();
      }
    } else if (action === "approve-comp-req") {
      const r = DATA.compRequests.find((x) => x.id === el.dataset.id);
      if (!r || r.status !== "pending") return;
      const stu = getStudent(r.studentId);
      if (stu) {
        const pkg = stu.packages.find((p) => p.teacherId === r.teacherId && p.status === "active") || stu.packages[0];
        if (pkg) {
          pkg.compCredits = (pkg.compCredits || 0) + r.qty;
          pkg.totalComp = (pkg.totalComp || 0) + r.qty;
          pkg.appendLogs.unshift({
            id: uid("ap"),
            time: nowTimeStr(),
            type: "comp",
            creditKey: "compCredits",
            qty: r.qty,
            deltaText: `补偿试课额度 +${r.qty}`,
            note: `教务审批通过（${r.reason}）：${r.note}`,
            operator: "陈思远"
          });
        }
      }
      r.status = "approved";
      r.handledAt = nowTimeStr();
      r.handler = "陈思远";
      addAuditLog({ module: "学生", dataMode: r.dataMode, target: `${r.studentName}（补偿审批）`, action: "同意并发放补偿额度", beforeVal: "待审批", afterVal: `已发放 +${r.qty} 节补偿试课额度`, detail: `原因：${r.reason}；${r.note}` });
      showToast(`已同意并发放 ${r.qty} 节补偿试课额度`);
      render();
    } else if (action === "open-reject-comp-modal") {
      state.modal = { type: "reject-comp-modal", reqId: el.dataset.id };
      renderModal();
    } else if (action === "confirm-reject-comp-req") {
      const r = DATA.compRequests.find((x) => x.id === el.dataset.id);
      const reason = (document.getElementById("reject-comp-reason").value || "").trim();
      const err = document.getElementById("reject-comp-error");
      if (!reason) {
        err.textContent = "请填写驳回原因。";
        err.classList.add("show");
        return;
      }
      if (r) {
        r.status = "rejected";
        r.rejectReason = reason;
        r.handledAt = nowTimeStr();
        r.handler = "陈思远";
        addAuditLog({ module: "学生", dataMode: r.dataMode, target: `${r.studentName}（补偿审批）`, action: "驳回补偿申请", beforeVal: "待审批", afterVal: "已驳回", detail: reason });
      }
      state.modal = null;
      showToast("已驳回该补偿申请");
      render();
    } else if (action === "toggle-student-converted") {
      const stu = getStudent(el.dataset.studentId);
      const t = currentTeacher();
      if (!stu) return;
      const prev = Boolean(stu.converted);
      stu.converted = !prev;
      stu.convertedAt = stu.converted ? nowTimeStr() : "";
      stu.convertedBy = stu.converted ? (t ? t.name : "老师") : "";
      const undoId = registerUndo(() => {
        stu.converted = prev;
      });
      addAuditLog({
        module: "老师",
        dataMode: stu.dataMode,
        target: stu.name,
        action: stu.converted ? "标记已转化" : "撤销转化",
        beforeVal: prev ? "已转化" : "试课中",
        afterVal: stu.converted ? "已转化" : "试课中",
        detail: stu.converted ? "老师已标记已转化，待开通正课后开放预约" : "撤销转化状态",
        undoId
      });
      render();
      showToast(stu.converted ? `已标记 ${stu.name} 已转化` : `已撤销 ${stu.name} 转化`, "撤销", undoId);
    } else if (action === "accept-booking-req") {
      const req = DATA.bookingRequests.find((x) => x.id === el.dataset.id);
      if (!req || req.status !== "pending") return;
      req.status = "accepted";
      addAuditLog({ module: "老师", dataMode: req.dataMode, target: `${req.studentName} · ${req.type}`, action: "同意学生申请", beforeVal: "待处理", afterVal: "已同意", detail: `${req.subject} ${req.requestedTime}` });
      showToast(`已同意 ${req.studentName} 的${req.type}`);
      render();
    } else if (action === "open-decline-req-modal") {
      state.modal = { type: "decline-req-modal", reqId: el.dataset.id };
      renderModal();
    } else if (action === "confirm-decline-booking-req") {
      const req = DATA.bookingRequests.find((x) => x.id === el.dataset.id);
      const reason = (document.getElementById("decline-req-reason").value || "").trim();
      const err = document.getElementById("decline-req-error");
      if (!reason) {
        err.textContent = "请填写婉拒原因。";
        err.classList.add("show");
        return;
      }
      if (req) {
        req.status = "declined";
        req.declineReason = reason;
        addAuditLog({ module: "老师", dataMode: req.dataMode, target: `${req.studentName} · ${req.type}`, action: "婉拒学生申请", beforeVal: "待处理", afterVal: "已婉拒", detail: reason });
      }
      state.modal = null;
      showToast("已婉拒该申请");
      render();
    } else if (action === "edit-teacher-profile") {
      state.teacherProfileEditing = true;
      render();
    } else if (action === "cancel-teacher-profile") {
      state.teacherProfileEditing = false;
      render();
    } else if (action === "save-teacher-profile") {
      const t = currentTeacher();
      if (!t) return;
      t.name = (document.getElementById("prof-name").value || "").trim() || t.name;
      t.subject = (document.getElementById("prof-subject").value || "").trim() || t.subject;
      const gradesStr = (document.getElementById("prof-grades").value || "").trim();
      if (gradesStr) t.grades = gradesStr.split(/[、,，/\s]+/).filter(Boolean);
      const tagsStr = (document.getElementById("prof-tags").value || "").trim();
      if (tagsStr) t.tags = tagsStr.split(/[、,，]+/).filter(Boolean);
      const eduEl = document.getElementById("prof-education");
      if (eduEl) t.education = (eduEl.value || "").trim();
      const expEl = document.getElementById("prof-experience");
      if (expEl) t.experienceSummary = (expEl.value || "").trim();
      const styleEl = document.getElementById("prof-teaching-style");
      if (styleEl) t.teachingStyle = (styleEl.value || "").trim();
      const slotEl = document.getElementById("prof-available-slots");
      if (slotEl) t.availableSlots = (slotEl.value || "").trim();
      t.intro = (document.getElementById("prof-intro").value || "").trim();
      state.teacherProfileEditing = false;
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: t.name, action: "更新个人资料", beforeVal: "旧资料", afterVal: `${t.subject} · ${t.grades.join("/")}`, detail: t.intro });
      showToast("个人资料已保存");
      render();
    } else if (action === "add-teacher-video") {
      const t = currentTeacher();
      if (!t) return;
      const title = (document.getElementById("new-video-title").value || "").trim();
      const url = (document.getElementById("new-video-url").value || "").trim();
      const err = document.getElementById("tch-video-error");
      if (!title) {
        err.textContent = "请输入视频标题。";
        err.classList.add("show");
        return;
      }
      if (!/^https:\/\/[^\s]+$/i.test(url)) {
        err.textContent = "请输入有效的视频链接（以 https:// 开头）。";
        err.classList.add("show");
        return;
      }
      err.classList.remove("show");
      t.videoLinks = t.videoLinks || [];
      t.videoLinks.unshift({ id: uid("vl"), title, url, addedAt: TODAY });
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: t.name, action: "添加授课视频链接", beforeVal: "旧列表", afterVal: title, detail: "已通过 HTTPS 链接校验" });
      showToast("已添加授课视频链接");
      render();
    } else if (action === "open-teacher-showcase") {
      state.modal = { type: "teacher-showcase-modal", teacherId: el.dataset.teacherId };
      renderModal();
    } else if (action === "copy-teacher-video") {
      const url = el.dataset.url || "";
      const title = el.dataset.title || "授课视频";
      if (navigator.clipboard && navigator.clipboard.writeText && url) {
        navigator.clipboard.writeText(url).catch(() => {});
      }
      showToast(`已复制「${title}」视频链接`);
    } else if (action === "add-teacher-highlight") {
      const t = currentTeacher();
      const inp = document.getElementById("new-highlight-text");
      const val = inp ? (inp.value || "").trim() : "";
      if (!t || !val) { showToast("请输入核心优势亮点内容"); return; }
      t.highlights = t.highlights || [];
      t.highlights.push(val);
      addAuditLog({ module: "老师", dataMode: t.dataMode, target: t.name, action: "添加优势亮点", beforeVal: "旧列表", afterVal: val, detail: "老师端编辑资料" });
      showToast("已添加优势亮点");
      render();
    } else if (action === "delete-teacher-highlight") {
      const t = currentTeacher();
      const idx = parseInt(el.dataset.idx, 10);
      if (t && t.highlights && idx >= 0 && idx < t.highlights.length) {
        const removed = t.highlights.splice(idx, 1)[0];
        addAuditLog({ module: "老师", dataMode: t.dataMode, target: t.name, action: "删除优势亮点", beforeVal: removed, afterVal: "已删除", detail: "老师端编辑资料" });
        showToast("已删除该亮点");
        render();
      }
    } else if (action === "delete-teacher-video") {
      const t = currentTeacher();
      if (!t || !t.videoLinks) return;
      const idx = t.videoLinks.findIndex((v) => v.id === el.dataset.id);
      if (idx >= 0) {
        const removed = t.videoLinks.splice(idx, 1)[0];
        addAuditLog({ module: "老师", dataMode: t.dataMode, target: t.name, action: "删除授课视频链接", beforeVal: removed.title, afterVal: "已删除", detail: "老师端删除试讲视频" });
        showToast("已删除该视频链接");
        render();
      }
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "tch-avatar-input" || e.target.id === "tch-portrait-input") {
      const t = currentTeacher();
      const file = e.target.files && e.target.files[0];
      const err = document.getElementById("tch-upload-error");
      if (!t || !file) return;
      const allowed = ["image/png", "image/jpeg", "image/webp"];
      if (!allowed.includes(file.type)) {
        err.textContent = "仅支持 PNG、JPG、WebP 格式图片。";
        err.classList.add("show");
        e.target.value = "";
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        err.textContent = "图片大小不能超过 2MB。";
        err.classList.add("show");
        e.target.value = "";
        return;
      }
      err.classList.remove("show");
      const reader = new FileReader();
      reader.onload = () => {
        if (e.target.id === "tch-avatar-input") {
          t.avatarUrl = String(reader.result);
          showToast("头像已更新并生成本地预览");
        } else {
          t.portraitUrl = String(reader.result);
          showToast("形象照已更新并生成本地预览");
        }
        render();
      };
      reader.readAsDataURL(file);
    }
  });

  render();
})();
