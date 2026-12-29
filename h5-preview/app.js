(function () {
  "use strict";

  const clone = (v) => JSON.parse(JSON.stringify(v));

  const state = {
    role: "admin",
    dataMode: "demo",
    subnav: {
      admin: "overview",
      teacher: "workspace",
      student: "teachers"
    },
    teacherTab: "normal",
    teacherSubview: null,
    studentTab: "list",
    studentSubview: null,
    accountTab: "teacher",
    accountSearch: "",
    accountFilter: "all",
    teacherSearch: "",
    teacherSort: "default",
    studentSearch: "",
    studentSort: "default",
    dataCenterTab: "demo",
    studentSubjectFilter: "全部",
    studentDetailId: null,
    selectedAccountId: null,
    modal: null,
    toastTimer: null,
    data: clone(window.QINGBAN_INITIAL_DATA)
  };

  function nowFormatted() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function addDaysFormatted(baseDate, days) {
    const d = new Date(baseDate.getTime() + days * 24 * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const root = document.getElementById("toast-root");
    root.innerHTML = `<div class="toast">${esc(msg)}</div>`;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      root.innerHTML = "";
    }, 2400);
  }

  function logOp(detail, actor) {
    state.data.operationLogs.unshift({
      time: nowFormatted().slice(0, 16),
      actor: actor || "演示管理员",
      detail
    });
  }

  function getTeacher(id) {
    return state.data.teachers.find((t) => t.id === id);
  }

  function getStudent(id) {
    return state.data.students.find((s) => s.id === id);
  }

  function pendingReceiptCount() {
    return state.data.bookings.filter((b) => b.status === "pending_receipt").length;
  }

  function pendingComplaintCount() {
    return state.data.complaints.filter((c) => c.status === "pending").length;
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(`已复制${label}`)).catch(() => showToast(`已准备复制${label}`));
    } else {
      showToast(`已复制${label}`);
    }
  }

  function renderHeader() {
    const isDemo = state.dataMode === "demo";
    return `
      <header class="top-header">
        <div class="brand-row">
          <div class="brand-title">青伴课堂管理小程序</div>
          <span class="version-pill">v${esc(state.data.version)}</span>
        </div>
        <div class="isolation-bar ${isDemo ? "demo" : "real"}">
          <span>${isDemo ? "演示数据 · 与真实库严格隔离" : "真实数据视图 · H5 预览已拦截写入"}</span>
          <button class="mode-toggle-btn" data-action="toggle-data-mode">${isDemo ? "切至真实隔离" : "切回演示数据"}</button>
        </div>
        <div class="role-switcher">
          <button class="role-btn ${state.role === "admin" ? "active" : ""}" data-role="admin">管理端</button>
          <button class="role-btn ${state.role === "teacher" ? "active" : ""}" data-role="teacher">老师端</button>
          <button class="role-btn ${state.role === "student" ? "active" : ""}" data-role="student">学生端</button>
        </div>
      </header>
    `;
  }

  function renderSubnav() {
    let items = [];
    if (state.role === "admin") {
      items = [
        { key: "overview", label: "总览" },
        { key: "accounts", label: "账号管理" },
        { key: "teachers", label: "教师管理", badge: pendingReceiptCount() },
        { key: "students", label: "学生管理", badge: pendingComplaintCount() },
        { key: "data", label: "数据管理" }
      ];
    } else if (state.role === "teacher") {
      items = [
        { key: "workspace", label: "回执与课程", badge: pendingReceiptCount() },
        { key: "packages", label: "课时包总览" },
        { key: "profile", label: "我的资料" }
      ];
    } else {
      items = [
        { key: "teachers", label: "找老师" },
        { key: "bookings", label: "我的课程与回放", badge: pendingComplaintCount() }
      ];
    }
    const cur = state.subnav[state.role];
    return `
      <nav class="subnav-bar">
        ${items.map((item) => `
          <button class="subnav-btn ${cur === item.key ? "active" : ""}" data-subnav="${item.key}">
            ${esc(item.label)}
            ${item.badge ? `<span class="badge badge-red">${item.badge}</span>` : ""}
          </button>
        `).join("")}
      </nav>
    `;
  }

  function renderRealIsolationEmpty() {
    return `
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">真实数据隔离保护</div>
          <span class="badge badge-red">已隔离</span>
        </div>
        <div class="notice-box notice-danger">
          当前处于「真实数据」隔离视图。本 H5 预览站点仅用于在浏览器端验证界面与交互流程，不直连线上数据库，避免污染真实数据或泄露隐私。
        </div>
        <div style="margin-top:12px;">
          <button class="btn btn-primary btn-block" data-action="toggle-data-mode">切回演示数据继续体验</button>
        </div>
      </div>
    `;
  }

  /* ---------------- ADMIN VIEWS ---------------- */
  function renderAdminOverview() {
    const activeTeachers = state.data.teachers.filter((t) => t.status === "active").length;
    const reviewTeachers = state.data.teachers.filter((t) => t.status === "pending_review").length;
    const activeStudents = state.data.students.filter((s) => s.status === "active").length;
    const activePackages = state.data.packages.filter((p) => !p.frozen).length;

    return `
      <div class="notice-box">
        <strong>视角复用说明：</strong>顶部切换「管理端 / 老师端 / 学生端」复用对应真实功能页面，底层严格隔离演示数据与真实数据。
      </div>
      <div class="kpi-grid">
        <button class="kpi-card" data-jump-role="admin" data-jump-subnav="teachers">
          <div class="kpi-label">待回执</div>
          <div class="kpi-value">${pendingReceiptCount()}</div>
          <div class="kpi-hint">进入教师管理 →</div>
        </button>
        <button class="kpi-card" data-jump-role="admin" data-jump-subnav="students">
          <div class="kpi-label">待处理投诉</div>
          <div class="kpi-value">${pendingComplaintCount()}</div>
          <div class="kpi-hint">进入学生管理 →</div>
        </button>
        <button class="kpi-card" data-jump-role="admin" data-jump-subnav="teachers">
          <div class="kpi-label">在岗老师</div>
          <div class="kpi-value">${activeTeachers}</div>
          <div class="kpi-hint">待审核 ${reviewTeachers} 人 →</div>
        </button>
        <button class="kpi-card" data-jump-role="admin" data-jump-subnav="students">
          <div class="kpi-label">活跃学员</div>
          <div class="kpi-value">${activeStudents}</div>
          <div class="kpi-hint">进行中课时包 ${activePackages} 个 →</div>
        </button>
      </div>
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">核心业务规则提示</div>
          <span class="badge badge-emerald">v1.0.0</span>
        </div>
        <div class="kv-row"><span>课时体系</span><strong>试课额度 / 补偿试课额度 / 正课课时</strong></div>
        <div class="kv-row"><span>回放有效期锚点</span><strong>回执确认发送时间 + 7 天</strong></div>
        <div class="kv-row"><span>停用规则</span><span class="muted">冻结剩余课时 · 取消未完课预约 · 已完课走 48 小时消课</span></div>
      </div>
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">快捷入口</div>
        </div>
        <div class="btn-grid">
          <button class="btn btn-navy" data-subnav="accounts">账号与邀请码</button>
          <button class="btn btn-primary" data-subnav="teachers">审核工作台 (${reviewTeachers})</button>
          <button class="btn btn-outline" data-subnav="students">学生与投诉</button>
          <button class="btn btn-outline" data-subnav="data">数据管理中心</button>
        </div>
      </div>
    `;
  }

  function renderAdminAccounts() {
    if (state.selectedAccountId) {
      const tch = getTeacher(state.selectedAccountId);
      const stu = getStudent(state.selectedAccountId);
      const target = tch || stu;
      if (target) {
        return `
          <button class="btn btn-outline btn-sm" data-action="back-accounts">← 返回账号列表</button>
          <div class="card">
            <div class="card-title-row">
              <div class="card-title">${esc(target.name)} · 账号详情</div>
              <span class="badge ${target.status === "disabled" ? "badge-red" : "badge-emerald"}">${target.status === "disabled" ? "已停用" : "正常"}</span>
            </div>
            <div class="kv-row"><span>账号类型</span><strong>${tch ? "老师端账号" : "学生端账号"}</strong></div>
            <div class="kv-row"><span>${tch ? "主授科目" : "年级"}</span><span>${esc(tch ? target.subject : target.grade)}</span></div>
            <div class="kv-row"><span>有效期至</span><span>${esc(target.validUntil || "长期有效（可手动调整）")}</span></div>
            <div class="notice-box notice-warn" style="margin-top:10px;">${esc(state.data.adminNote)}</div>
            <div class="btn-grid" style="margin-top:12px;">
              <button class="btn ${target.status === "disabled" ? "btn-primary" : "btn-warn"}" data-action="toggle-account-status" data-id="${target.id}">${target.status === "disabled" ? "恢复启用" : "停用账号"}</button>
              <button class="btn btn-outline" data-action="renew-account" data-id="${target.id}">顺延有效期 90 天</button>
            </div>
          </div>
        `;
      }
    }

    const list = state.accountTab === "teacher" ? state.data.teachers : state.data.students;
    const filtered = list.filter((item) => {
      const matchName = !state.accountSearch || item.name.includes(state.accountSearch);
      const matchStatus = state.accountFilter === "all" || (state.accountFilter === "disabled" ? item.status === "disabled" : item.status !== "disabled");
      return matchName && matchStatus;
    });

    return `
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">账号管理</div>
          <button class="btn btn-primary btn-sm" data-action="open-invite-modal">签发邀请码</button>
        </div>
        <div class="segmented" style="margin-bottom:10px;">
          <button class="seg-btn ${state.accountTab === "teacher" ? "active" : ""}" data-account-tab="teacher">老师账号</button>
          <button class="seg-btn ${state.accountTab === "student" ? "active" : ""}" data-account-tab="student">学生账号</button>
        </div>
        <div class="toolbar" style="margin-bottom:10px;">
          <input class="input" id="account-search-input" placeholder="搜索姓名..." value="${esc(state.accountSearch)}" />
          <select class="select" id="account-filter-select">
            <option value="all" ${state.accountFilter === "all" ? "selected" : ""}>全部状态</option>
            <option value="active" ${state.accountFilter === "active" ? "selected" : ""}>正常</option>
            <option value="disabled" ${state.accountFilter === "disabled" ? "selected" : ""}>已停用</option>
          </select>
        </div>
        <div class="list-stack">
          ${filtered.map((item) => `
            <div class="row-item" data-action="open-account-detail" data-id="${item.id}">
              <div class="avatar ${state.accountTab === "teacher" ? "" : "emerald"}">${esc(item.name.slice(0, 1))}</div>
              <div class="row-main">
                <div class="row-title">
                  ${esc(item.name)}
                  <span class="badge ${item.status === "disabled" ? "badge-red" : "badge-emerald"}">${item.status === "disabled" ? "已停用" : "正常"}</span>
                </div>
                <div class="row-sub">${state.accountTab === "teacher" ? `${esc(item.subject)} · ${esc(item.school)}` : `${esc(item.grade)} · 有效期至 ${esc(item.validUntil)}`}</div>
              </div>
              <span class="muted">详情 ›</span>
            </div>
          `).join("") || `<div class="empty-state">暂无匹配账号</div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-title-row">
          <div class="card-title">邀请码管理与防自锁</div>
          <span class="badge badge-amber">管理员豁免</span>
        </div>
        <div class="notice-box notice-warn" style="margin-bottom:10px;">
          <strong>管理员防自锁保护：</strong>管理员账号豁免邀请码注册限制，系统禁止向管理员自身签发或作废管理员身份，防止误锁死。
        </div>
        <div class="list-stack">
          ${state.data.inviteCodes.map((inv) => `
            <div class="row-item" style="cursor:default;">
              <div class="row-main">
                <div class="row-title">
                  <span>${esc(inv.code)}</span>
                  <span class="badge ${inv.status === "active" ? "badge-emerald" : inv.status === "used" ? "badge-navy" : "badge-gray"}">${inv.status === "active" ? "有效" : inv.status === "used" ? "已使用" : "已作废"}</span>
                </div>
                <div class="row-sub">${esc(inv.role)} · 有效期 ${inv.validDays} 天（至 ${esc(inv.expiresAt)}）</div>
              </div>
              ${inv.status === "active" ? `<button class="btn btn-warn btn-sm" data-action="void-reissue-invite" data-id="${inv.id}">作废重发</button>` : ""}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderAdminTeachers() {
    if (state.teacherSubview) {
      const t = getTeacher(state.teacherSubview.id);
      if (t) {
        const sub = state.teacherSubview.view;
        const tBookings = state.data.bookings.filter((b) => b.teacherId === t.id);
        return `
          <button class="btn btn-outline btn-sm" data-action="back-teachers">← 返回教师管理</button>
          <div class="card">
            <div class="card-title-row">
              <div class="card-title">${esc(t.name)} · ${sub === "profile" ? "老师资料卡" : sub === "courses" ? "课程数据" : "回执管理"}</div>
              <span class="badge badge-navy">${esc(t.level)} 级</span>
            </div>
            ${sub === "profile" ? `
              <div class="kv-row"><span>主授科目</span><strong>${esc(t.subject)}</strong></div>
              <div class="kv-row"><span>授课学段</span><span>${esc(t.gradeRange)}</span></div>
              <div class="kv-row"><span>毕业/在读院校</span><span>${esc(t.school)}</span></div>
              <div class="kv-row"><span>企微群编号</span><span>${esc(t.wecomCode)}</span></div>
              <div class="kv-row"><span>个人简介</span><span class="muted">${esc(t.bio)}</span></div>
            ` : sub === "courses" ? `
              <div class="kv-row"><span>累计试课</span><strong>${t.trialCount} 节</strong></div>
              <div class="kv-row"><span>累计正课</span><strong>${t.regularCount} 节</strong></div>
              <div class="kv-row"><span>转化率</span><strong>${t.conversionRate}%</strong></div>
              <div class="kv-row"><span>剩余赠课额度</span><strong>${t.giftCredits} 节</strong></div>
            ` : `
              <div class="list-stack">
                ${tBookings.map((b) => {
                  const s = getStudent(b.studentId);
                  return `
                    <div class="row-item" style="cursor:default;">
                      <div class="row-main">
                        <div class="row-title">
                          ${esc(s ? s.name : b.studentId)} · ${esc(b.subject)}
                          <span class="badge ${b.status === "pending_receipt" ? "badge-red" : "badge-emerald"}">${b.status === "pending_receipt" ? "待回执" : "已回执"}</span>
                        </div>
                        <div class="row-sub">预约时间：${esc(b.scheduledAt)} · 类型：${esc(b.courseType)}</div>
                        ${b.receipt ? `<div class="row-sub">回放有效至：${esc(b.receipt.expiresAt)}</div>` : ""}
                      </div>
                    </div>
                  `;
                }).join("") || `<div class="empty-state">暂无课程回执记录</div>`}
              </div>
            `}
          </div>
        `;
      }
    }

    const normalList = state.data.teachers
      .filter((t) => (state.teacherTab === "normal" ? t.status !== "pending_review" : t.status === "pending_review"))
      .filter((t) => !state.teacherSearch || t.name.includes(state.teacherSearch) || t.subject.includes(state.teacherSearch));

    if (state.teacherSort === "conv") {
      normalList.sort((a, b) => b.conversionRate - a.conversionRate);
    } else if (state.teacherSort === "pending") {
      normalList.sort((a, b) => b.pendingReceipts - a.pendingReceipts);
    }

    const reviewCount = state.data.teachers.filter((t) => t.status === "pending_review").length;

    return `
      <div class="card">
        <div class="segmented" style="margin-bottom:10px;">
          <button class="seg-btn ${state.teacherTab === "normal" ? "active" : ""}" data-teacher-tab="normal">正常老师</button>
          <button class="seg-btn ${state.teacherTab === "review" ? "active" : ""}" data-teacher-tab="review">审核工作台 (${reviewCount})</button>
        </div>
        <div class="toolbar" style="margin-bottom:10px;">
          <input class="input" id="teacher-search-input" placeholder="搜索老师姓名或科目..." value="${esc(state.teacherSearch)}" />
          <select class="select" id="teacher-sort-select">
            <option value="default" ${state.teacherSort === "default" ? "selected" : ""}>默认排序</option>
            <option value="conv" ${state.teacherSort === "conv" ? "selected" : ""}>按转化率</option>
            <option value="pending" ${state.teacherSort === "pending" ? "selected" : ""}>按待回执</option>
          </select>
        </div>
        <div class="list-stack">
          ${normalList.map((t) => `
            <div class="row-item" data-teacher-id="${t.id}" data-action="open-teacher-drawer">
              <div class="avatar">${esc(t.name.slice(0, 1))}</div>
              <div class="row-main">
                <div class="row-title">
                  ${esc(t.name)}
                  <span class="badge badge-navy">${esc(t.level)} 级</span>
                  <span class="badge ${t.status === "disabled" ? "badge-red" : t.visible ? "badge-emerald" : "badge-gray"}">${t.status === "disabled" ? "已停用" : t.status === "pending_review" ? "待审核" : t.visible ? "展示中" : "已下架"}</span>
                  ${t.pendingReceipts ? `<span class="badge badge-red">待回执 ${t.pendingReceipts}</span>` : ""}
                </div>
                <div class="row-sub">${esc(t.subject)} · ${esc(t.gradeRange)} · 转化率 ${t.conversionRate}% · 试课 ${t.trialCount} / 正课 ${t.regularCount}</div>
              </div>
              <span class="muted">管理 ›</span>
            </div>
          `).join("") || `<div class="empty-state">当前列表暂无老师记录</div>`}
        </div>
      </div>
    `;
  }

  function renderAdminStudents() {
    if (state.studentSubview) {
      const s = getStudent(state.studentSubview.id);
      if (s) {
        const sub = state.studentSubview.view;
        const sPkgs = state.data.packages.filter((p) => p.studentId === s.id);
        const sBks = state.data.bookings.filter((b) => b.studentId === s.id);
        const sCmps = state.data.complaints.filter((c) => c.studentId === s.id);
        return `
          <button class="btn btn-outline btn-sm" data-action="back-students">← 返回学生管理</button>
          <div class="card">
            <div class="card-title-row">
              <div class="card-title">${esc(s.name)} · ${sub === "profile" ? "学生资料卡" : sub === "packages" ? "课程与课时记录" : "约课与投诉记录"}</div>
              <span class="badge ${s.status === "disabled" ? "badge-red" : "badge-emerald"}">${s.status === "disabled" ? "已停用" : "活跃"}</span>
            </div>
            ${sub === "profile" ? `
              <div class="kv-row"><span>年级</span><strong>${esc(s.grade)}</strong></div>
              <div class="kv-row"><span>有效期至</span><span>${esc(s.validUntil)}</span></div>
              <div class="kv-row"><span>试课阶梯进度</span><span>${s.trialStep} / ${s.trialMax}</span></div>
              <div class="kv-row"><span>备注</span><span class="muted">${esc(s.note)}</span></div>
            ` : sub === "packages" ? `
              <div class="list-stack">
                ${sPkgs.map((p) => {
                  const t = getTeacher(p.teacherId);
                  return `
                    <div class="row-item" style="cursor:default;flex-direction:column;">
                      <div class="row-title">${esc(p.subject)} · ${esc(t ? t.name : "")} ${p.frozen ? `<span class="badge badge-red">已冻结</span>` : ""}</div>
                      <div class="row-sub">试课额度 ${p.trialCredits} / 补偿试课额度 ${p.compCredits} / 正课课时 ${p.regularCredits}</div>
                      <div class="muted" style="margin-top:6px;">管理端追加记录：</div>
                      ${p.appendLogs.map((l) => `<div class="muted">• ${esc(l.time)} · ${esc(l.action)}（${esc(l.delta)}）</div>`).join("")}
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `
              <div class="list-stack">
                ${sBks.map((b) => `
                  <div class="row-item" style="cursor:default;">
                    <div class="row-main">
                      <div class="row-title">${esc(b.subject)} · ${esc(b.courseType)} <span class="badge ${b.status === "pending_receipt" ? "badge-amber" : "badge-emerald"}">${b.status === "pending_receipt" ? "待回执" : "已回执"}</span></div>
                      <div class="row-sub">预约时间：${esc(b.scheduledAt)}</div>
                    </div>
                  </div>
                `).join("")}
                ${sCmps.map((c) => {
                  const t = getTeacher(c.teacherId);
                  return `
                    <div class="row-item" style="cursor:default;flex-direction:column;">
                      <div class="row-title">投诉记录 <span class="badge ${c.status === "pending" ? "badge-red" : "badge-emerald"}">${c.status === "pending" ? "待处理" : "已处理"}</span></div>
                      <div class="row-sub">关联课程：${esc(c.bookingId)} · 关联老师：${esc(t ? t.name : c.teacherId)}</div>
                      <div class="row-sub">具体问题：${esc(c.issue)}</div>
                      ${c.status === "pending" ? `<button class="btn btn-primary btn-sm" style="margin-top:6px;" data-action="resolve-complaint" data-id="${c.id}">标记已处理</button>` : ""}
                    </div>
                  `;
                }).join("") || `<div class="empty-state">暂无投诉记录</div>`}
              </div>
            `}
          </div>
        `;
      }
    }

    const list = state.data.students.filter((s) => !state.studentSearch || s.name.includes(state.studentSearch) || s.grade.includes(state.studentSearch));
    if (state.studentSort === "credits") {
      list.sort((a, b) => (b.trialCredits + b.compCredits + b.regularCredits) - (a.trialCredits + a.compCredits + a.regularCredits));
    }

    return `
      <div class="card">
        <div class="segmented" style="margin-bottom:10px;">
          <button class="seg-btn ${state.studentTab === "list" ? "active" : ""}" data-student-tab="list">学生列表</button>
          <button class="seg-btn ${state.studentTab === "stats" ? "active" : ""}" data-student-tab="stats">操作数据页</button>
        </div>
        ${state.studentTab === "stats" ? `
          <div class="kv-row"><span>总学生数</span><strong>${state.data.students.length} 人</strong></div>
          <div class="kv-row"><span>剩余试课额度合计</span><strong>${state.data.students.reduce((sum, s) => sum + s.trialCredits, 0)} 节</strong></div>
          <div class="kv-row"><span>剩余补偿试课额度合计</span><strong>${state.data.students.reduce((sum, s) => sum + s.compCredits, 0)} 节</strong></div>
          <div class="kv-row"><span>剩余正课课时合计</span><strong>${state.data.students.reduce((sum, s) => sum + s.regularCredits, 0)} 节</strong></div>
          <div class="kv-row"><span>待处理投诉</span><strong>${pendingComplaintCount()} 条</strong></div>
        ` : `
          <div class="toolbar" style="margin-bottom:10px;">
            <input class="input" id="student-search-input" placeholder="搜索学生姓名或年级..." value="${esc(state.studentSearch)}" />
            <select class="select" id="student-sort-select">
              <option value="default" ${state.studentSort === "default" ? "selected" : ""}>默认排序</option>
              <option value="credits" ${state.studentSort === "credits" ? "selected" : ""}>按剩余总课时</option>
            </select>
          </div>
          <div class="list-stack">
            ${list.map((s) => `
              <div class="row-item" data-student-id="${s.id}" data-action="open-student-drawer">
                <div class="avatar emerald">${esc(s.name.slice(0, 1))}</div>
                <div class="row-main">
                  <div class="row-title">
                    ${esc(s.name)}
                    <span class="badge ${s.status === "disabled" ? "badge-red" : "badge-emerald"}">${s.status === "disabled" ? "已停用" : "活跃"}</span>
                    ${s.pendingIssues ? `<span class="badge badge-red">待处理 ${s.pendingIssues}</span>` : ""}
                  </div>
                  <div class="row-sub">${esc(s.grade)} · 试课额度 ${s.trialCredits} / 补偿试课额度 ${s.compCredits} / 正课课时 ${s.regularCredits}</div>
                  <div class="progress-track"><div class="progress-fill" style="width:${Math.round((s.trialStep / s.trialMax) * 100)}%;"></div></div>
                  <div class="muted" style="margin-top:3px;">试课阶梯 ${s.trialStep}/${s.trialMax} · 关联老师 ${s.linkedTeachers.length} 位</div>
                </div>
                <span class="muted">管理 ›</span>
              </div>
            `).join("")}
          </div>
        `}
      </div>
    `;
  }

  function renderAdminData() {
    const tabs = [
      { key: "demo", label: "演示数据" },
      { key: "real", label: "真实数据" },
      { key: "unclassified", label: "未分类" },
      { key: "archived", label: "归档" },
      { key: "logs", label: "操作记录" }
    ];
    return `
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">统一数据管理中心</div>
          <button class="btn btn-outline btn-sm" data-action="reset-demo-data">重置演示数据</button>
        </div>
        <div class="chips-row" style="margin-bottom:10px;">
          ${tabs.map((t) => `<button class="chip ${state.dataCenterTab === t.key ? "active" : ""}" data-data-tab="${t.key}">${t.label}</button>`).join("")}
        </div>
        ${state.dataCenterTab === "demo" ? `
          <div class="kv-row"><span>老师记录</span><strong>${state.data.teachers.length}</strong></div>
          <div class="kv-row"><span>学生记录</span><strong>${state.data.students.length}</strong></div>
          <div class="kv-row"><span>课时包记录</span><strong>${state.data.packages.length}</strong></div>
          <div class="kv-row"><span>预约与回执</span><strong>${state.data.bookings.length}</strong></div>
        ` : state.dataCenterTab === "real" ? `
          <div class="notice-box notice-danger">真实数据环境在 H5 预览模式下保持只读隔离（0 条暴露），请使用微信小程序真机或已鉴权云端环境核验。</div>
        ` : state.dataCenterTab === "unclassified" ? `
          <div class="list-stack">
            ${state.data.unclassified.map((u) => `
              <div class="row-item" style="cursor:default;">
                <div class="row-main">
                  <div class="row-title">${esc(u.record)}</div>
                  <div class="row-sub">来源：${esc(u.source)} · 状态：${esc(u.status)}</div>
                </div>
              </div>
            `).join("")}
          </div>
        ` : state.dataCenterTab === "archived" ? `
          <div class="list-stack">
            ${state.data.archived.map((a) => `
              <div class="row-item" style="cursor:default;">
                <div class="row-main">
                  <div class="row-title">${esc(a.title)}</div>
                  <div class="row-sub">归档时间：${esc(a.archivedAt)} · ${esc(a.note)}</div>
                </div>
              </div>
            `).join("")}
          </div>
        ` : `
          <div class="list-stack">
            ${state.data.operationLogs.map((l) => `
              <div class="row-item" style="cursor:default;">
                <div class="row-main">
                  <div class="row-title">${esc(l.detail)}</div>
                  <div class="row-sub">${esc(l.time)} · 操作人：${esc(l.actor)}</div>
                </div>
              </div>
            `).join("")}
          </div>
        `}
      </div>
    `;
  }

  /* ---------------- TEACHER VIEWS ---------------- */
  function renderTeacherView() {
    const sub = state.subnav.teacher;
    if (sub === "packages") {
      return `
        <div class="card">
          <div class="card-title-row">
            <div class="card-title">课时包总览（仅展示总课时）</div>
            <span class="badge badge-emerald">老师视角</span>
          </div>
          <div class="notice-box" style="margin-bottom:10px;">按权限规则，老师端仅展示剩余总课时（试课额度 / 补偿试课额度 / 正课课时），不展示内部追加流水。</div>
          <div class="list-stack">
            ${state.data.packages.map((p) => {
              const s = getStudent(p.studentId);
              return `
                <div class="row-item" style="cursor:default;">
                  <div class="row-main">
                    <div class="row-title">${esc(s ? s.name : p.studentId)} · ${esc(p.subject)} ${p.frozen ? `<span class="badge badge-red">已冻结</span>` : ""}</div>
                    <div class="row-sub">试课额度：${p.trialCredits} · 补偿试课额度：${p.compCredits} · 正课课时：${p.regularCredits}</div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    if (sub === "profile") {
      const t = getTeacher("tch_01");
      return `
        <div class="card">
          <div class="card-title-row">
            <div class="card-title">${esc(t.name)} · 我的资料</div>
            <span class="badge badge-emerald">${esc(t.subject)}</span>
          </div>
          <div class="kv-row"><span>授课学段</span><span>${esc(t.gradeRange)}</span></div>
          <div class="kv-row"><span>企微三人沟通群码</span><strong>${esc(t.wecomCode)}</strong></div>
          <div class="kv-row"><span>善意补偿课时额度</span><strong>3 小时（已启用）</strong></div>
          <div class="kv-row"><span>个人简介</span><span class="muted">${esc(t.bio)}</span></div>
        </div>
      `;
    }

    const pending = state.data.bookings.filter((b) => b.status === "pending_receipt");
    const sent = state.data.bookings.filter((b) => b.status === "receipt_sent");

    return `
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">提交课程回执（全项必填）</div>
          <span class="badge badge-amber">发送时间 + 7 天</span>
        </div>
        <form id="receipt-form">
          <div class="form-group">
            <label class="form-label">预约课程 <span class="req">*</span></label>
            <select class="select" id="rc-booking">
              <option value="">请选择待回执预约</option>
              ${pending.map((b) => {
                const s = getStudent(b.studentId);
                return `<option value="${b.id}">${esc(s ? s.name : b.studentId)} · ${esc(b.subject)}（${esc(b.scheduledAt)}）</option>`;
              }).join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">实际授课日期 <span class="req">*</span></label>
            <input type="date" class="input" id="rc-date" />
          </div>
          <div class="form-group">
            <label class="form-label">实际授课时长（分钟） <span class="req">*</span></label>
            <input type="number" class="input" id="rc-duration" placeholder="如：60" />
          </div>
          <div class="form-group">
            <label class="form-label">课堂知识点与反馈 <span class="req">*</span></label>
            <textarea class="textarea" id="rc-summary" placeholder="填写本节课掌握情况与薄弱点..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">课后作业与建议 <span class="req">*</span></label>
            <input class="input" id="rc-homework" placeholder="填写课后练习或复习建议" />
          </div>
          <div class="form-group">
            <label class="form-label">回放链接 <span class="req">*</span></label>
            <input class="input" id="rc-url" placeholder="粘贴腾讯会议录制链接" />
          </div>
          <div class="form-group">
            <label class="form-label">提取码 <span class="req">*</span></label>
            <input class="input" id="rc-code" placeholder="输入回放提取码" />
          </div>
          <div id="receipt-error" class="error-text"></div>
          <button type="button" id="submit-receipt-btn" class="btn btn-primary btn-block" style="margin-top:8px;">确认发送回执（锁定 7 天回放锚点）</button>
        </form>
      </div>

      <div class="card">
        <div class="card-title-row">
          <div class="card-title">已发送回执（${sent.length}）</div>
        </div>
        <div class="list-stack">
          ${sent.map((b) => {
            const s = getStudent(b.studentId);
            return `
              <div class="row-item" style="cursor:default;flex-direction:column;">
                <div class="row-title">${esc(s ? s.name : b.studentId)} · ${esc(b.subject)} <span class="badge badge-emerald">已发送</span></div>
                <div class="row-sub">回执确认发送时间：${esc(b.receipt.sentAt)}</div>
                <div class="row-sub">回放有效截止：${esc(b.receipt.expiresAt)}</div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- STUDENT VIEWS ---------------- */
  function renderStudentView() {
    const stu = getStudent("stu_01");
    if (state.subnav.student === "teachers") {
      const subjects = ["全部", "数学", "英语", "物理"];
      const list = state.data.teachers
        .filter((t) => t.status === "active" && t.visible)
        .filter((t) => state.studentSubjectFilter === "全部" || t.subject === state.studentSubjectFilter);

      return `
        <div class="card">
          <div class="card-title-row">
            <div class="card-title">我的剩余课时（总计）</div>
            <span class="badge badge-emerald">${esc(stu.name)}</span>
          </div>
          <div class="kv-row"><span>试课额度</span><strong>${stu.trialCredits} 节</strong></div>
          <div class="kv-row"><span>补偿试课额度</span><strong>${stu.compCredits} 节</strong></div>
          <div class="kv-row"><span>正课课时</span><strong>${stu.regularCredits} 节</strong></div>
        </div>

        <div class="card">
          <div class="card-title-row">
            <div class="card-title">在岗老师</div>
          </div>
          <div class="chips-row" style="margin-bottom:10px;">
            ${subjects.map((sub) => `<button class="chip ${state.studentSubjectFilter === sub ? "active" : ""}" data-subject-filter="${sub}">${sub}</button>`).join("")}
          </div>
          <div class="list-stack">
            ${list.map((t) => `
              <div class="card" style="padding:12px;box-shadow:none;">
                <div class="row-title" style="margin-bottom:4px;">${esc(t.name)} <span class="badge badge-emerald">${esc(t.subject)}</span> <span class="muted">${esc(t.gradeRange)}</span></div>
                <div class="row-sub" style="margin-bottom:8px;">${esc(t.bio)}</div>
                <button class="video-card" data-action="open-replay-modal" data-demo-teacher="${t.id}">
                  <div class="video-meta-row">
                    <span class="pill-dark">16:9 试讲封面</span>
                    <span class="pill-dark">${esc(t.demoDuration)}</span>
                  </div>
                  <div class="video-play-btn">▶</div>
                  <div class="video-meta-row">
                    <strong>${esc(t.demoTitle)}</strong>
                    <span class="pill-dark">点击复制观看</span>
                  </div>
                </button>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    const stuBookings = state.data.bookings.filter((b) => b.studentId === stu.id);
    const replayBookings = stuBookings.filter((b) => b.receipt);

    return `
      <div class="card">
        <div class="card-title-row">
          <div class="card-title">我的课程与回放（总课时视图）</div>
        </div>
        <div class="kv-row"><span>试课额度 / 补偿试课额度 / 正课课时</span><strong>${stu.trialCredits} / ${stu.compCredits} / ${stu.regularCredits}</strong></div>
      </div>

      <div class="card">
        <div class="card-title-row">
          <div class="card-title">课堂回放（点击卡片弹出复制面板）</div>
          <span class="badge badge-amber">7 天有效</span>
        </div>
        <div class="list-stack">
          ${replayBookings.map((b) => {
            const t = getTeacher(b.teacherId);
            return `
              <div>
                <button class="video-card" data-booking-id="${b.id}" data-action="open-replay-modal">
                  <div class="video-meta-row">
                    <span class="pill-dark">16:9 课堂回放</span>
                    <span class="pill-dark">${b.receipt.durationMinutes} 分钟</span>
                  </div>
                  <div class="video-play-btn">▶</div>
                  <div class="video-meta-row">
                    <strong>${esc(b.receipt.replayTitle)} · ${esc(t ? t.name : "")}</strong>
                    <span class="pill-dark">复制链接/提取码</span>
                  </div>
                </button>
                <div class="muted" style="margin-top:5px;">
                  回执发送时间：${esc(b.receipt.sentAt)} · 有效至：${esc(b.receipt.expiresAt)}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-title-row">
          <div class="card-title">学生端三要素投诉</div>
          <span class="badge badge-red">仅学生端可发起</span>
        </div>
        <form id="complaint-form">
          <div class="form-group">
            <label class="form-label">绑定具体课程 / 预约 <span class="req">*</span></label>
            <select class="select" id="cmp-booking">
              <option value="">请选择具体课程</option>
              ${stuBookings.map((b) => `<option value="${b.id}">${esc(b.subject)} · ${esc(b.scheduledAt)}（${esc(b.courseType)}）</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">绑定具体老师 <span class="req">*</span></label>
            <select class="select" id="cmp-teacher">
              <option value="">请选择具体老师</option>
              ${state.data.teachers.filter((t) => t.status === "active").map((t) => `<option value="${t.id}">${esc(t.name)}（${esc(t.subject)}）</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">具体问题描述 <span class="req">*</span></label>
            <textarea class="textarea" id="cmp-issue" placeholder="请具体说明遇到的问题..."></textarea>
          </div>
          <div id="complaint-error" class="error-text"></div>
          <button type="button" id="submit-complaint-btn" class="btn btn-danger btn-block" style="margin-top:8px;">提交投诉反馈</button>
        </form>
      </div>
    `;
  }

  /* ---------------- MODALS / DRAWERS ---------------- */
  function renderModal() {
    const root = document.getElementById("modal-root");
    if (!state.modal) {
      root.innerHTML = "";
      return;
    }

    let body = "";
    const m = state.modal;

    if (m.type === "teacher-drawer") {
      const t = getTeacher(m.id);
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(t.name)} · 老师管理</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-row"><span>试课 / 正课 / 转化率</span><strong>${t.trialCount} / ${t.regularCount} / ${t.conversionRate}%</strong></div>
        <div class="kv-row"><span>当前等级 / 赠课额度</span><strong>${esc(t.level)} 级 · ${t.giftCredits} 节</strong></div>
        <div class="form-group" style="margin-top:10px;">
          <label class="form-label">调整评级（A/B/C/D）</label>
          <div class="chips-row">
            ${["A", "B", "C", "D"].map((lvl) => `<button class="chip ${t.level === lvl ? "active" : ""}" data-action="set-teacher-level" data-id="${t.id}" data-level="${lvl}">${lvl} 级</button>`).join("")}
          </div>
        </div>
        <div class="btn-grid" style="margin-top:10px;">
          <button class="btn btn-outline" data-action="toggle-teacher-visible" data-id="${t.id}">${t.visible ? "下架隐藏" : "恢复展示"}</button>
          <button class="btn btn-primary" data-action="add-gift-credit" data-id="${t.id}">赠课额度 +1</button>
          <button class="btn ${t.status === "disabled" ? "btn-primary" : "btn-warn"}" data-action="toggle-teacher-disable" data-id="${t.id}">${t.status === "disabled" ? "恢复启用" : "停用老师"}</button>
          <button class="btn btn-danger" data-action="delete-teacher-mock" data-id="${t.id}">误操作删除</button>
        </div>
        <div class="card-title" style="margin:14px 0 8px;">进入三级详情页</div>
        <div class="btn-grid">
          <button class="btn btn-navy" data-action="open-teacher-subview" data-id="${t.id}" data-view="profile">老师资料卡</button>
          <button class="btn btn-navy" data-action="open-teacher-subview" data-id="${t.id}" data-view="courses">课程数据</button>
        </div>
        <button class="btn btn-outline btn-block" style="margin-top:8px;" data-action="open-teacher-subview" data-id="${t.id}" data-view="receipts">
          回执管理 ${t.pendingReceipts ? `<span class="badge badge-red">待回执 ${t.pendingReceipts}</span>` : ""}
        </button>
      `;
    } else if (m.type === "student-drawer") {
      const s = getStudent(m.id);
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(s.name)} · 学生管理</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="kv-row"><span>剩余额度</span><strong>试课 ${s.trialCredits} / 补偿 ${s.compCredits} / 正课 ${s.regularCredits}</strong></div>
        <div class="kv-row"><span>有效期至</span><strong>${esc(s.validUntil)}</strong></div>
        <div class="btn-grid" style="margin-top:10px;">
          <button class="btn btn-primary" data-action="add-student-credit" data-id="${s.id}">追加正课课时 +2</button>
          <button class="btn btn-outline" data-action="renew-account" data-id="${s.id}">续期 90 天</button>
          <button class="btn ${s.status === "disabled" ? "btn-primary" : "btn-warn"}" data-action="toggle-account-status" data-id="${s.id}">${s.status === "disabled" ? "恢复启用" : "停用并冻结"}</button>
          <button class="btn btn-danger" data-action="delete-student-mock" data-id="${s.id}">误操作删除</button>
        </div>
        <div class="card-title" style="margin:14px 0 8px;">进入三级详情页</div>
        <div class="btn-grid">
          <button class="btn btn-navy" data-action="open-student-subview" data-id="${s.id}" data-view="profile">学生资料卡</button>
          <button class="btn btn-navy" data-action="open-student-subview" data-id="${s.id}" data-view="packages">课程与课时记录</button>
        </div>
        <button class="btn btn-outline btn-block" style="margin-top:8px;" data-action="open-student-subview" data-id="${s.id}" data-view="bookings">
          约课与投诉记录 ${s.pendingIssues ? `<span class="badge badge-red">待处理 ${s.pendingIssues}</span>` : ""}
        </button>
      `;
    } else if (m.type === "replay-copy") {
      body = `
        <div class="modal-header">
          <div class="modal-title">${esc(m.title)}</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice-box" style="margin-bottom:10px;">为保障界面整洁，此处不直接展示裸链接。请点击下方按钮一键复制链接与提取码后前往腾讯会议观看。</div>
        <div class="form-group">
          <label class="form-label">提取码</label>
          <div class="code-box">${esc(m.code)}</div>
        </div>
        <div class="btn-grid">
          <button class="btn btn-primary" data-action="copy-replay-url" data-value="${esc(m.url)}">一键复制回放链接</button>
          <button class="btn btn-navy" data-action="copy-replay-code" data-value="${esc(m.code)}">一键复制提取码</button>
        </div>
      `;
    } else if (m.type === "invite-modal") {
      body = `
        <div class="modal-header">
          <div class="modal-title">签发邀请码</div>
          <button class="btn btn-outline btn-sm" data-action="close-modal">关闭</button>
        </div>
        <div class="notice-box notice-warn" style="margin-bottom:10px;">管理员账号豁免且禁止自签发，防止误操作导致自锁。</div>
        <div class="form-group">
          <label class="form-label">目标身份</label>
          <select class="select" id="inv-role">
            <option value="老师端">老师端</option>
            <option value="学生端">学生端</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">有效期（天）</label>
          <input class="input" type="number" id="inv-days" value="7" min="1" max="90" />
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-issue-invite">立即签发演示邀请码</button>
      `;
    }

    root.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-sheet" onclick="event.stopPropagation()">
          <div class="modal-handle"></div>
          ${body}
        </div>
      </div>
    `;
  }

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
      ${renderSubnav()}
      <main class="main-content">${content}</main>
      <div class="footer-note">青伴课堂管理小程序 v${esc(state.data.version)} · 独立 H5 演示预览（未改动原生小程序源码与云函数）</div>
    `;
    renderModal();
  }

  /* ---------------- EVENT DELEGATION ---------------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-role],[data-subnav],[data-action],[data-teacher-tab],[data-student-tab],[data-account-tab],[data-data-tab],[data-subject-filter],[data-jump-role]");
    if (!el) return;

    if (el.dataset.role) {
      state.role = el.dataset.role;
      state.modal = null;
      render();
      return;
    }

    if (el.dataset.jumpRole) {
      state.role = el.dataset.jumpRole;
      state.subnav[state.role] = el.dataset.jumpSubnav;
      state.teacherSubview = null;
      state.studentSubview = null;
      render();
      return;
    }

    if (el.dataset.subnav) {
      state.subnav[state.role] = el.dataset.subnav;
      state.teacherSubview = null;
      state.studentSubview = null;
      state.selectedAccountId = null;
      render();
      return;
    }

    if (el.dataset.teacherTab) { state.teacherTab = el.dataset.teacherTab; render(); return; }
    if (el.dataset.studentTab) { state.studentTab = el.dataset.studentTab; render(); return; }
    if (el.dataset.accountTab) { state.accountTab = el.dataset.accountTab; render(); return; }
    if (el.dataset.dataTab) { state.dataCenterTab = el.dataset.dataTab; render(); return; }
    if (el.dataset.subjectFilter) { state.studentSubjectFilter = el.dataset.subjectFilter; render(); return; }

    const action = el.dataset.action;
    if (action === "toggle-data-mode") {
      state.dataMode = state.dataMode === "demo" ? "real" : "demo";
      showToast(state.dataMode === "demo" ? "已切回演示数据" : "已进入真实数据隔离保护视图");
      render();
    } else if (action === "close-modal" || action === "close-modal-backdrop") {
      state.modal = null;
      renderModal();
    } else if (action === "open-teacher-drawer") {
      state.modal = { type: "teacher-drawer", id: el.dataset.teacherId };
      renderModal();
    } else if (action === "open-student-drawer") {
      state.modal = { type: "student-drawer", id: el.dataset.studentId };
      renderModal();
    } else if (action === "open-teacher-subview") {
      state.teacherSubview = { id: el.dataset.id, view: el.dataset.view };
      state.modal = null;
      render();
    } else if (action === "back-teachers") {
      state.teacherSubview = null;
      render();
    } else if (action === "open-student-subview") {
      state.studentSubview = { id: el.dataset.id, view: el.dataset.view };
      state.modal = null;
      render();
    } else if (action === "back-students") {
      state.studentSubview = null;
      render();
    } else if (action === "open-account-detail") {
      state.selectedAccountId = el.dataset.id;
      render();
    } else if (action === "back-accounts") {
      state.selectedAccountId = null;
      render();
    } else if (action === "toggle-teacher-visible") {
      const t = getTeacher(el.dataset.id);
      t.visible = !t.visible;
      logOp(`${t.name} 已设为${t.visible ? "展示中" : "已下架"}`);
      showToast(t.visible ? "已恢复展示" : "已下架隐藏");
      render();
    } else if (action === "set-teacher-level") {
      const t = getTeacher(el.dataset.id);
      t.level = el.dataset.level;
      logOp(`${t.name} 等级调整为 ${t.level}`);
      showToast(`已调整为 ${t.level} 级`);
      render();
    } else if (action === "add-gift-credit") {
      const t = getTeacher(el.dataset.id);
      t.giftCredits += 1;
      logOp(`${t.name} 赠课额度 +1`);
      showToast("赠课额度已 +1");
      render();
    } else if (action === "toggle-teacher-disable") {
      const t = getTeacher(el.dataset.id);
      t.status = t.status === "disabled" ? "active" : "disabled";
      logOp(`${t.name} 账号状态更新为 ${t.status === "disabled" ? "停用" : "启用"}`);
      showToast(t.status === "disabled" ? "已停用（遵循冻结/取消未完课规则）" : "已恢复启用");
      render();
    } else if (action === "delete-teacher-mock") {
      showToast("演示模式：仅错建无效数据可使用删除后悔键");
    } else if (action === "add-student-credit") {
      const s = getStudent(el.dataset.id);
      s.regularCredits += 2;
      const pkg = state.data.packages.find((p) => p.studentId === s.id);
      if (pkg) {
        pkg.regularCredits += 2;
        pkg.appendLogs.unshift({ time: nowFormatted().slice(0, 16), action: "管理端追加课时", delta: "正课课时 +2" });
      }
      logOp(`${s.name} 追加正课课时 +2`);
      showToast("已追加正课课时 +2");
      render();
    } else if (action === "toggle-account-status") {
      const target = getTeacher(el.dataset.id) || getStudent(el.dataset.id);
      if (target) {
        target.status = target.status === "disabled" ? "active" : "disabled";
        logOp(`${target.name} ${target.status === "disabled" ? "已停用并冻结课时" : "已恢复启用"}`);
        showToast(target.status === "disabled" ? "已停用并冻结剩余课时" : "已恢复启用");
        render();
      }
    } else if (action === "renew-account") {
      const target = getTeacher(el.dataset.id) || getStudent(el.dataset.id);
      if (target) {
        target.validUntil = "2027-09-30";
        logOp(`${target.name} 有效期顺延至 2027-09-30`);
        showToast("已顺延有效期");
        render();
      }
    } else if (action === "delete-student-mock") {
      showToast("演示模式：仅错建无效数据可使用删除后悔键");
    } else if (action === "resolve-complaint") {
      const c = state.data.complaints.find((x) => x.id === el.dataset.id);
      if (c) {
        c.status = "resolved";
        const s = getStudent(c.studentId);
        if (s && s.pendingIssues > 0) s.pendingIssues -= 1;
        logOp(`已处理学生投诉 ${c.id}`);
        showToast("投诉已标记处理");
        render();
      }
    } else if (action === "open-invite-modal") {
      state.modal = { type: "invite-modal" };
      renderModal();
    } else if (action === "confirm-issue-invite") {
      const role = document.getElementById("inv-role").value;
      const days = Math.max(1, parseInt(document.getElementById("inv-days").value, 10) || 7);
      const code = `QB-${role === "老师端" ? "TCH" : "STU"}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      state.data.inviteCodes.unshift({
        id: "inv_" + Date.now(),
        code,
        role,
        status: "active",
        validDays: days,
        expiresAt: addDaysFormatted(new Date(), days).slice(0, 10),
        issuedAt: nowFormatted().slice(0, 10)
      });
      logOp(`签发 ${role} 邀请码 ${code}（${days}天）`);
      state.modal = null;
      showToast(`已签发 ${code}`);
      render();
    } else if (action === "void-reissue-invite") {
      const inv = state.data.inviteCodes.find((x) => x.id === el.dataset.id);
      if (inv) {
        inv.status = "voided";
        const newCode = `QB-${inv.role === "老师端" ? "TCH" : "STU"}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        state.data.inviteCodes.unshift({
          id: "inv_" + Date.now(),
          code: newCode,
          role: inv.role,
          status: "active",
          validDays: inv.validDays,
          expiresAt: addDaysFormatted(new Date(), inv.validDays).slice(0, 10),
          issuedAt: nowFormatted().slice(0, 10)
        });
        logOp(`作废邀请码 ${inv.code} 并重发 ${newCode}`);
        showToast(`已作废并重发 ${newCode}`);
        render();
      }
    } else if (action === "open-replay-modal") {
      if (el.dataset.demoTeacher) {
        const t = getTeacher(el.dataset.demoTeacher);
        state.modal = { type: "replay-copy", title: t.demoTitle, url: t.demoUrl, code: t.demoCode };
      } else {
        const b = state.data.bookings.find((x) => x.id === el.dataset.bookingId);
        state.modal = { type: "replay-copy", title: b.receipt.replayTitle, url: b.receipt.replayUrl, code: b.receipt.extractCode };
      }
      renderModal();
    } else if (action === "copy-replay-url") {
      copyText(el.dataset.value, "回放链接");
    } else if (action === "copy-replay-code") {
      copyText(el.dataset.value, "提取码");
    } else if (action === "reset-demo-data") {
      state.data = clone(window.QINGBAN_INITIAL_DATA);
      showToast("已重置演示数据");
      render();
    }
  });

  document.addEventListener("click", (e) => {
    if (e.target.id === "submit-receipt-btn") {
      const bookingId = document.getElementById("rc-booking").value.trim();
      const actualDate = document.getElementById("rc-date").value.trim();
      const duration = document.getElementById("rc-duration").value.trim();
      const summary = document.getElementById("rc-summary").value.trim();
      const homework = document.getElementById("rc-homework").value.trim();
      const url = document.getElementById("rc-url").value.trim();
      const code = document.getElementById("rc-code").value.trim();
      const err = document.getElementById("receipt-error");

      if (!bookingId || !actualDate || !duration || !summary || !homework || !url || !code) {
        err.textContent = "回执全部 7 项均为必填项，请补全后再发送。";
        return;
      }

      const bk = state.data.bookings.find((b) => b.id === bookingId);
      const sentDate = new Date();
      bk.status = "receipt_sent";
      bk.receipt = {
        actualDate,
        durationMinutes: Number(duration),
        summary,
        homework,
        replayTitle: `${bk.subject}课堂回放`,
        replayUrl: url,
        extractCode: code,
        sentAt: nowFormatted(),
        expiresAt: addDaysFormatted(sentDate, 7)
      };
      const t = getTeacher(bk.teacherId);
      if (t && t.pendingReceipts > 0) t.pendingReceipts -= 1;
      logOp(`提交 ${bk.id} 完整回执（回放有效至 ${bk.receipt.expiresAt}）`, t ? t.name : "老师端");
      showToast("回执发送成功，已锁定 7 天回放锚点");
      render();
    }

    if (e.target.id === "submit-complaint-btn") {
      const bookingId = document.getElementById("cmp-booking").value.trim();
      const teacherId = document.getElementById("cmp-teacher").value.trim();
      const issue = document.getElementById("cmp-issue").value.trim();
      const err = document.getElementById("complaint-error");

      if (!bookingId || !teacherId || !issue) {
        err.textContent = "投诉三要素（课程/老师/具体问题）均为必填项。";
        return;
      }

      state.data.complaints.unshift({
        id: "cmp_" + Date.now(),
        studentId: "stu_01",
        bookingId,
        teacherId,
        issue,
        status: "pending",
        createdAt: nowFormatted()
      });
      const stu = getStudent("stu_01");
      stu.pendingIssues += 1;
      logOp(`学生提交投诉（关联 ${bookingId} / ${teacherId}）`, stu.name);
      showToast("投诉已提交，等待管理端处理");
      render();
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "account-search-input") { state.accountSearch = e.target.value; render(); }
    if (e.target.id === "teacher-search-input") { state.teacherSearch = e.target.value; render(); }
    if (e.target.id === "student-search-input") { state.studentSearch = e.target.value; render(); }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "account-filter-select") { state.accountFilter = e.target.value; render(); }
    if (e.target.id === "teacher-sort-select") { state.teacherSort = e.target.value; render(); }
    if (e.target.id === "student-sort-select") { state.studentSort = e.target.value; render(); }
  });

  render();
})();
