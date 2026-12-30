window.QINGBAN_DEMO_DATA = {
  version: "1.0.0",
  today: "2026-12-29",
  currentTeacherId: "tch_01",
  currentStudentId: "stu_01",
  currentRealTeacherId: "rtch_01",
  currentRealStudentId: "rstu_01",

  accounts: [
    /* ---------------- DEMO ACCOUNTS ---------------- */
    {
      id: "acc_adm_01",
      dataMode: "demo",
      name: "陈思远",
      role: "admin",
      roleLabel: "管理员",
      subject: "平台教务",
      status: "active",
      validUntil: "长期有效",
      phoneTail: "0812",
      logs: [
        { time: "2026-12-01 09:00", action: "账号初始化", note: "管理员豁免有效期且禁止自签发邀请码" }
      ]
    },
    {
      id: "acc_tch_01",
      dataMode: "demo",
      name: "林知夏",
      role: "teacher",
      roleLabel: "老师端账号",
      teacherId: "tch_01",
      subject: "数学",
      status: "active",
      validUntil: "长期有效",
      phoneTail: "3641",
      logs: [
        { time: "2026-12-03 10:15", action: "审核通过", note: "评级为 A 级，开通数学授课权限" },
        { time: "2026-12-18 16:40", action: "赠课发放", note: "季度活跃鼓励，赠课额度 +2 节" }
      ]
    },
    {
      id: "acc_tch_02",
      dataMode: "demo",
      name: "周明远",
      role: "teacher",
      roleLabel: "老师端账号",
      teacherId: "tch_02",
      subject: "英语",
      status: "active",
      validUntil: "2027-06-30",
      phoneTail: "5290",
      logs: [
        { time: "2026-12-06 14:22", action: "审核通过", note: "评级为 B 级，开通英语授课权限" }
      ]
    },
    {
      id: "acc_tch_03",
      dataMode: "demo",
      name: "苏晚晴",
      role: "teacher",
      roleLabel: "老师端账号",
      teacherId: "tch_03",
      subject: "物理",
      status: "active",
      validUntil: "2027-03-31",
      phoneTail: "7745",
      logs: [
        { time: "2026-12-09 11:08", action: "审核通过", note: "评级为 A 级，开通物理授课权限" }
      ]
    },
    {
      id: "acc_stu_01",
      dataMode: "demo",
      name: "王语桐",
      role: "student",
      roleLabel: "学生端账号",
      studentId: "stu_01",
      subject: "八年级 · 数学/英语",
      status: "active",
      validUntil: "2027-06-30",
      phoneTail: "1108",
      logs: [
        { time: "2026-12-10 14:20", action: "建包开通", note: "关联数学与英语课程包" }
      ]
    },
    {
      id: "acc_stu_02",
      dataMode: "demo",
      name: "李泽宇",
      role: "student",
      roleLabel: "学生端账号",
      studentId: "stu_02",
      subject: "九年级 · 数学/物理",
      status: "active",
      validUntil: "2027-05-31",
      phoneTail: "4429",
      logs: [
        { time: "2026-12-11 16:00", action: "建包开通", note: "关联数学与物理课程包" }
      ]
    },
    {
      id: "acc_stu_03",
      dataMode: "demo",
      name: "赵心悦",
      role: "student",
      roleLabel: "学生端账号",
      studentId: "stu_03",
      subject: "七年级 · 英语",
      status: "disabled",
      validUntil: "2027-01-15",
      phoneTail: "9032",
      logs: [
        { time: "2026-12-20 18:30", action: "停用账号", note: "家长申请休学暂停，已冻结剩余课时" }
      ]
    },
    /* ---------------- REAL ACCOUNTS ---------------- */
    {
      id: "racc_adm_01",
      dataMode: "real",
      name: "青伴主管理员",
      role: "admin",
      roleLabel: "管理员",
      subject: "真实教务总控",
      status: "active",
      validUntil: "长期有效",
      phoneTail: "0001",
      logs: [
        { time: "2026-12-01 08:30", action: "账号初始化", note: "真实库管理员豁免有效期与自签发防锁" }
      ]
    },
    {
      id: "racc_tch_01",
      dataMode: "real",
      name: "顾安宁",
      role: "teacher",
      roleLabel: "老师端账号",
      teacherId: "rtch_01",
      subject: "数学",
      status: "active",
      validUntil: "2027-12-31",
      phoneTail: "6618",
      logs: [
        { time: "2026-12-04 11:20", action: "审核通过", note: "真实库老师，评级 A 级" }
      ]
    },
    {
      id: "racc_stu_01",
      dataMode: "real",
      name: "林梓轩",
      role: "student",
      roleLabel: "学生端账号",
      studentId: "rstu_01",
      subject: "九年级 · 数学",
      status: "active",
      validUntil: "2027-08-31",
      phoneTail: "2385",
      logs: [
        { time: "2026-12-12 15:40", action: "建包开通", note: "真实在读学员建包" }
      ]
    }
  ],

  teachers: [
    /* ---------------- DEMO TEACHERS ---------------- */
    {
      id: "tch_01",
      dataMode: "demo",
      name: "林知夏",
      avatarBg: "teal",
      subject: "数学",
      grades: ["七年级", "八年级", "九年级"],
      school: "师范数学 · 教龄 4 年",
      level: "A",
      status: "active",
      listed: true,
      giftCredits: 3,
      intro: "擅长几何压轴拆解与函数图像建模，注重课后错题闭环。",
      tags: ["几何压轴", "函数专项", "错题复盘"],
      education: "北京师范大学 · 数学与应用数学（本科）",
      experienceSummary: "4 年初中数学一对一辅导 · 累计带教 60+ 学员",
      teachingStyle: "逻辑拆解清晰、节奏稳健，先建思维导图再练母题；适合希望梳理知识框架并突破几何/函数压轴的学生。",
      highlights: [
        "每节课输出 1 页错题复盘与思路卡片",
        "总结初中几何 18 类常用辅助线模型",
        "坚持先问思路再点拨，培养独立解题习惯"
      ],
      cases: [
        { studentTag: "八年级 · 王同学（脱敏）", period: "辅导 12 节", outcome: "从畏惧函数综合题，逐步能独立完成前两问并规范书写步骤" },
        { studentTag: "九年级 · 李同学（脱敏）", period: "辅导 16 节", outcome: "期中几何证明失分明显减少，作图与辅助线思路更清晰" }
      ],
      availableSlots: "周二 / 周四晚 19:00–21:30 · 周六全天",
      avatarUrl: "",
      portraitUrl: "",
      videoLinks: [
        { id: "vl_01", title: "一次函数与几何综合 10 分钟试讲", url: "https://meeting.tencent.com/demo/lin-math-01", addedAt: "2026-12-20" },
        { id: "vl_02", title: "全等三角形辅助线思路拆解", url: "https://meeting.tencent.com/demo/lin-math-02", addedAt: "2026-12-24" }
      ],
      regularRecords: [
        {
          studentId: "stu_01",
          studentName: "王语桐",
          grade: "八年级",
          completedCount: 14,
          remainingRegular: 12,
          lastClassDate: "2026-12-28",
          receiptStatus: "已回执",
          timeline: [
            { date: "2026-12-28", topic: "一次函数与几何综合", status: "已回执 · 回放有效剩 6 天" },
            { date: "2026-12-24", topic: "全等三角形辅助线专题", status: "已回执 · 回放有效剩 2 天" },
            { date: "2026-12-19", topic: "分式方程易错梳理", status: "已回执 · 已过回放期" }
          ]
        },
        {
          studentId: "stu_02",
          studentName: "李泽宇",
          grade: "九年级",
          completedCount: 16,
          remainingRegular: 8,
          lastClassDate: "2026-12-29",
          receiptStatus: "待回执",
          timeline: [
            { date: "2026-12-29", topic: "二次函数最值问题", status: "待老师提交回执" },
            { date: "2026-12-25", topic: "圆的切线证明", status: "已回执 · 回放有效剩 3 天" },
            { date: "2026-12-20", topic: "相似三角形模型", status: "已回执 · 已过回放期" }
          ]
        },
        {
          studentId: "stu_04",
          studentName: "孙浩然",
          grade: "八年级",
          completedCount: 12,
          remainingRegular: 6,
          lastClassDate: "2026-12-27",
          receiptStatus: "已回执",
          timeline: [
            { date: "2026-12-27", topic: "勾股定理综合应用", status: "已回执 · 回放有效剩 5 天" },
            { date: "2026-12-21", topic: "轴对称变换", status: "已回执 · 已过回放期" }
          ]
        }
      ],
      trialRecords: [
        { studentId: "stu_01", studentName: "王语桐", grade: "八年级", trialCount: 2, converted: "converted", lastDate: "2026-12-10", note: "几何逻辑接受快，已转入正课" },
        { studentId: "stu_02", studentName: "李泽宇", grade: "九年级", trialCount: 1, converted: "converted", lastDate: "2026-12-11", note: "一次试课即确认正课节奏" },
        { studentId: "stu_04", studentName: "孙浩然", grade: "八年级", trialCount: 2, converted: "converted", lastDate: "2026-12-13", note: "基础夯实后转入八年级专项" },
        { studentId: "stu_05", studentName: "周予安", grade: "七年级", trialCount: 1, converted: "following", lastDate: "2026-12-26", note: "家长反馈课堂氛围好，待确认时段" },
        { studentId: "stu_06", studentName: "吴晨曦", grade: "九年级", trialCount: 1, converted: "not_converted", lastDate: "2026-12-15", note: "时间档期与晚自习冲突，未转化" }
      ]
    },
    {
      id: "tch_02",
      dataMode: "demo",
      name: "周明远",
      avatarBg: "blue",
      subject: "英语",
      grades: ["七年级", "八年级"],
      school: "英语语言文学 · 教龄 3 年",
      level: "B",
      status: "active",
      listed: true,
      giftCredits: 2,
      intro: "聚焦阅读理解定位法、完形语义网络与中考写作框架。",
      tags: ["阅读技巧", "写作框架", "词汇记忆"],
      education: "上海外国语大学 · 英语语言文学（本科）",
      experienceSummary: "3 年初中英语专项辅导 · 累计授课 520+ 小时",
      teachingStyle: "语境带入强、板书条理清楚，重视阅读定位与句型迁移；适合词汇量尚可但阅读易丢分、写作缺乏结构的学生。",
      highlights: [
        "原创阅读三步定位法，减少通篇盲读耗时",
        "中考写作高频连接句型与段落框架模板",
        "课后搭配轻量词根梳理与跟读打卡建议"
      ],
      cases: [
        { studentTag: "八年级 · 王同学（脱敏）", period: "辅导 8 节", outcome: "阅读理解主旨题定位更准，单篇做题时间缩短约 4 分钟" },
        { studentTag: "七年级 · 赵同学（脱敏）", period: "辅导 10 节", outcome: "一般现在时与过去时混淆情况大幅减少，课堂主动开口增加" }
      ],
      availableSlots: "周一 / 周三晚 19:00–21:00 · 周日下午",
      videoLinks: [
        { id: "vl_21", title: "阅读主旨题定位排除法 8 分钟试讲", url: "https://meeting.tencent.com/demo/zhou-eng-01", addedAt: "2026-12-22" }
      ],
      regularRecords: [
        {
          studentId: "stu_01",
          studentName: "王语桐",
          grade: "八年级",
          completedCount: 8,
          remainingRegular: 10,
          lastClassDate: "2026-12-27",
          receiptStatus: "已回执",
          timeline: [
            { date: "2026-12-27", topic: "阅读主旨题排除法", status: "已回执 · 回放有效剩 5 天" },
            { date: "2026-12-22", topic: "书面表达过渡句型", status: "已回执 · 已过回放期" }
          ]
        },
        {
          studentId: "stu_03",
          studentName: "赵心悦",
          grade: "七年级",
          completedCount: 5,
          remainingRegular: 4,
          lastClassDate: "2026-12-18",
          receiptStatus: "已冻结",
          timeline: [
            { date: "2026-12-18", topic: "一般现在时巩固", status: "账号已停用 · 课时冻结中" }
          ]
        }
      ],
      trialRecords: [
        { studentId: "stu_01", studentName: "王语桐", grade: "八年级", trialCount: 1, converted: "converted", lastDate: "2026-12-12", note: "阅读提速明显，已转正课" },
        { studentId: "stu_03", studentName: "赵心悦", grade: "七年级", trialCount: 2, converted: "converted", lastDate: "2026-12-08", note: "已转正课，近期休学冻结" },
        { studentId: "stu_07", studentName: "郑嘉禾", grade: "七年级", trialCount: 1, converted: "following", lastDate: "2026-12-27", note: "试课反馈积极，跟进排课中" }
      ]
    },
    {
      id: "tch_03",
      dataMode: "demo",
      name: "苏晚晴",
      avatarBg: "slate",
      subject: "物理",
      grades: ["八年级", "九年级"],
      school: "应用物理 · 教龄 5 年",
      level: "A",
      status: "active",
      listed: true,
      giftCredits: 4,
      intro: "擅长力学受力分析与电学实验题建模，步骤清晰易复现。",
      tags: ["力学受力", "电学实验", "图像题"],
      education: "南京大学 · 应用物理学（硕士在读）",
      experienceSummary: "5 年初中物理实验与压轴辅导 · 注重原理建模",
      teachingStyle: "生活化类比深入浅出，重视画图分析与实验因果链；适合对公式死记硬背、一换题型就卡壳的学生。",
      highlights: [
        "力学受力分析统一三步画图规范",
        "动态电路极值题模块化拆解思路",
        "结合仿真示意图讲透电学实验故障判断"
      ],
      cases: [
        { studentTag: "九年级 · 李同学（脱敏）", period: "辅导 11 节", outcome: "能独立画清等效电路图，动态电路题步骤分拿得更稳" }
      ],
      availableSlots: "周五晚 19:00–21:30 · 周六上午 / 周日全天",
      videoLinks: [
        { id: "vl_31", title: "动态电路极值分析入门试讲", url: "https://meeting.tencent.com/demo/su-phy-01", addedAt: "2026-12-23" }
      ],
      regularRecords: [
        {
          studentId: "stu_02",
          studentName: "李泽宇",
          grade: "九年级",
          completedCount: 11,
          remainingRegular: 9,
          lastClassDate: "2026-12-26",
          receiptStatus: "已回执",
          timeline: [
            { date: "2026-12-26", topic: "动态电路极值分析", status: "已回执 · 回放有效剩 4 天" },
            { date: "2026-12-19", topic: "欧姆定律实验复盘", status: "已回执 · 已过回放期" }
          ]
        }
      ],
      trialRecords: [
        { studentId: "stu_02", studentName: "李泽宇", grade: "九年级", trialCount: 1, converted: "converted", lastDate: "2026-12-09", note: "电学思路清晰，直接转正课" },
        { studentId: "stu_08", studentName: "何子轩", grade: "八年级", trialCount: 1, converted: "not_converted", lastDate: "2026-12-14", note: "暂缓物理专项计划" }
      ]
    },
    {
      id: "tch_04",
      dataMode: "demo",
      name: "许嘉言",
      avatarBg: "amber",
      subject: "语文",
      grades: ["七年级", "八年级"],
      school: "汉语言文学 · 教龄 2 年",
      level: "C",
      status: "pending",
      listed: false,
      giftCredits: 0,
      intro: "现代文阅读与记叙文结构梳理，表达温和细致。",
      tags: ["现代文阅读", "作文结构"],
      applyDate: "2026-12-28",
      trialNote: "试讲逻辑清楚，板书整洁，建议先以 C 级观察带教。",
      regularRecords: [],
      trialRecords: []
    },
    {
      id: "tch_05",
      dataMode: "demo",
      name: "陆景行",
      avatarBg: "slate",
      subject: "数学",
      grades: ["九年级", "高一"],
      school: "统计学 · 教龄 3 年",
      level: "B",
      status: "pending",
      listed: false,
      giftCredits: 0,
      intro: "专注函数与不等式题型归类，擅长高分冲刺训练。",
      tags: ["题型归类", "函数冲刺"],
      applyDate: "2026-12-29",
      trialNote: "节奏紧凑、例题典型，互动提问稍少，建议 B 级通过。",
      regularRecords: [],
      trialRecords: []
    },
    /* ---------------- REAL TEACHERS ---------------- */
    {
      id: "rtch_01",
      dataMode: "real",
      name: "顾安宁",
      avatarBg: "teal",
      subject: "数学",
      grades: ["八年级", "九年级"],
      school: "应用数学 · 教龄 6 年",
      level: "A",
      status: "active",
      listed: true,
      giftCredits: 3,
      intro: "真实库授课老师，聚焦中考压轴函数与几何综合。",
      tags: ["中考压轴", "几何建模"],
      education: "武汉大学 · 应用数学（本科）",
      experienceSummary: "6 年初三数学综合冲刺 · 累计辅导 80+ 学员",
      teachingStyle: "沉稳细致、直击易错本质，善于通过一题多解拓宽思维；适合目标明确、希望稳步提升综合题规范度的学生。",
      highlights: [
        "聚焦中考动点与圆综合高频考点",
        "课后提供精简版变式巩固题单",
        "阶段性回顾错因分布并动态调整讲练比例"
      ],
      cases: [
        { studentTag: "九年级 · 林同学（脱敏）", period: "辅导 6 节", outcome: "圆切线证明逻辑链条完整度提升，书写更简洁规范" }
      ],
      availableSlots: "周三 / 周五晚 19:30–21:30 · 周六下午",
      videoLinks: [
        { id: "rvl_01", title: "圆综合与动点问题拆解试讲", url: "https://meeting.tencent.com/demo/gu-math-01", addedAt: "2026-12-25" }
      ],
      regularRecords: [
        {
          studentId: "rstu_01",
          studentName: "林梓轩",
          grade: "九年级",
          completedCount: 6,
          remainingRegular: 10,
          lastClassDate: "2026-12-28",
          receiptStatus: "已回执",
          timeline: [
            { date: "2026-12-28", topic: "圆综合与动点问题", status: "已回执 · 回放有效剩 6 天" }
          ]
        }
      ],
      trialRecords: [
        { studentId: "rstu_01", studentName: "林梓轩", grade: "九年级", trialCount: 1, converted: "converted", lastDate: "2026-12-12", note: "真实试课已转正课" }
      ]
    }
  ],

  students: [
    /* ---------------- DEMO STUDENTS ---------------- */
    {
      id: "stu_01",
      dataMode: "demo",
      name: "王语桐",
      grade: "八年级",
      status: "active",
      converted: true,
      convertedAt: "2026-12-10 14:20",
      convertedBy: "林知夏",
      validUntil: "2027-06-30",
      trialUsedCount: 3,
      packages: [
        {
          packageId: "PKG-20261210-01",
          dataMode: "demo",
          teacherId: "tch_01",
          subject: "数学",
          title: "八年级数学同步与几何包",
          createdAt: "2026-12-10 14:20",
          status: "active",
          initialTrial: 3,
          initialComp: 0,
          initialRegular: 8,
          totalTrial: 3,
          totalComp: 1,
          totalRegular: 12,
          trialCredits: 2,
          compCredits: 1,
          regularCredits: 12,
          validUntil: "2027-06-30",
          appendLogs: [
            { id: "ap_01", time: "2026-12-26 11:30", type: "comp", creditKey: "compCredits", qty: 1, deltaText: "补偿试课额度 +1", note: "网络波动影响半节，补偿试课", operator: "陈思远" },
            { id: "ap_02", time: "2026-12-22 19:05", type: "append", creditKey: "regularCredits", qty: 4, deltaText: "正课课时 +4", note: "管理端追加寒假衔接课时", operator: "陈思远" },
            { id: "ap_00", time: "2026-12-10 14:20", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +3 / 正课课时 +8", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        },
        {
          packageId: "PKG-20261212-03",
          dataMode: "demo",
          teacherId: "tch_02",
          subject: "英语",
          title: "八年级英语阅读写作包",
          createdAt: "2026-12-12 10:15",
          status: "active",
          initialTrial: 2,
          initialComp: 0,
          initialRegular: 10,
          totalTrial: 2,
          totalComp: 0,
          totalRegular: 10,
          trialCredits: 1,
          compCredits: 0,
          regularCredits: 10,
          validUntil: "2027-06-30",
          appendLogs: [
            { id: "ap_03", time: "2026-12-12 10:15", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +2 / 正课课时 +10", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        }
      ]
    },
    {
      id: "stu_02",
      dataMode: "demo",
      name: "李泽宇",
      grade: "九年级",
      status: "active",
      converted: true,
      convertedAt: "2026-12-14 11:00",
      convertedBy: "林知夏",
      validUntil: "2027-05-31",
      trialUsedCount: 2,
      packages: [
        {
          packageId: "PKG-20261211-02",
          dataMode: "demo",
          teacherId: "tch_01",
          subject: "数学",
          title: "九年级数学压轴冲刺包",
          createdAt: "2026-12-11 16:00",
          status: "active",
          initialTrial: 2,
          initialComp: 0,
          initialRegular: 12,
          totalTrial: 2,
          totalComp: 0,
          totalRegular: 16,
          trialCredits: 1,
          compCredits: 0,
          regularCredits: 8,
          validUntil: "2027-05-31",
          appendLogs: [
            { id: "ap_05", time: "2026-12-23 15:10", type: "append", creditKey: "regularCredits", qty: 4, deltaText: "正课课时 +4", note: "模考前追加专题训练", operator: "陈思远" },
            { id: "ap_04", time: "2026-12-11 16:00", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +2 / 正课课时 +12", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        },
        {
          packageId: "PKG-20261213-05",
          dataMode: "demo",
          teacherId: "tch_03",
          subject: "物理",
          title: "九年级物理电学实验包",
          createdAt: "2026-12-13 09:40",
          status: "active",
          initialTrial: 1,
          initialComp: 0,
          initialRegular: 10,
          totalTrial: 1,
          totalComp: 1,
          totalRegular: 10,
          trialCredits: 0,
          compCredits: 1,
          regularCredits: 9,
          validUntil: "2027-05-31",
          appendLogs: [
            { id: "ap_07", time: "2026-12-21 20:00", type: "comp", creditKey: "compCredits", qty: 1, deltaText: "补偿试课额度 +1", note: "调课顺延赠送一次体验复盘", operator: "陈思远" },
            { id: "ap_06", time: "2026-12-13 09:40", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +1 / 正课课时 +10", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        }
      ]
    },
    {
      id: "stu_03",
      dataMode: "demo",
      name: "赵心悦",
      grade: "七年级",
      status: "disabled",
      validUntil: "2027-01-15",
      trialUsedCount: 2,
      packages: [
        {
          packageId: "PKG-20261208-04",
          dataMode: "demo",
          teacherId: "tch_02",
          subject: "英语",
          title: "七年级英语基础巩固包",
          createdAt: "2026-12-08 13:25",
          status: "frozen",
          initialTrial: 2,
          initialComp: 0,
          initialRegular: 6,
          totalTrial: 2,
          totalComp: 0,
          totalRegular: 6,
          trialCredits: 0,
          compCredits: 0,
          regularCredits: 4,
          validUntil: "2027-01-15",
          appendLogs: [
            { id: "ap_09", time: "2026-12-20 18:30", type: "comp", creditKey: "none", qty: 0, deltaText: "冻结保护", note: "账号停用，剩余 4 节正课课时已冻结", operator: "陈思远" },
            { id: "ap_08", time: "2026-12-08 13:25", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +2 / 正课课时 +6", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        }
      ]
    },
    {
      id: "stu_04",
      dataMode: "demo",
      name: "孙浩然",
      grade: "八年级",
      status: "active",
      converted: false,
      convertedAt: "",
      convertedBy: "",
      validUntil: "2027-04-30",
      trialUsedCount: 2,
      packages: [
        {
          packageId: "PKG-20261213-06",
          dataMode: "demo",
          teacherId: "tch_01",
          subject: "数学",
          title: "八年级数学基础提升包",
          createdAt: "2026-12-13 17:10",
          status: "active",
          initialTrial: 2,
          initialComp: 0,
          initialRegular: 8,
          totalTrial: 2,
          totalComp: 0,
          totalRegular: 8,
          trialCredits: 1,
          compCredits: 0,
          regularCredits: 6,
          validUntil: "2027-04-30",
          appendLogs: [
            { id: "ap_10", time: "2026-12-13 17:10", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +2 / 正课课时 +8", note: "初始化建包录入（原始合同快照只读）", operator: "陈思远" }
          ]
        }
      ]
    },
    /* ---------------- REAL STUDENTS ---------------- */
    {
      id: "rstu_01",
      dataMode: "real",
      name: "林梓轩",
      grade: "九年级",
      status: "active",
      converted: true,
      convertedAt: "2026-12-15 09:30",
      convertedBy: "顾安宁",
      validUntil: "2027-08-31",
      trialUsedCount: 1,
      packages: [
        {
          packageId: "RPKG-20261212-01",
          dataMode: "real",
          teacherId: "rtch_01",
          subject: "数学",
          title: "真实在读 · 九年级中考冲刺包",
          createdAt: "2026-12-12 15:40",
          status: "active",
          initialTrial: 1,
          initialComp: 0,
          initialRegular: 16,
          totalTrial: 1,
          totalComp: 0,
          totalRegular: 16,
          trialCredits: 0,
          compCredits: 0,
          regularCredits: 10,
          validUntil: "2027-08-31",
          appendLogs: [
            { id: "rap_01", time: "2026-12-12 15:40", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +1 / 正课课时 +16", note: "真实库初始建包录入", operator: "青伴主管理员" }
          ]
        }
      ]
    }
  ,
    {
      id: "stu_05",
      dataMode: "demo",
      name: "陈予安",
      grade: "七年级",
      status: "active",
      converted: false,
      convertedAt: "",
      convertedBy: "",
      validUntil: "2027-03-31",
      trialUsedCount: 0,
      trialTierBreakdown: {
        freeExp: 1,
        tier1: 2,
        tier2: 3
      },
      packages: [
        {
          packageId: "PKG-20261229-05",
          dataMode: "demo",
          teacherId: "tch_01",
          subject: "数学",
          title: "七年级数学试课阶梯包（合计 6 节）",
          createdAt: "2026-12-29 09:10",
          status: "active",
          initialTrial: 6,
          initialComp: 0,
          initialRegular: 0,
          totalTrial: 6,
          totalComp: 0,
          totalRegular: 0,
          trialCredits: 6,
          compCredits: 0,
          regularCredits: 0,
          validUntil: "2027-03-31",
          appendLogs: [
            { id: "ap_05_0", time: "2026-12-29 09:10", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +6（1+2+3） / 正课课时 +0", note: "新生试课阶梯初始化：免费体验试课 1 节 + 第一阶梯试课 2 节 + 第二阶梯试课 3 节", operator: "陈思远" }
          ]
        }
      ]
    },
    {
      id: "stu_06",
      dataMode: "demo",
      name: "林若溪",
      grade: "八年级",
      status: "active",
      converted: true,
      convertedAt: "2026-12-27 16:40",
      convertedBy: "林知夏",
      validUntil: "2027-06-30",
      trialUsedCount: 3,
      trialTierBreakdown: {
        freeExp: 0,
        tier1: 0,
        tier2: 3
      },
      packages: [
        {
          packageId: "PKG-20261227-06",
          dataMode: "demo",
          teacherId: "tch_01",
          subject: "数学",
          title: "八年级数学已转化待发正课包",
          createdAt: "2026-12-27 16:40",
          status: "active",
          initialTrial: 6,
          initialComp: 0,
          initialRegular: 0,
          totalTrial: 6,
          totalComp: 0,
          totalRegular: 0,
          trialCredits: 3,
          compCredits: 0,
          regularCredits: 0,
          validUntil: "2027-06-30",
          appendLogs: [
            { id: "ap_06_0", time: "2026-12-27 16:40", type: "init", creditKey: "init", qty: 0, deltaText: "试课额度 +6 / 正课课时 +0", note: "老师已标记试课转化成功，等待教务发放正课额度", operator: "陈思远" }
          ]
        }
      ]
    },
  ],

  bookings: [
    /* ---------------- DEMO BOOKINGS ---------------- */
    {
      id: "bk_01",
      dataMode: "demo",
      studentId: "stu_02",
      studentName: "李泽宇",
      teacherId: "tch_01",
      teacherName: "林知夏",
      subject: "数学",
      lessonTitle: "二次函数最值问题",
      creditType: "正课课时",
      dateTime: "2026-12-29 19:00-20:00",
      status: "pending_receipt",
      coverTheme: "theme-math",
      duration: "60 分钟"
    },
    {
      id: "bk_02",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      teacherId: "tch_01",
      teacherName: "林知夏",
      subject: "数学",
      lessonTitle: "一次函数与几何综合",
      creditType: "正课课时",
      dateTime: "2026-12-28 19:00-20:00",
      status: "completed_replay",
      studentConfirmStatus: "pending",
      studentConfirmNote: "",
      studentConfirmedAt: "",
      coverTheme: "theme-math",
      duration: "60 分钟",
      receiptSentAt: "2026-12-28 20:18",
      replayExpireDate: "2027-01-04",
      replayDaysLeft: 6,
      replayUrl: "https://meeting.tencent.com/v2/cloud-record/demo-math-01",
      replayCode: "8492",
      summary: "完成一次函数斜率与面积综合题 3 道，掌握动点分段讨论法。",
      feedback: "思路清晰，建议加强画图规范与临界点检验。",
      homework: "完成讲义第 12-14 题，下节课抽查 2 道变式。"
    },
    {
      id: "bk_03",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      teacherId: "tch_02",
      teacherName: "周明远",
      subject: "英语",
      lessonTitle: "阅读主旨题排除法",
      creditType: "正课课时",
      dateTime: "2026-12-27 15:00-16:00",
      status: "completed_replay",
      studentConfirmStatus: "pending",
      studentConfirmNote: "",
      studentConfirmedAt: "",
      coverTheme: "theme-eng",
      duration: "60 分钟",
      receiptSentAt: "2026-12-27 16:25",
      replayExpireDate: "2027-01-03",
      replayDaysLeft: 5,
      replayUrl: "https://meeting.tencent.com/v2/cloud-record/demo-eng-02",
      replayCode: "3176",
      summary: "拆解 2 篇说明文主旨题干扰项，归纳首尾段同义替换。",
      feedback: "定位速度快，需注意转折词后的核心态度。",
      homework: "完成阅读专项 3 篇并标注每段中心句。"
    },
    {
      id: "bk_04",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      teacherId: "tch_01",
      teacherName: "林知夏",
      subject: "数学",
      lessonTitle: "全等三角形辅助线专题",
      creditType: "正课课时",
      dateTime: "2026-12-24 19:00-20:00",
      status: "completed_replay",
      studentConfirmStatus: "normal",
      studentConfirmNote: "老师讲解很清晰，已收到回放",
      studentConfirmedAt: "2026-12-25 18:10",
      coverTheme: "theme-math",
      duration: "60 分钟",
      receiptSentAt: "2026-12-24 20:10",
      replayExpireDate: "2026-12-31",
      replayDaysLeft: 2,
      replayUrl: "https://meeting.tencent.com/v2/cloud-record/demo-math-03",
      replayCode: "5063",
      summary: "复习倍长中线与截长补短两类辅助线构造方法。",
      feedback: "辅助线尝试积极，证明书写完整度提升明显。",
      homework: "整理 2 道截长补短错题到错题本。"
    },
    {
      id: "bk_05",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      teacherId: "tch_02",
      teacherName: "周明远",
      subject: "英语",
      lessonTitle: "书面表达过渡句型训练",
      creditType: "正课课时",
      dateTime: "2026-12-31 14:00-15:00",
      status: "upcoming",
      coverTheme: "theme-eng",
      duration: "60 分钟"
    },
    {
      id: "bk_06",
      dataMode: "demo",
      studentId: "stu_04",
      studentName: "孙浩然",
      teacherId: "tch_01",
      teacherName: "林知夏",
      subject: "数学",
      lessonTitle: "勾股定理综合应用",
      creditType: "试课额度",
      dateTime: "2026-12-30 18:30-19:30",
      status: "upcoming",
      coverTheme: "theme-math",
      duration: "60 分钟"
    },
    /* ---------------- REAL BOOKINGS ---------------- */
    {
      id: "rbk_01",
      dataMode: "real",
      studentId: "rstu_01",
      studentName: "林梓轩",
      teacherId: "rtch_01",
      teacherName: "顾安宁",
      subject: "数学",
      lessonTitle: "圆综合与动点问题",
      creditType: "正课课时",
      dateTime: "2026-12-28 19:30-20:30",
      status: "completed_replay",
      studentConfirmStatus: "pending",
      studentConfirmNote: "",
      studentConfirmedAt: "",
      coverTheme: "theme-math",
      duration: "60 分钟",
      receiptSentAt: "2026-12-28 20:40",
      replayExpireDate: "2027-01-04",
      replayDaysLeft: 6,
      replayUrl: "https://meeting.tencent.com/v2/cloud-record/real-math-01",
      replayCode: "6201",
      summary: "完成圆周角与切线综合训练，规范证明步骤。",
      feedback: "基础扎实，建议关注分类讨论完整性。",
      homework: "完成讲义第 8-10 题。"
    }
  ],

  compRequests: [
    {
      id: "cr_01",
      dataMode: "demo",
      studentId: "stu_04",
      studentName: "孙浩然",
      teacherId: "tch_01",
      teacherName: "林知夏",
      reason: "设备异常",
      qty: 1,
      note: "试课中段麦克风断连约 15 分钟，申请补偿 1 节试课额度。",
      status: "pending",
      rejectReason: "",
      createdAt: "2026-12-29 10:20",
      handledAt: "",
      handler: ""
    }
  ],
  bookingRequests: [
    {
      id: "br_01",
      dataMode: "demo",
      studentId: "stu_05",
      studentName: "陈予安",
      teacherId: "tch_01",
      teacherName: "林知夏",
      type: "试课申请",
      subject: "数学",
      requestedTime: "2026-12-30 19:00",
      note: "希望先体验免费体验试课 1 节，梳理一次函数基础。",
      status: "pending",
      declineReason: "",
      createdAt: "2026-12-29 11:05"
    },
    {
      id: "br_02",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      teacherId: "tch_01",
      teacherName: "林知夏",
      type: "约课申请",
      subject: "数学",
      requestedTime: "2026-12-31 15:00",
      note: "期末复习串讲，继续上次几何综合专题。",
      status: "pending",
      declineReason: "",
      createdAt: "2026-12-29 13:15"
    },
    {
      id: "rbr_01",
      dataMode: "real",
      studentId: "rstu_01",
      studentName: "林梓轩",
      teacherId: "rtch_01",
      teacherName: "顾安宁",
      type: "约课申请",
      subject: "数学",
      requestedTime: "2026-12-31 18:30",
      note: "继续推进相似三角形压轴题型。",
      status: "pending",
      declineReason: "",
      createdAt: "2026-12-29 14:00"
    }
  ],
  complaints: [
    {
      id: "cmp_01",
      dataMode: "demo",
      studentId: "stu_01",
      studentName: "王语桐",
      bookingId: "bk_04",
      courseLabel: "2026-12-24 数学 · 全等三角形辅助线专题",
      teacherId: "tch_01",
      teacherName: "林知夏",
      category: "设备/网络问题",
      description: "课程第 35 分钟左右短暂卡顿约 2 分钟，已重新进入继续上课。",
      status: "处理中",
      createdAt: "2026-12-25 09:12"
    }
  ],

  invites: [
    { code: "QB-T-8492", dataMode: "demo", roleLabel: "老师端", note: "数学储备老师入驻", status: "未使用", validUntil: "2027-01-28", createdAt: "2026-12-27" },
    { code: "QB-S-3105", dataMode: "demo", roleLabel: "学生端", note: "八年级春季体验学员", status: "已核销", validUntil: "2027-01-23", createdAt: "2026-12-24" },
    { code: "QB-R-9102", dataMode: "real", roleLabel: "学生端", note: "真实库老带新学员", status: "未使用", validUntil: "2027-01-12", createdAt: "2026-12-28" }
  ],

  /* ---------------- DATA GOVERNANCE POOLS ---------------- */
  dataRecords: [
    // Real pool
    { id: "dr_real_01", pool: "real", collection: "账号", title: "顾安宁（老师端账号）", refId: "racc_tch_01", updatedAt: "2026-12-28 19:30", status: "正常", completed: false, detail: "dataMode=real，手机号尾号 6618，有效期至 2027-12-31。" },
    { id: "dr_real_02", pool: "real", collection: "老师", title: "顾安宁 · 数学 A 级档案", refId: "rtch_01", updatedAt: "2026-12-28 20:18", status: "正常", completed: false, detail: "真实在读老师，已关联 1 名在读学生，赠课额度 3 节。" },
    { id: "dr_real_03", pool: "real", collection: "课时包", title: "RPKG-20261212-01 · 中考冲刺包", refId: "RPKG-20261212-01", updatedAt: "2026-12-26 11:30", status: "正常", completed: false, detail: "初始试课 1 / 正课 16，当前剩余正课 10 节。" },
    { id: "dr_real_04", pool: "real", collection: "回执", title: "圆综合与动点问题 · 回执", refId: "rbk_01", updatedAt: "2026-12-28 20:40", status: "已完成", completed: true, detail: "已确认发送，回放有效期至 2027-01-04。" },
    // Demo pool
    { id: "dr_demo_01", pool: "demo", collection: "学生", title: "王语桐（演示学员）", refId: "stu_01", updatedAt: "2026-12-28 14:20", status: "正常", completed: false, detail: "dataMode=demo，与真实业务集合严格隔离。" },
    { id: "dr_demo_02", pool: "demo", collection: "课时包", title: "PKG-20261212-03 · 英语阅读包", refId: "PKG-20261212-03", updatedAt: "2026-12-12 10:15", status: "正常", completed: false, detail: "演示环境初始建包数据，无外部同步。" },
    { id: "dr_demo_03", pool: "demo", collection: "约课/投诉", title: "cmp_01 · 设备/网络问题", refId: "cmp_01", updatedAt: "2026-12-25 09:12", status: "已完成", completed: true, detail: "演示投诉工单，已绑定林知夏老师。" },
    { id: "dr_demo_04", pool: "demo", collection: "老师", title: "许嘉言 · 待审核演示申请", refId: "tch_04", updatedAt: "2026-12-28 18:05", status: "待审核", completed: false, detail: "位于审核工作台的演示入驻申请记录。" },
    // Anomaly pool (actionable remediation!)
    {
      id: "dr_anom_01",
      pool: "anomaly",
      collection: "账号",
      title: "历史导入账号 · 周予安",
      refId: "legacy_u_901",
      updatedAt: "2026-12-27 11:20",
      status: "缺失标签",
      completed: false,
      issueType: "缺少 dataMode 字段",
      missingFields: ["dataMode", "validUntil"],
      suggestedFix: "核对来源后归入真实或演示数据，支持随时双向迁移与撤销。",
      detail: "从旧版表格导入的试课学员账号，未写入隔离池标识。"
    },
    {
      id: "dr_anom_02",
      pool: "anomaly",
      collection: "课时包",
      title: "PKG-20261205-99 · 物理试课包",
      refId: "PKG-20261205-99",
      updatedAt: "2026-12-26 16:45",
      status: "孤儿记录",
      completed: false,
      issueType: "未绑定关联老师 ID",
      missingFields: ["teacherId"],
      suggestedFix: "核实是否为演示建包或真实漏绑记录，归类后在课时包详情补全关联老师。",
      detail: "建包记录存在试课额度 1 节，但 teacherId 为空，导致教师课表无法统计。"
    },
    {
      id: "dr_anom_03",
      pool: "anomaly",
      collection: "约课/投诉",
      title: "bk_legacy_48 · 九年级数学预约",
      refId: "bk_legacy_48",
      updatedAt: "2026-12-24 21:00",
      status: "超48h未确认",
      completed: false,
      issueType: "超过 48 小时未自动消课",
      missingFields: ["autoConfirmAt", "dataMode"],
      suggestedFix: "触发核查后归入对应数据池；若为已完成历史记录可执行归档处理。",
      detail: "该预约完课时间已超 48 小时，因缺少 dataMode 未被定时任务拾取。"
    },
    {
      id: "dr_anom_04",
      pool: "anomaly",
      collection: "回执",
      title: "英语阅读试课回执 · 待补链",
      refId: "rcp_miss_12",
      updatedAt: "2026-12-28 09:40",
      status: "缺少回放链",
      completed: false,
      issueType: "回放链接与提取码为空",
      missingFields: ["replayUrl", "replayCode"],
      suggestedFix: "联系授课老师补填回放信息；若属于早期测试记录请归入演示或归档。",
      detail: "课堂总结已填写，但未检测到 7 天回放锚定所需的链接字段。"
    },
    // Archived pool
    { id: "dr_arch_01", pool: "archived", collection: "回执", title: "分式方程易错梳理 · 历史回执", refId: "bk_hist_19", updatedAt: "2026-12-19 20:30", status: "已归档", completed: true, detail: "已过 7 天回放期并完成对账核验，转入归档池留存（可恢复至真实/演示）。" },
    { id: "dr_arch_02", pool: "archived", collection: "学生", title: "历史测试学员 · 样本 07", refId: "demo_old_07", updatedAt: "2026-12-15 10:00", status: "已归档", completed: true, detail: "旧版 H5 联调样本，已停止写入并归档保留（可恢复或永久删除）。" }
  ],

  operationLogs: [
    {
      id: "log_01",
      time: "2026-12-28 20:40",
      operator: "顾安宁",
      module: "回执",
      dataMode: "real",
      target: "林梓轩 · 圆综合与动点问题",
      action: "提交课堂回执",
      beforeVal: "状态：待回执 / 回放有效期：未锚定",
      afterVal: "状态：已回执 / 回放有效期至 2027-01-04",
      detail: "完成 6 项必填字段校验并锚定 7 天回放窗口。"
    },
    {
      id: "log_02",
      time: "2026-12-26 11:30",
      operator: "陈思远",
      module: "课时包",
      dataMode: "demo",
      target: "PKG-20261210-01（王语桐）",
      action: "追加补偿额度",
      beforeVal: "补偿试课额度：0 节",
      afterVal: "补偿试课额度：1 节",
      detail: "网络波动影响半节，管理端补偿试课额度 +1。"
    },
    {
      id: "log_03",
      time: "2026-12-25 09:12",
      operator: "王语桐",
      module: "投诉",
      dataMode: "demo",
      target: "关联林知夏（bk_04）",
      action: "提交课程投诉",
      beforeVal: "工单数：0",
      afterVal: "新建工单 cmp_01（处理中）",
      detail: "分类：设备/网络问题；自动绑定授课老师林知夏。"
    },
    {
      id: "log_04",
      time: "2026-12-22 19:05",
      operator: "陈思远",
      module: "课时包",
      dataMode: "demo",
      target: "PKG-20261210-01（王语桐）",
      action: "追加正课课时",
      beforeVal: "正课课时：8 节",
      afterVal: "正课课时：12 节",
      detail: "管理端追加寒假衔接正课课时 +4。"
    },
    {
      id: "log_05",
      time: "2026-12-20 18:30",
      operator: "陈思远",
      module: "账号",
      dataMode: "demo",
      target: "赵心悦（acc_stu_03）",
      action: "停用冻结账号",
      beforeVal: "状态：正常 / 剩余 4 节可用",
      afterVal: "状态：已停用 / 剩余 4 节已冻结",
      detail: "家长申请休学暂停，未完课预约已取消。"
    },
    {
      id: "log_06",
      time: "2026-12-19 20:30",
      operator: "陈思远",
      module: "数据治理",
      dataMode: "real",
      target: "分式方程易错梳理（bk_hist_19）",
      action: "归档已完成记录",
      beforeVal: "数据池：真实数据",
      afterVal: "数据池：已归档",
      detail: "回放窗口到期后批量归档留存。"
    }
  ]
};
