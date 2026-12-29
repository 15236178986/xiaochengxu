window.QINGBAN_INITIAL_DATA = {
  version: "1.0.0",
  adminNote: "停用规则：冻结剩余课时（试课额度 / 补偿试课额度 / 正课课时）· 自动取消未完课预约 · 已完课预约继续走 48 小时自动消课流程。",
  teachers: [
    {
      id: "tch_01",
      name: "林知夏",
      subject: "数学",
      gradeRange: "4-9年级",
      school: "北京师范大学",
      level: "A",
      status: "active",
      visible: true,
      giftCredits: 3,
      trialCount: 18,
      regularCount: 42,
      conversionRate: 68,
      pendingReceipts: 1,
      bio: "擅长初中函数与几何思路拆解，课堂节奏清晰，注重错题复盘。",
      wecomCode: "QB-WECOM-LZ01",
      demoTitle: "一次函数图像与性质试讲片段",
      demoDuration: "08:24",
      demoUrl: "https://meeting.tencent.com/crm/demo-linzhixia-01",
      demoCode: "Q101"
    },
    {
      id: "tch_02",
      name: "周明远",
      subject: "英语",
      gradeRange: "6-12年级",
      school: "复旦大学",
      level: "B",
      status: "active",
      visible: true,
      giftCredits: 2,
      trialCount: 11,
      regularCount: 25,
      conversionRate: 54,
      pendingReceipts: 1,
      bio: "聚焦阅读理解长难句与写作框架训练，善于引导学生主动表达。",
      wecomCode: "QB-WECOM-ZM02",
      demoTitle: "英语阅读主旨题精讲试讲",
      demoDuration: "07:45",
      demoUrl: "https://meeting.tencent.com/crm/demo-zhoumingyuan-02",
      demoCode: "Q202"
    },
    {
      id: "tch_03",
      name: "陈书禾",
      subject: "物理",
      gradeRange: "8-12年级",
      school: "浙江大学",
      level: "A",
      status: "active",
      visible: false,
      giftCredits: 3,
      trialCount: 9,
      regularCount: 19,
      conversionRate: 61,
      pendingReceipts: 0,
      bio: "强调受力分析模型化与实验题逻辑表达，风格耐心细致。",
      wecomCode: "QB-WECOM-CS03",
      demoTitle: "牛顿第二定律模型梳理",
      demoDuration: "09:10",
      demoUrl: "https://meeting.tencent.com/crm/demo-chenshuhe-03",
      demoCode: "Q303"
    },
    {
      id: "tch_04",
      name: "许嘉宁",
      subject: "语文",
      gradeRange: "4-9年级",
      school: "南京大学",
      level: "C",
      status: "pending_review",
      visible: false,
      giftCredits: 1,
      trialCount: 0,
      regularCount: 0,
      conversionRate: 0,
      pendingReceipts: 0,
      bio: "申请加入语文助教团队，已完成试讲视频提交，等待审核工作台复核。",
      wecomCode: "QB-WECOM-XJ04",
      demoTitle: "现代文阅读赏析入门试讲",
      demoDuration: "06:52",
      demoUrl: "https://meeting.tencent.com/crm/demo-xujianing-04",
      demoCode: "Q404"
    }
  ],
  students: [
    {
      id: "stu_01",
      name: "王语桐",
      grade: "初二（8年级）",
      status: "active",
      validUntil: "2027-06-30",
      trialStep: 4,
      trialMax: 6,
      trialCredits: 2,
      compCredits: 1,
      regularCredits: 12,
      linkedTeachers: ["tch_01", "tch_02"],
      pendingIssues: 1,
      note: "目标夯实数学几何证明，本周已预约周六试讲回访。"
    },
    {
      id: "stu_02",
      name: "李子墨",
      grade: "高一（10年级）",
      status: "active",
      validUntil: "2027-03-31",
      trialStep: 2,
      trialMax: 6,
      trialCredits: 4,
      compCredits: 0,
      regularCredits: 8,
      linkedTeachers: ["tch_02", "tch_03"],
      pendingIssues: 0,
      note: "英语阅读与物理受力同步衔接。"
    },
    {
      id: "stu_03",
      name: "赵安然",
      grade: "五年级",
      status: "disabled",
      validUntil: "2027-01-15",
      trialStep: 1,
      trialMax: 6,
      trialCredits: 5,
      compCredits: 0,
      regularCredits: 0,
      linkedTeachers: ["tch_01"],
      pendingIssues: 0,
      note: "已按停用规则冻结剩余课时，未完课预约已取消。"
    }
  ],
  packages: [
    {
      id: "pkg_01",
      studentId: "stu_01",
      teacherId: "tch_01",
      subject: "数学",
      trialCredits: 2,
      compCredits: 1,
      regularCredits: 12,
      frozen: false,
      appendLogs: [
        { time: "2026-12-10 14:20", action: "初始化建包", delta: "试课额度 +3 / 正课课时 +8" },
        { time: "2026-12-22 19:05", action: "管理端追加课时", delta: "正课课时 +4" },
        { time: "2026-12-26 11:30", action: "管理端补偿调整", delta: "补偿试课额度 +1" }
      ]
    },
    {
      id: "pkg_02",
      studentId: "stu_02",
      teacherId: "tch_02",
      subject: "英语",
      trialCredits: 4,
      compCredits: 0,
      regularCredits: 8,
      frozen: false,
      appendLogs: [
        { time: "2026-12-18 16:40", action: "初始化建包", delta: "试课额度 +4 / 正课课时 +8" }
      ]
    },
    {
      id: "pkg_03",
      studentId: "stu_03",
      teacherId: "tch_01",
      subject: "数学",
      trialCredits: 5,
      compCredits: 0,
      regularCredits: 0,
      frozen: true,
      appendLogs: [
        { time: "2026-12-05 09:15", action: "初始化建包", delta: "试课额度 +6" },
        { time: "2026-12-20 18:00", action: "账号停用冻结", delta: "剩余试课额度 5 已冻结" }
      ]
    }
  ],
  bookings: [
    {
      id: "bk_01",
      studentId: "stu_01",
      teacherId: "tch_01",
      subject: "数学",
      courseType: "正课课时",
      scheduledAt: "2026-12-28 19:00",
      status: "pending_receipt",
      lessonConfirmed: false,
      receipt: null
    },
    {
      id: "bk_02",
      studentId: "stu_01",
      teacherId: "tch_02",
      subject: "英语",
      courseType: "试课额度",
      scheduledAt: "2026-12-27 16:00",
      status: "receipt_sent",
      lessonConfirmed: false,
      receipt: {
        actualDate: "2026-12-27",
        durationMinutes: 60,
        summary: "完成了记叙文阅读主旨定位与干扰项排除训练。",
        homework: "完成 2 篇限时阅读并标记转折信号词。",
        replayTitle: "英语阅读主旨题精讲回放",
        replayUrl: "https://meeting.tencent.com/crm/replay-bk02-demo",
        extractCode: "8842",
        sentAt: "2026-12-27 17:30:00",
        expiresAt: "2027-01-03 17:30:00"
      }
    },
    {
      id: "bk_03",
      studentId: "stu_02",
      teacherId: "tch_02",
      subject: "英语",
      courseType: "正课课时",
      scheduledAt: "2026-12-29 20:00",
      status: "pending_receipt",
      lessonConfirmed: false,
      receipt: null
    }
  ],
  complaints: [
    {
      id: "cmp_01",
      studentId: "stu_01",
      bookingId: "bk_02",
      teacherId: "tch_02",
      issue: "回放声音前半段偏小，希望能补充课上笔记重点。",
      status: "pending",
      createdAt: "2026-12-28 10:15:00"
    }
  ],
  inviteCodes: [
    {
      id: "inv_01",
      code: "QB-TCH-9K2M",
      role: "老师端",
      status: "active",
      validDays: 7,
      expiresAt: "2027-01-05",
      issuedAt: "2026-12-29"
    },
    {
      id: "inv_02",
      code: "QB-STU-4P7R",
      role: "学生端",
      status: "used",
      validDays: 14,
      expiresAt: "2027-01-10",
      issuedAt: "2026-12-27"
    },
    {
      id: "inv_03",
      code: "QB-TCH-2W8N",
      role: "老师端",
      status: "voided",
      validDays: 3,
      expiresAt: "2026-12-30",
      issuedAt: "2026-12-27"
    }
  ],
  unclassified: [
    { id: "unc_01", source: "历史导入记录", record: "未标记 dataMode 的临时测试约课 #09", status: "待核对" }
  ],
  archived: [
    { id: "arc_01", title: "2026 秋季结课测试班档案", archivedAt: "2026-12-15", note: "仅存档可查，可一键恢复至演示库。" }
  ],
  operationLogs: [
    { time: "2026-12-29 09:40", actor: "演示管理员", detail: "初始化演示数据（严格与真实数据隔离）" },
    { time: "2026-12-28 18:10", actor: "演示管理员", detail: "签发老师端邀请码 QB-TCH-9K2M（有效期 7 天）" },
    { time: "2026-12-27 17:30", actor: "周明远", detail: "提交 bk_02 完整回执，回放锚点已设为发送时间 + 7 天" }
  ]
};
