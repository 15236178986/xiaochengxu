(function () {
  "use strict";

  const DATA = window.QINGBAN_DEMO_DATA;
  const TODAY = DATA.today || "2026-12-29";

  const state = {
    role: "admin", // admin | teacher | student
    dataMode: "demo", // demo | real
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
    lastArchiveSnapshot: null,
    // Teacher receipt form selection
    selectedReceiptBookingId: "bk_01",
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
    return DATA.teachers.filter((t) => t.status === "pending").length;
  }

  function pendingReceiptCount() {
    return DATA.bookings.filter((b) => b.status === "pending_receipt" && b.teacherId === DATA.currentTeacherId).length;
  }

  function anomalyCount() {
    return DATA.dataRecords.filter((r) => r.pool === "anomaly").length;
  }

  function openComplaintCount() {
    return DATA.complaints.filter((c) => c.status !== "已办结").length;
  }

  function addAuditLog({ module, dataMode, target, action, beforeVal, afterVal, detail, operator }) {
    const id = `log_${Date.now()}_${Math.floor(Math.random() * 100)}`;
    DATA.operationLogs.unshift({
      id,
      time: nowTimeStr(),
      operator: operator || (state.role === "admin" ? "陈思远" : state.role === "teacher" ? "林知夏" : "王语桐"),
      module,
      dataMode: dataMode || (state.dataMode === "real" ? "real" : "demo"),
      target,
      action,
      beforeVal: beforeVal || "无",
      afterVal: afterVal || "已更新",
      detail: detail || ""
    });
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => showToast(successMsg));
    } else {
      showToast(successMsg);
    }
  }

  let toastTimer = null;
  function showToast(msg, undoLabel, undoAction) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const btnHtml = undoLabel && undoAction
      ? ` <button class="iso-btn" style="margin-left:8px;pointer-events:auto;" data-action="${esc(undoAction)}">${esc(undoLabel)}</button>`
      : "";
    root.innerHTML = `<div class="toast">${esc(msg)}${btnHtml}</div>`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { root.innerHTML = ""; }, undoLabel ? 4200 : 2400);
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
        <div><span class="iso-dot"></span>${isReal ? "真实数据隔离保护视图（只读占位）" : "演示数据隔离 · 与真实库互不混写"}</div>
        <div class="iso-actions">
          <button class="iso-btn" data-action="toggle-data-mode">${isReal ? "切回演示" : "真实隔离"}</button>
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
        { key: "data", label: "数据", icon: ICONS.data, badge: anomalyCount() }
      ],
      teacher: [
        { key: "workbench", label: "工作台", icon: ICONS.workbench, badge: 0 },
        { key: "receipts", label: "待回执", icon: ICONS.receipts, badge: pendingReceiptCount() },
        { key: "students", label: "我的学生", icon: ICONS.students, badge: 0 },
        { key: "profile", label: "我的", icon: ICONS.accounts, badge: 0 }
      ],
      student: [
        { key: "book", label: "约课", icon: ICONS.book, badge: 0 },
        { key: "courses", label: "课程", icon: ICONS.courses, badge: 0 },
        { key: "replays", label: "回放", icon: ICONS.replays, badge: 0 },
        { key: "complaint", label: "投诉", icon: ICONS.complaint, badge: 0 }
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

  function renderRealIsolationEmpty() {
    return `
      <div class="card">
        <div class="empty-state">
          <div class="pill pill-amber">隔离保护已开启</div>
          <div class="empty-title">真实数据视图只读占位</div>
          <div class="empty-desc">当前为独立 H5 演示预览，已与真实云数据库严格隔离，不会读写任何生产数据。切回演示数据即可完整体验全部功能。</div>
          <div style="margin-top:14px;">
            <button class="btn btn-primary" data-action="toggle-data-mode">切回演示数据</button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------------- ADMIN: OVERVIEW ---------------- */
  function renderAdminOverview() {
    const activeTeachers = DATA.teachers.filter((t) => t.status === "active").length;
    const activeStudents = DATA.students.filter((s) => s.status === "active").length;
    const totalPackages = DATA.students.reduce((sum, s) => sum + s.packages.length, 0);
    const anom = anomalyCount();
    const pendingTch = pendingTeacherCount();
    const openCmp = openComplaintCount();

    return `
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-title">教务运营工作台</div>
            <div class="hero-sub">管理员：陈思远 · 今日 ${esc(TODAY)}</div>
          </div>
          <span class="hero-tag">演示环境</span>
        </div>
        <div class="hero-stats">
          <div>
            <div class="hero-stat-label">待审核老师</div>
            <div class="hero-stat-val">${pendingTch}</div>
          </div>
          <div>
            <div class="hero-stat-label">异常未分类</div>
            <div class="hero-stat-val">${anom}</div>
          </div>
          <div>
            <div class="hero-stat-label">待办投诉</div>
            <div class="hero-stat-val">${openCmp}</div>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">在岗授课老师</div>
          <div class="kpi-value">${activeTeachers}</div>
          <div class="kpi-foot">覆盖数学 / 英语 / 物理</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">活跃在读学生</div>
          <div class="kpi-value">${activeStudents}</div>
          <div class="kpi-foot">共关联 ${totalPackages} 个课时包</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">7 天有效回放</div>
          <div class="kpi-value">${DATA.bookings.filter((b) => b.status === "completed_replay").length}</div>
          <div class="kpi-foot">锚定回执发送时间</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">操作审计记录</div>
          <div class="kpi-value">${DATA.operationLogs.length}</div>
          <div class="kpi-foot ${anom > 0 ? "warn" : ""}">${anom > 0 ? `${anom} 条异常待治理` : "数据池状态健康"}</div>
        </div>
      </div>

      <div class="section-bar">
        <h3 class="section-heading">快捷入口</h3>
      </div>
      <div class="quick-grid">
        <button class="quick-btn" data-action="jump-admin" data-target="data" data-data-tab="pools" data-pool="anomaly">
          <div class="quick-btn-title">治理异常数据</div>
          <div class="quick-btn-sub">${anom} 条未分类待处理</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="teachers" data-teacher-tab="pending">
          <div class="quick-btn-title">老师审核工作台</div>
          <div class="quick-btn-sub">${pendingTch} 份新申请待评级</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="accounts">
          <div class="quick-btn-title">账号有效期管理</div>
          <div class="quick-btn-sub">手动调整与冻结保护</div>
        </button>
        <button class="quick-btn" data-action="jump-admin" data-target="students">
          <div class="quick-btn-title">学生课时包钻取</div>
          <div class="quick-btn-sub">建包明细与追加时间轴</div>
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
              <div class="tl-time">${esc(l.time)} · ${esc(l.operator)} · ${esc(l.module)}</div>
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
    const q = state.accountSearch.trim().toLowerCase();
    const list = DATA.accounts.filter((a) => {
      if (state.accountFilter === "teacher" && a.role !== "teacher") return false;
      if (state.accountFilter === "student" && a.role !== "student") return false;
      if (state.accountFilter === "disabled" && a.status !== "disabled") return false;
      if (q && !(`${a.name}${a.subject}${a.roleLabel}`.toLowerCase().includes(q))) return false;
      return true;
    });

    return `
      <div class="section-bar">
        <h3 class="section-heading">账号管理</h3>
        <span class="section-meta num">共 ${DATA.accounts.length} 个账号</span>
      </div>

      <input class="input" id="account-search-input" type="search" placeholder="搜索姓名、身份或科目…" value="${esc(state.accountSearch)}" />

      <div class="chip-row">
        ${[
          ["all", "全部"],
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
            <div class="card-subtitle">尾号 ${esc(a.phoneTail)} · ${esc(a.roleLabel)}</div>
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
          停用规则：冻结剩余课时（试课额度 / 补偿试课额度 / 正课课时）· 自动取消未完课预约 · 已完课预约继续走 48 小时自动消课流程。${isAdmin ? "管理员账号豁免停用且禁止自签发邀请码。" : ""}
        </div>

        <div class="btn-row" style="margin-top:12px;">
          ${isAdmin
            ? `<button class="btn btn-outline" disabled style="opacity:0.55;">管理员豁免停用</button>`
            : `<button class="btn ${a.status === "active" ? "btn-amber-soft" : "btn-soft"}" data-action="toggle-account-status" data-id="${a.id}">${a.status === "active" ? "停用账号" : "恢复启用"}</button>`}
          <button class="btn btn-primary" data-action="open-expiry-modal" data-id="${a.id}">手动调整有效期</button>
        </div>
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
    const actives = DATA.teachers.filter((t) => t.status === "active");
    const pendings = DATA.teachers.filter((t) => t.status === "pending");

    return `
      <div class="section-bar">
        <h3 class="section-heading">教师管理</h3>
        <span class="section-meta num">在岗 ${actives.length} · 待审 ${pendings.length}</span>
      </div>

      <div class="seg-control">
        <button class="seg-btn ${state.teacherTab === "active" ? "active" : ""}" data-teacher-tab="active">正常老师 <span class="seg-count">${actives.length}</span></button>
        <button class="seg-btn ${state.teacherTab === "pending" ? "active" : ""}" data-teacher-tab="pending">审核工作台 <span class="seg-count">${pendings.length}</span></button>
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
                    <div class="row-title">${esc(t.name)} <span class="pill pill-blue">${esc(t.level)} 级</span> <span class="pill pill-gray">${esc(t.subject)}</span></div>
                    <div class="row-meta num">正课 ${totalReg} 节 · 试课 ${totalTri} 次 · 转化率 ${conv}%</div>
                    <div class="row-meta num">关联学生 ${t.regularRecords.length} 人 · 赠课额度 ${t.giftCredits} 节</div>
                  </div>
                </div>
                <div class="row-right"><span class="chevron">›</span></div>
              </button>
            `;
          }).join("")}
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
                <button class="btn btn-primary btn-sm" data-action="approve-teacher" data-id="${t.id}" data-level="${esc(t.level)}">通过并评级 ${esc(t.level)} 级</button>
                <button class="btn btn-outline btn-sm" data-action="open-approve-modal" data-id="${t.id}">自定义评级</button>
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
        <button class="back-btn" data-action="back-teachers">‹ 返回教师管理</button>
        <span class="pill pill-blue">${esc(t.level)} 级 · ${esc(t.subject)}</span>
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
            const pillTxt = r.converted === "converted" ? "已转化" : r.converted === "following" ? "跟进中" : "未转化";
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

    return `
      <div class="section-bar">
        <h3 class="section-heading">学生管理</h3>
        <span class="section-meta num">共 ${DATA.students.length} 名学生</span>
      </div>

      <div class="list-stack">
        ${DATA.students.map((s) => {
          const totalTrial = s.packages.reduce((a, p) => a + p.trialCredits, 0);
          const totalComp = s.packages.reduce((a, p) => a + p.compCredits, 0);
          const totalReg = s.packages.reduce((a, p) => a + p.regularCredits, 0);
          const teacherNames = [...new Set(s.packages.map((p) => getTeacher(p.teacherId)?.name || "未绑定"))].join("、");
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
      </div>
    `;
  }

  function renderAdminStudentDetail(studentId) {
    const s = getStudent(studentId);
    if (!s) { state.selectedStudentId = null; return renderAdminStudents(); }

    const totalTrial = s.packages.reduce((a, p) => a + p.trialCredits, 0);
    const totalComp = s.packages.reduce((a, p) => a + p.compCredits, 0);
    const totalReg = s.packages.reduce((a, p) => a + p.regularCredits, 0);

    // Group packages by linked teacher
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
            <div class="card-subtitle">${esc(s.grade)} · 有效期至 ${esc(s.validUntil)}</div>
          </div>
          <div class="avatar blue">${esc(s.name.slice(0, 1))}</div>
        </div>
        <div class="stat-strip">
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
      </div>

      <div class="section-bar">
        <h3 class="section-heading">学生 → 关联老师 → 课程包</h3>
        <span class="section-meta">点击课程包查看建包与追加明细</span>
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
                  <div class="row-title">${esc(tch ? tch.name : "未绑定老师")} ${tch ? `<span class="pill pill-blue">${esc(tch.level)} 级</span>` : ""}</div>
                  <div class="row-meta">${esc(tch ? tch.subject : "待绑定")} · 名下 ${pkgs.length} 个课程包</div>
                </div>
              </div>
              <span class="pill pill-gray">关联老师</span>
            </div>

            ${pkgs.map((p) => `
              <button class="pkg-card" data-action="open-package-detail" data-student-id="${s.id}" data-package-id="${p.packageId}">
                <div class="pkg-card-top">
                  <span class="pkg-id">${esc(p.packageId)}</span>
                  <span class="pill ${p.status === "使用中" ? "pill-teal" : "pill-rose"}">${esc(p.status)}</span>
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
                  <span>建包 ${esc(p.createdAt.slice(0, 10))} · 追加记录 ${p.appendLogs.length} 条</span>
                  <span>查看建包与追加明细 ›</span>
                </div>
              </button>
            `).join("")}
          </div>
        `;
      }).join("")}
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
        <span class="section-meta num">总记录 ${DATA.dataRecords.length} 条</span>
      </div>

      <div class="seg-control">
        <button class="seg-btn ${state.dataMainTab === "pools" ? "active" : ""}" data-data-main-tab="pools">数据池治理 ${cAnom > 0 ? `<span class="seg-count" style="background:#FEE2E2;color:#991B1B;">${cAnom}</span>` : ""}</button>
        <button class="seg-btn ${state.dataMainTab === "logs" ? "active" : ""}" data-data-main-tab="logs">操作记录 <span class="seg-count">${DATA.operationLogs.length}</span></button>
        <button class="seg-btn ${state.dataMainTab === "ops" ? "active" : ""}" data-data-main-tab="ops">邀请/投诉</button>
      </div>

      ${state.dataMainTab === "pools" ? renderDataPoolsView(cReal, cDemo, cAnom, cArch)
        : state.dataMainTab === "logs" ? renderAuditLogsView()
        : renderInvitesAndComplaintsView()}
    `;
  }

  function renderDataPoolsView(cReal, cDemo, cAnom, cArch) {
    const list = getFilteredDataRecords();
    const archivableCount = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed).length;

    return `
      <div class="kpi-grid">
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "real" ? "var(--teal)" : "var(--border)"};background:${state.dataPool === "real" ? "var(--teal-soft)" : "var(--surface)"};" data-data-pool="real">
          <div class="kpi-label">真实数据池</div>
          <div class="kpi-value">${cReal}</div>
          <div class="kpi-foot">严格隔离 · 仅核验只读</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "demo" ? "var(--teal)" : "var(--border)"};background:${state.dataPool === "demo" ? "#EFF6FF" : "var(--surface)"};" data-data-pool="demo">
          <div class="kpi-label">演示数据池</div>
          <div class="kpi-value">${cDemo}</div>
          <div class="kpi-foot">预览测试 · 可安全重置</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "anomaly" ? "#DC2626" : "var(--border)"};background:${state.dataPool === "anomaly" ? "var(--rose-soft)" : "var(--surface)"};" data-data-pool="anomaly">
          <div class="kpi-label">异常未分类</div>
          <div class="kpi-value" style="color:${cAnom > 0 ? "#B91C1C" : "var(--slate)"};">${cAnom}</div>
          <div class="kpi-foot ${cAnom > 0 ? "warn" : ""}">${cAnom > 0 ? "需人工归类或归档" : "已全部清零"}</div>
        </button>
        <button class="kpi-card" style="text-align:left;cursor:pointer;border-color:${state.dataPool === "archived" ? "var(--slate)" : "var(--border)"};background:${state.dataPool === "archived" ? "var(--gray-soft)" : "var(--surface)"};" data-data-pool="archived">
          <div class="kpi-label">已归档池</div>
          <div class="kpi-value">${cArch}</div>
          <div class="kpi-foot">历史留存 · 支持查验</div>
        </button>
      </div>

      <div class="btn-row">
        <button class="btn btn-outline btn-sm" data-action="open-export-modal">导出当前筛选快照</button>
        <button class="btn btn-amber-soft btn-sm" data-action="open-archive-completed-modal" ${archivableCount === 0 ? "disabled style='opacity:0.5;'" : ""}>归档已完成记录 (${archivableCount})</button>
      </div>

      <input class="input" id="data-search-input" type="search" placeholder="搜索记录名称、ID 或异常原因…" value="${esc(state.dataSearch)}" />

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
            <div class="card card-tight">
              <div class="card-header" style="margin-bottom:6px;">
                <div style="min-width:0;">
                  <div class="row-title">${esc(r.title)}</div>
                  <div class="row-meta num">${esc(r.collection)} · ${esc(r.refId)} · ${esc(r.updatedAt)}</div>
                </div>
                <span class="pill ${pillCls}">${esc(r.status)}</span>
              </div>
              <div class="row-meta" style="margin-bottom:8px;color:var(--text-2);">${isAnom ? `<strong>异常：</strong>${esc(r.issueType)}。` : ""}${esc(r.detail)}</div>
              ${isAnom ? `
                <div class="btn-row" style="margin-bottom:6px;">
                  <button class="btn btn-primary btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="real">归入真实</button>
                  <button class="btn btn-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="demo">归入演示</button>
                </div>
                <div class="btn-row">
                  <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">查看详情</button>
                  <button class="btn btn-amber-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档处理</button>
                </div>
              ` : `
                <div style="display:flex;justify-content:flex-end;gap:6px;">
                  <button class="btn btn-outline btn-xs" data-action="open-data-detail" data-id="${r.id}">查看详情</button>
                  ${r.pool !== "archived" ? `<button class="btn btn-amber-soft btn-xs" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档处理</button>` : ""}
                </div>
              `}
            </div>
          `;
        }).join("")}
        ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">当前筛选无记录</div><div class="empty-desc">可切换上方数据池或清空筛选条件。</div></div></div>` : ""}
      </div>
    `;
  }

  function renderAuditLogsView() {
    const list = getFilteredLogs();
    return `
      <input class="input" id="log-search-input" type="search" placeholder="搜索操作人、对象、动作或说明…" value="${esc(state.logSearch)}" />

      <div class="seg-control">
        ${["全部", "真实", "演示"].map((m) => `
          <button class="seg-btn ${state.logModeFilter === m ? "active" : ""}" data-log-mode="${m}">${m === "全部" ? "全部模式" : m + "数据"}</button>
        `).join("")}
      </div>

      <div class="chip-row">
        ${["全部", "账号", "老师", "学生", "课时包", "回执", "投诉", "数据治理"].map((mod) => `
          <button class="chip ${state.logModuleFilter === mod ? "active" : ""}" data-log-module="${mod}">${mod}</button>
        `).join("")}
      </div>

      <div class="list-stack">
        ${list.map((l) => `
          <button class="row-card" data-action="open-log-detail" data-id="${l.id}">
            <div class="row-left">
              <div class="row-main">
                <div class="row-title">${esc(l.action)} <span class="pill pill-gray">${esc(l.module)}</span> <span class="pill ${l.dataMode === "real" ? "pill-teal" : "pill-blue"}">${l.dataMode === "real" ? "真实" : "演示"}</span></div>
                <div class="row-meta">${esc(l.target)}</div>
                <div class="row-meta num">${esc(l.time)} · 操作人：${esc(l.operator)}</div>
              </div>
            </div>
            <div class="row-right"><span class="chevron">›</span></div>
          </button>
        `).join("")}
        ${list.length === 0 ? `<div class="card"><div class="empty-state"><div class="empty-title">暂无匹配操作记录</div></div></div>` : ""}
      </div>
    `;
  }

  function renderInvitesAndComplaintsView() {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">邀请码管理</h3>
            <div class="card-subtitle">管理员豁免且禁止自签发邀请码</div>
          </div>
          <button class="btn btn-primary btn-xs" data-action="open-invite-modal">签发邀请码</button>
        </div>
        <div class="list-stack">
          ${DATA.invites.map((inv) => `
            <div class="row-card static" style="padding:10px 12px;">
              <div class="row-main">
                <div class="row-title num">${esc(inv.code)} <span class="pill pill-blue">${esc(inv.roleLabel)}</span></div>
                <div class="row-meta">${esc(inv.note)} · ${esc(inv.createdAt)}</div>
              </div>
              <span class="pill ${inv.status === "未使用" ? "pill-teal" : "pill-gray"}">${esc(inv.status)}</span>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">学生投诉工单</h3>
          <span class="section-meta num">${DATA.complaints.length} 条</span>
        </div>
        <div class="list-stack">
          ${DATA.complaints.map((c) => `
            <div class="notice">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>${esc(c.studentName)} → ${esc(c.teacherName)}</strong>
                <span class="pill ${c.status === "已办结" ? "pill-teal" : "pill-amber"}">${esc(c.status)}</span>
              </div>
              <div class="row-meta">${esc(c.courseLabel)} · ${esc(c.category)}</div>
              <div style="margin:5px 0;font-size:12px;">${esc(c.description)}</div>
              ${c.status !== "已办结" ? `<button class="btn btn-soft btn-xs" data-action="resolve-complaint" data-id="${c.id}">标记已办结</button>` : ""}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- TEACHER ROLE ---------------- */
  function renderTeacherView() {
    const sub = state.subnav.teacher;
    const t = getTeacher(DATA.currentTeacherId);
    const pending = DATA.bookings.filter((b) => b.status === "pending_receipt" && b.teacherId === t.id);
    const upcoming = DATA.bookings.filter((b) => b.status === "upcoming" && b.teacherId === t.id);
    const completed = DATA.bookings.filter((b) => b.status === "completed_replay" && b.teacherId === t.id);

    if (sub === "workbench") {
      return `
        <div class="hero-card">
          <div class="hero-top">
            <div>
              <div class="hero-title">${esc(t.name)}老师，欢迎回来</div>
              <div class="hero-sub">${esc(t.subject)} · ${esc(t.level)} 级教师 · 今日 ${esc(TODAY)}</div>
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
              <div class="empty-desc">所有已完课课程均已提交回执，回放已自动锚定 7 天有效期。</div>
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

          <div class="notice teal" style="margin-bottom:12px;">提交后将自动以「回执确认发送时间 + 7 天」锚定学生回放有效期，全部字段为必填项。</div>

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
          <button class="btn btn-primary btn-block" id="submit-receipt-btn" data-action="submit-receipt" data-booking-id="${target.id}">确认提交回执并锚定 7 天回放</button>
        </div>
      `;
    }

    if (sub === "students") {
      // Teacher view: total credits ONLY, NEVER expose admin append logs!
      const linked = DATA.students.filter((s) => s.packages.some((p) => p.teacherId === t.id));
      return `
        <div class="section-bar">
          <h3 class="section-heading">我的学生</h3>
          <span class="section-meta num">${linked.length} 人</span>
        </div>
        <div class="notice">仅展示学生当前可用总课时构成，管理端内部追加流水不对老师端展示。</div>
        <div class="list-stack">
          ${linked.map((s) => {
            const pkgs = s.packages.filter((p) => p.teacherId === t.id);
            const tTri = pkgs.reduce((a, p) => a + p.trialCredits, 0);
            const tCmp = pkgs.reduce((a, p) => a + p.compCredits, 0);
            const tReg = pkgs.reduce((a, p) => a + p.regularCredits, 0);
            return `
              <div class="card card-tight">
                <div class="card-header" style="margin-bottom:8px;">
                  <div class="row-left">
                    <div class="avatar sm blue">${esc(s.name.slice(0, 1))}</div>
                    <div>
                      <div class="row-title">${esc(s.name)} <span class="pill pill-gray">${esc(s.grade)}</span></div>
                      <div class="row-meta">${esc(t.subject)}课程 · 有效期至 ${esc(s.validUntil)}</div>
                    </div>
                  </div>
                </div>
                <div class="stat-strip">
                  <div class="stat-tile"><div class="stat-num">${tTri}</div><div class="stat-lbl">试课额度</div></div>
                  <div class="stat-tile amber"><div class="stat-num">${tCmp}</div><div class="stat-lbl">补偿试课额度</div></div>
                  <div class="stat-tile accent"><div class="stat-num">${tReg}</div><div class="stat-lbl">正课课时</div></div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }

    // Profile
    return `
      <div class="card">
        <div class="card-header">
          <div class="row-left">
            <div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>
            <div>
              <h3 class="card-title">${esc(t.name)}</h3>
              <div class="card-subtitle">${esc(t.school)}</div>
            </div>
          </div>
          <span class="pill pill-blue">${esc(t.level)} 级教师</span>
        </div>
        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">主授科目</span><span class="kv-val">${esc(t.subject)}</span></div>
          <div class="kv-row"><span class="kv-key">授课年级</span><span class="kv-val">${esc(t.grades.join(" / "))}</span></div>
          <div class="kv-row"><span class="kv-key">当前等级</span><span class="kv-val">${esc(t.level)} 级（A / B / C / D）</span></div>
          <div class="kv-row"><span class="kv-key">剩余赠课额度</span><span class="kv-val num">${t.giftCredits} 节</span></div>
          <div class="kv-row"><span class="kv-key">待上课预约</span><span class="kv-val num">${upcoming.length} 节</span></div>
        </div>
      </div>
    `;
  }

  /* ---------------- STUDENT ROLE ---------------- */
  function renderStudentView() {
    const sub = state.subnav.student;
    const s = getStudent(DATA.currentStudentId);
    const replays = DATA.bookings.filter((b) => b.status === "completed_replay" && b.studentId === s.id);
    const upcoming = DATA.bookings.filter((b) => b.status === "upcoming" && b.studentId === s.id);

    if (sub === "book") {
      const subjects = ["全部", "数学", "英语", "物理"];
      const list = DATA.teachers.filter((t) => t.status === "active" && (state.studentSubjectFilter === "全部" || t.subject === state.studentSubjectFilter));
      return `
        <div class="section-bar">
          <h3 class="section-heading">预约老师</h3>
          <span class="section-meta">${esc(s.name)} · ${esc(s.grade)}</span>
        </div>

        <div class="chip-row">
          ${subjects.map((sb) => `<button class="chip ${state.studentSubjectFilter === sb ? "active" : ""}" data-subject-filter="${sb}">${sb}</button>`).join("")}
        </div>

        <div class="list-stack">
          ${list.map((t) => `
            <div class="teacher-showcase">
              <div class="row-left">
                <div class="avatar ${esc(t.avatarBg)}">${esc(t.name.slice(0, 1))}</div>
                <div class="row-main">
                  <div class="row-title">${esc(t.name)} <span class="pill pill-blue">${esc(t.level)} 级</span> <span class="pill pill-teal">${esc(t.subject)}</span></div>
                  <div class="row-meta">${esc(t.school)}</div>
                </div>
              </div>
              <div class="row-meta" style="color:var(--text-2);font-size:12.5px;">${esc(t.intro)}</div>
              <div class="tag-row">${t.tags.map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}${t.grades.map((g) => `<span class="tag">${esc(g)}</span>`).join("")}</div>
              <div class="btn-row">
                <button class="btn btn-soft btn-sm" data-action="open-book-modal" data-teacher-id="${t.id}" data-credit-type="试课额度">预约试课</button>
                <button class="btn btn-primary btn-sm" data-action="open-book-modal" data-teacher-id="${t.id}" data-credit-type="正课课时">预约正课</button>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    }

    if (sub === "courses") {
      // Student view: total credits ONLY, NEVER expose admin append logs!
      return `
        <div class="section-bar">
          <h3 class="section-heading">我的课程与课时</h3>
          <span class="section-meta">${esc(s.name)}</span>
        </div>

        <div class="list-stack">
          ${s.packages.map((p) => {
            const tch = getTeacher(p.teacherId);
            return `
              <div class="card card-tight">
                <div class="card-header" style="margin-bottom:8px;">
                  <div>
                    <div class="row-title">${esc(p.subject)} · ${esc(tch ? tch.name : "待分配")}</div>
                    <div class="row-meta num">有效期至 ${esc(p.validUntil)}</div>
                  </div>
                  <span class="pill pill-teal">${esc(p.status)}</span>
                </div>
                <div class="stat-strip">
                  <div class="stat-tile"><div class="stat-num">${p.trialCredits}</div><div class="stat-lbl">试课额度</div></div>
                  <div class="stat-tile amber"><div class="stat-num">${p.compCredits}</div><div class="stat-lbl">补偿试课额度</div></div>
                  <div class="stat-tile accent"><div class="stat-num">${p.regularCredits}</div><div class="stat-lbl">正课课时</div></div>
                </div>
              </div>
            `;
          }).join("")}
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
          <span class="section-meta">回执确认后 7 天内有效</span>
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

    // Complaint view (3-element required student-only form)
    const selectableBookings = DATA.bookings.filter((b) => b.studentId === s.id);
    const myComplaints = DATA.complaints.filter((c) => c.studentId === s.id);
    return `
      <div class="section-bar">
        <h3 class="section-heading">课程投诉</h3>
        <span class="section-meta">仅学生端可提交</span>
      </div>

      <div class="card">
        <div class="card-subtitle" style="margin-bottom:10px;">三要素必填：选择具体课程预约（自动绑定授课老师）→ 问题分类 → 问题描述。</div>
        <div class="field-error" id="complaint-error"></div>

        <div class="form-group">
          <label class="form-label">1. 选择课程预约<span class="req-star">*</span></label>
          <select class="select" id="cmp-booking">
            <option value="">请选择要反馈的课程…</option>
            ${selectableBookings.map((b) => `<option value="${b.id}">${esc(b.dateTime.slice(0, 10))} ${esc(b.subject)} · ${esc(b.lessonTitle)}（${esc(b.teacherName)}）</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">自动绑定老师</label>
          <input class="input" id="cmp-teacher-display" type="text" readonly value="" placeholder="选择课程后自动填入" style="background:var(--surface-muted);" />
        </div>
        <div class="form-group">
          <label class="form-label">2. 问题分类<span class="req-star">*</span></label>
          <select class="select" id="cmp-category">
            <option value="">请选择问题分类…</option>
            <option value="迟到/缺勤">迟到 / 缺勤</option>
            <option value="课堂质量/进度">课堂质量 / 进度</option>
            <option value="回放/回执异常">回放 / 回执异常</option>
            <option value="设备/网络问题">设备 / 网络问题</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">3. 问题描述<span class="req-star">*</span></label>
          <textarea class="textarea" id="cmp-desc" placeholder="请描述具体时间点或遇到的问题，方便教务快速核实"></textarea>
        </div>
        <button class="btn btn-primary btn-block" id="submit-complaint-btn" data-action="submit-complaint">提交投诉工单</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">我的提交记录</h3>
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
              <div style="margin-top:4px;font-size:12px;">${esc(c.description)}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- MODALS & DRAWERS ---------------- */
  function buildExportText() {
    const rows = getFilteredDataRecords();
    if (state.exportFormat === "json") {
      return JSON.stringify(rows.map((r) => ({
        id: r.id,
        pool: r.pool,
        collection: r.collection,
        title: r.title,
        refId: r.refId,
        status: r.status,
        updatedAt: r.updatedAt
      })), null, 2);
    }
    const header = "id,数据池,集合,标题,业务编号,状态,更新时间";
    const lines = rows.map((r) => `${r.id},${r.pool},${r.collection},"${r.title}",${r.refId},${r.status},${r.updatedAt}`);
    return [header, ...lines].join("\n");
  }

  function renderModal() {
    const root = document.getElementById("modal-root");
    if (!state.modal) {
      root.innerHTML = "";
      return;
    }

    const m = state.modal;
    let body = "";

    if (m.type === "expiry-modal") {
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
          <label class="form-label">备注说明（写入操作记录）</label>
          <input class="input" id="expiry-note-input" type="text" placeholder="例如：续期沟通完成 / 教务统一顺延" />
        </div>
        <button class="btn btn-primary btn-block" id="save-expiry-btn" data-action="save-expiry" data-id="${a.id}">保存有效期并记录审计</button>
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
        body = `
          <div class="modal-header">
            <div class="modal-title">课程包详情 · ${esc(p.subject)}</div>
            <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
          </div>

          <div class="notice" style="margin-bottom:12px;">
            <div style="font-weight:700;color:var(--slate);margin-bottom:6px;">原始建包数据</div>
            <div class="kv-list">
              <div class="kv-row" style="padding:5px 0;"><span class="kv-key">建包编号</span><span class="kv-val num">${esc(p.packageId)}</span></div>
              <div class="kv-row" style="padding:5px 0;"><span class="kv-key">关联老师 / 科目</span><span class="kv-val">${esc(tch ? tch.name : "未绑定")} · ${esc(p.subject)}</span></div>
              <div class="kv-row" style="padding:5px 0;"><span class="kv-key">创建日期</span><span class="kv-val num">${esc(p.createdAt)}</span></div>
              <div class="kv-row" style="padding:5px 0;"><span class="kv-key">初始课时构成</span><span class="kv-val num">试课 ${p.initialTrial} / 补偿 ${p.initialComp} / 正课 ${p.initialRegular}</span></div>
              <div class="kv-row" style="padding:5px 0;"><span class="kv-key">当前状态</span><span class="kv-val"><span class="pill ${p.status === "使用中" ? "pill-teal" : "pill-rose"}">${esc(p.status)}</span></span></div>
            </div>
          </div>

          <div class="form-label" style="margin-bottom:6px;">当前剩余课时构成</div>
          <div class="stat-strip" style="margin-bottom:12px;">
            <div class="stat-tile"><div class="stat-num" id="pkg-trial-val">${p.trialCredits}</div><div class="stat-lbl">试课额度</div></div>
            <div class="stat-tile amber"><div class="stat-num" id="pkg-comp-val">${p.compCredits}</div><div class="stat-lbl">补偿试课额度</div></div>
            <div class="stat-tile accent"><div class="stat-num" id="pkg-reg-val">${p.regularCredits}</div><div class="stat-lbl">正课课时</div></div>
          </div>

          <div class="card card-tight" style="background:var(--surface-muted);margin-bottom:12px;">
            <div class="form-label" style="margin-bottom:8px;">追加课时</div>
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

          <div class="form-label" style="margin-bottom:8px;">管理端追加记录时间轴（${p.appendLogs.length} 条）</div>
          <div class="timeline">
            ${p.appendLogs.map((l) => `
              <div class="tl-item ${l.type === "init" ? "init" : l.type === "comp" ? "comp" : ""}">
                <div class="tl-time">${esc(l.time)} · ${esc(l.operator)}</div>
                <div class="tl-title">${esc(l.deltaText)}</div>
                <div class="tl-note">${esc(l.note)}</div>
              </div>
            `).join("")}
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
          <div class="kv-row"><span class="kv-key">当前数据池</span><span class="kv-val">${esc(r.pool === "real" ? "真实数据" : r.pool === "demo" ? "演示数据" : r.pool === "anomaly" ? "异常未分类" : "已归档")}</span></div>
          <div class="kv-row"><span class="kv-key">更新时间</span><span class="kv-val num">${esc(r.updatedAt)}</span></div>
        </div>
        <div class="notice" style="margin-bottom:10px;">${esc(r.detail)}</div>
        ${r.missingFields ? `
          <div class="notice amber" style="margin-bottom:12px;">
            <strong>缺失字段：</strong>${esc(r.missingFields.join("、"))}<br/>
            <strong>建议修复：</strong>${esc(r.suggestedFix)}
          </div>
        ` : ""}
        ${r.pool === "anomaly" ? `
          <div class="btn-row">
            <button class="btn btn-primary btn-sm" data-action="classify-record" data-id="${r.id}" data-target-pool="real">归入真实数据</button>
            <button class="btn btn-soft btn-sm" data-action="classify-record" data-id="${r.id}" data-target-pool="demo">归入演示数据</button>
          </div>
          <div style="margin-top:8px;">
            <button class="btn btn-amber-soft btn-block btn-sm" data-action="classify-record" data-id="${r.id}" data-target-pool="archived">归档处理</button>
          </div>
        ` : ""}
      `;
    } else if (m.type === "log-detail") {
      const l = DATA.operationLogs.find((x) => x.id === m.id);
      body = `
        <div class="modal-header">
          <div class="modal-title">审计变更详情</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-list" style="margin-bottom:10px;">
          <div class="kv-row"><span class="kv-key">操作时间</span><span class="kv-val num">${esc(l.time)}</span></div>
          <div class="kv-row"><span class="kv-key">操作人</span><span class="kv-val">${esc(l.operator)}</span></div>
          <div class="kv-row"><span class="kv-key">所属模块 / 模式</span><span class="kv-val">${esc(l.module)} · ${l.dataMode === "real" ? "真实数据" : "演示数据"}</span></div>
          <div class="kv-row"><span class="kv-key">操作对象</span><span class="kv-val">${esc(l.target)}</span></div>
        </div>
        <div class="notice" style="margin-bottom:8px;"><strong>变更前：</strong>${esc(l.beforeVal)}</div>
        <div class="notice teal" style="margin-bottom:8px;"><strong>变更后：</strong>${esc(l.afterVal)}</div>
        <div class="row-meta">${esc(l.detail)}</div>
      `;
    } else if (m.type === "export-modal") {
      const txt = buildExportText();
      body = `
        <div class="modal-header">
          <div class="modal-title">导出当前筛选快照</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="seg-control" style="margin-bottom:10px;">
          <button class="seg-btn ${state.exportFormat === "csv" ? "active" : ""}" data-export-format="csv">CSV 格式</button>
          <button class="seg-btn ${state.exportFormat === "json" ? "active" : ""}" data-export-format="json">JSON 格式</button>
        </div>
        <textarea class="textarea num" readonly style="min-height:170px;font-size:11.5px;margin-bottom:10px;">${esc(txt)}</textarea>
        <button class="btn btn-primary btn-block" data-action="copy-export-snapshot">一键复制快照内容</button>
      `;
    } else if (m.type === "archive-confirm") {
      const targets = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed);
      body = `
        <div class="modal-header">
          <div class="modal-title">归档已完成记录</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice amber" style="margin-bottom:12px;">将把 <strong>${targets.length} 条</strong>已完成记录移入「已归档」池留存，并在操作记录生成审计条目。执行后支持一键撤销恢复。</div>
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
          <div class="modal-title">签发邀请码</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice amber" style="margin-bottom:10px;">管理员账号豁免且禁止自签发，仅可签发老师端或学生端邀请码。</div>
        <div class="form-group">
          <label class="form-label">目标身份</label>
          <select class="select" id="inv-role">
            <option value="老师端">老师端</option>
            <option value="学生端">学生端</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">用途备注</label>
          <input class="input" id="inv-note" type="text" placeholder="例如：春季英语体验学员" />
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-issue-invite">立即签发演示邀请码</button>
      `;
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

    if (state.dataMode === "real") {
      content = renderRealIsolationEmpty();
    } else if (state.role === "admin") {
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
        <div class="footer-note">青伴课堂管理小程序 v${esc(DATA.version)} · 独立 H5 演示预览</div>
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
    }
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-role],[data-subnav],[data-action],[data-account-filter],[data-teacher-tab],[data-teacher-course-tab],[data-data-main-tab],[data-data-pool],[data-data-collection],[data-log-module],[data-log-mode],[data-subject-filter],[data-export-format]");
    if (!el) return;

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
    if (el.dataset.teacherTab) { state.teacherTab = el.dataset.teacherTab; render(); return; }
    if (el.dataset.teacherCourseTab) { state.teacherCourseTab = el.dataset.teacherCourseTab; render(); return; }
    if (el.dataset.dataMainTab) { state.dataMainTab = el.dataset.dataMainTab; render(); return; }
    if (el.dataset.dataPool) { state.dataPool = el.dataset.dataPool; state.dataCollectionFilter = "全部"; render(); return; }
    if (el.dataset.dataCollection) { state.dataCollectionFilter = el.dataset.dataCollection; render(); return; }
    if (el.dataset.logModule) { state.logModuleFilter = el.dataset.logModule; render(); return; }
    if (el.dataset.logMode) { state.logModeFilter = el.dataset.logMode; render(); return; }
    if (el.dataset.subjectFilter) { state.studentSubjectFilter = el.dataset.subjectFilter; render(); return; }
    if (el.dataset.exportFormat) { state.exportFormat = el.dataset.exportFormat; renderModal(); return; }

    const action = el.dataset.action;

    if (action === "toggle-data-mode") {
      state.dataMode = state.dataMode === "demo" ? "real" : "demo";
      showToast(state.dataMode === "demo" ? "已切回演示数据" : "已进入真实数据隔离保护视图");
      render();
    } else if (action === "dismiss-iso") {
      state.isoDismissed = true;
      render();
    } else if (action === "close-modal" || (action === "close-modal-backdrop" && e.target === el)) {
      state.modal = null;
      renderModal();
    } else if (action === "jump-admin") {
      state.role = "admin";
      state.subnav.admin = el.dataset.target;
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
    } else if (action === "open-expiry-modal") {
      state.modal = { type: "expiry-modal", id: el.dataset.id };
      renderModal();
    } else if (action === "pick-expiry-preset") {
      const inp = document.getElementById("expiry-date-input");
      const btns = document.querySelectorAll(".preset-btn[data-action='pick-expiry-preset']");
      btns.forEach((b) => b.classList.remove("active"));
      el.classList.add("active");
      if (inp) {
        if (el.dataset.days === "forever") {
          inp.value = "";
          inp.dataset.forever = "1";
        } else {
          inp.dataset.forever = "";
          inp.value = addDays(TODAY, Number(el.dataset.days));
        }
      }
    } else if (action === "save-expiry") {
      const a = getAccount(el.dataset.id);
      const inp = document.getElementById("expiry-date-input");
      const noteInp = document.getElementById("expiry-note-input");
      const isForever = inp && inp.dataset.forever === "1";
      const nextVal = isForever ? "长期有效" : (inp && inp.value ? inp.value : "长期有效");
      const oldVal = a.validUntil;
      const note = (noteInp && noteInp.value.trim()) || "管理端手动调整有效期";
      a.validUntil = nextVal;
      a.logs.unshift({ time: nowTimeStr(), action: "调整有效期", note: `${oldVal} → ${nextVal}（${note}）` });
      addAuditLog({
        module: "账号",
        dataMode: "demo",
        target: `${a.name}（${a.id}）`,
        action: "调整账号有效期",
        beforeVal: `有效期至：${oldVal}`,
        afterVal: `有效期至：${nextVal}`,
        detail: note
      });
      state.modal = null;
      showToast(`已更新有效期至 ${nextVal}`);
      render();
    } else if (action === "toggle-account-status") {
      const a = getAccount(el.dataset.id);
      const oldStatus = a.status === "active" ? "正常" : "已停用";
      a.status = a.status === "active" ? "disabled" : "active";
      const newStatus = a.status === "active" ? "正常" : "已停用";
      a.logs.unshift({ time: nowTimeStr(), action: a.status === "active" ? "恢复启用" : "停用冻结账号", note: `${oldStatus} → ${newStatus}` });
      addAuditLog({
        module: "账号",
        dataMode: "demo",
        target: `${a.name}（${a.id}）`,
        action: a.status === "active" ? "恢复启用账号" : "停用冻结账号",
        beforeVal: `状态：${oldStatus}`,
        afterVal: `状态：${newStatus}`,
        detail: a.status === "active" ? "恢复可用并解除课时冻结" : "已冻结剩余课时并取消未完课预约"
      });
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
      addAuditLog({
        module: "老师",
        dataMode: "demo",
        target: `${t.name}（${t.id}）`,
        action: "调整老师等级",
        beforeVal: `等级：${oldLv} 级`,
        afterVal: `等级：${t.level} 级`,
        detail: "管理端在教师详情页手动调整"
      });
      showToast(`已将 ${t.name} 调整为 ${t.level} 级`);
      render();
    } else if (action === "open-approve-modal") {
      state.modal = { type: "approve-modal", id: el.dataset.id };
      renderModal();
    } else if (action === "approve-teacher") {
      const t = getTeacher(el.dataset.id);
      t.status = "active";
      t.level = el.dataset.level;
      addAuditLog({
        module: "老师",
        dataMode: "demo",
        target: `${t.name}（${t.id}）`,
        action: "审核通过入驻",
        beforeVal: "状态：待审核",
        afterVal: `状态：正常 / 等级 ${t.level} 级`,
        detail: "通过审核工作台确认入驻"
      });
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
    } else if (action === "open-package-detail") {
      state.modal = { type: "package-detail", studentId: el.dataset.studentId, packageId: el.dataset.packageId };
      renderModal();
    } else if (action === "confirm-append-credit") {
      const found = findPackage(el.dataset.studentId, el.dataset.packageId);
      if (!found) return;
      const { student: s, pkg: p } = found;
      const typeKey = document.getElementById("append-credit-type").value;
      const qty = Math.max(1, parseInt(document.getElementById("append-credit-qty").value || "1", 10));
      const note = (document.getElementById("append-credit-note").value || "").trim() || "管理端手动追加";
      const labelMap = { regularCredits: "正课课时", compCredits: "补偿试课额度", trialCredits: "试课额度" };
      const label = labelMap[typeKey] || "正课课时";
      const oldVal = p[typeKey];
      p[typeKey] += qty;
      p.appendLogs.unshift({
        time: nowTimeStr(),
        type: typeKey === "compCredits" ? "comp" : "append",
        deltaText: `${label} +${qty}`,
        note,
        operator: "陈思远"
      });
      addAuditLog({
        module: "课时包",
        dataMode: "demo",
        target: `${p.packageId}（${s.name}）`,
        action: `追加${label}`,
        beforeVal: `${label}：${oldVal} 节`,
        afterVal: `${label}：${p[typeKey]} 节`,
        detail: note
      });
      showToast(`已为 ${s.name} 追加${label} +${qty}`);
      render();
    } else if (action === "open-data-detail") {
      state.modal = { type: "data-detail", id: el.dataset.id };
      renderModal();
    } else if (action === "classify-record") {
      const r = getDataRecord(el.dataset.id);
      if (!r) return;
      const poolNames = { real: "真实数据", demo: "演示数据", anomaly: "异常未分类", archived: "已归档" };
      const oldPool = r.pool;
      const nextPool = el.dataset.targetPool;
      r.pool = nextPool;
      r.status = nextPool === "archived" ? "已归档" : "正常";
      r.updatedAt = nowTimeStr();
      addAuditLog({
        module: "数据治理",
        dataMode: nextPool === "real" ? "real" : "demo",
        target: `${r.title}（${r.refId}）`,
        action: `数据池归类：${poolNames[nextPool]}`,
        beforeVal: `数据池：${poolNames[oldPool]}`,
        afterVal: `数据池：${poolNames[nextPool]}`,
        detail: `已从「${poolNames[oldPool]}」迁移至「${poolNames[nextPool]}」`
      });
      state.modal = null;
      showToast(`已将记录移至「${poolNames[nextPool]}」`);
      render();
    } else if (action === "open-log-detail") {
      state.modal = { type: "log-detail", id: el.dataset.id };
      renderModal();
    } else if (action === "open-export-modal") {
      state.modal = { type: "export-modal" };
      renderModal();
    } else if (action === "copy-export-snapshot") {
      copyText(buildExportText(), "已复制当前筛选快照");
    } else if (action === "open-archive-completed-modal") {
      state.modal = { type: "archive-confirm" };
      renderModal();
    } else if (action === "confirm-archive-completed") {
      const targets = DATA.dataRecords.filter((r) => (r.pool === "real" || r.pool === "demo") && r.completed);
      state.lastArchiveSnapshot = targets.map((r) => ({ id: r.id, pool: r.pool, status: r.status }));
      targets.forEach((r) => {
        r.pool = "archived";
        r.status = "已归档";
        r.updatedAt = nowTimeStr();
      });
      addAuditLog({
        module: "数据治理",
        dataMode: "demo",
        target: `批量已完成记录（${targets.length} 条）`,
        action: "归档已完成记录",
        beforeVal: `待归档已完成记录：${targets.length} 条`,
        afterVal: "全部转入已归档池",
        detail: "支持通过通知栏撤销恢复原数据池"
      });
      state.modal = null;
      render();
      showToast(`已归档 ${targets.length} 条已完成记录`, "撤销", "undo-archive-completed");
    } else if (action === "undo-archive-completed") {
      if (state.lastArchiveSnapshot) {
        state.lastArchiveSnapshot.forEach((snap) => {
          const r = getDataRecord(snap.id);
          if (r) { r.pool = snap.pool; r.status = snap.status; }
        });
        state.lastArchiveSnapshot = null;
        showToast("已撤销归档，记录已恢复原数据池");
        render();
      }
    } else if (action === "open-invite-modal") {
      state.modal = { type: "invite-modal" };
      renderModal();
    } else if (action === "confirm-issue-invite") {
      const roleLabel = document.getElementById("inv-role").value;
      const note = (document.getElementById("inv-note").value || "").trim() || "演示签发邀请码";
      const code = `QB-${roleLabel === "老师端" ? "T" : "S"}-${Math.floor(1000 + Math.random() * 9000)}`;
      DATA.invites.unshift({ code, roleLabel, note, status: "未使用", createdAt: TODAY });
      addAuditLog({
        module: "账号",
        dataMode: "demo",
        target: `${code}（${roleLabel}）`,
        action: "签发邀请码",
        beforeVal: "无",
        afterVal: `状态：未使用`,
        detail: note
      });
      state.modal = null;
      showToast(`已签发邀请码 ${code}`);
      render();
    } else if (action === "resolve-complaint") {
      const c = DATA.complaints.find((x) => x.id === el.dataset.id);
      if (c) {
        c.status = "已办结";
        addAuditLog({
          module: "投诉",
          dataMode: "demo",
          target: `${c.id}（${c.studentName} → ${c.teacherName}）`,
          action: "投诉工单办结",
          beforeVal: "状态：处理中",
          afterVal: "状态：已办结",
          detail: c.category
        });
        showToast("投诉工单已标记办结");
        render();
      }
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
      addAuditLog({
        module: "回执",
        dataMode: "demo",
        target: `${b.studentName} · ${b.lessonTitle}`,
        action: "提交课堂回执",
        beforeVal: "状态：待回执 / 回放未锚定",
        afterVal: `状态：已回执 / 回放有效至 ${expire}`,
        detail: `出勤：${attendance}；已完成 6 项必填校验`
      });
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
      const s = getStudent(DATA.currentStudentId);
      const dt = document.getElementById("book-date").value || addDays(TODAY, 2);
      const slot = document.getElementById("book-slot").value || "18:30-19:30";
      const creditType = el.dataset.creditType;
      DATA.bookings.unshift({
        id: `bk_${Date.now()}`,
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
      addAuditLog({
        module: "学生",
        dataMode: "demo",
        target: `${s.name} → ${t.name}`,
        action: "新建课程预约",
        beforeVal: "无",
        afterVal: `${dt} ${slot}（${creditType}）`,
        detail: `${t.subject} · 学生端预约确认`
      });
      state.modal = null;
      state.subnav.student = "courses";
      showToast(`已预约 ${t.name} 老师 ${dt} ${slot}`);
      render();
    } else if (action === "cancel-booking") {
      const idx = DATA.bookings.findIndex((b) => b.id === el.dataset.id);
      if (idx >= 0) {
        const b = DATA.bookings[idx];
        DATA.bookings.splice(idx, 1);
        addAuditLog({
          module: "学生",
          dataMode: "demo",
          target: `${b.studentName} · ${b.lessonTitle}`,
          action: "取消未开课预约",
          beforeVal: `已预约（${b.dateTime}）`,
          afterVal: "已取消",
          detail: "学生端主动取消预约"
        });
        showToast("已取消该预约");
        render();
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
      const s = getStudent(DATA.currentStudentId);
      const cmpId = `cmp_${Date.now()}`;
      DATA.complaints.unshift({
        id: cmpId,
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
      addAuditLog({
        module: "投诉",
        dataMode: "demo",
        target: `关联${b.teacherName}（${b.id}）`,
        action: "提交课程投诉",
        beforeVal: "无",
        afterVal: `新建工单 ${cmpId}（处理中）`,
        detail: `分类：${category}；${desc}`
      });
      showToast("投诉已提交，教务将尽快核实处理");
      render();
    }
  });

  render();
})();
