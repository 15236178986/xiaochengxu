const PERFORMANCE_TAGS = [
  '专注度高',
  '积极互动',
  '思路清晰',
  '主动提问',
  '计算稳健',
  '需要多练变式'
];

const BLANK_LESSON_LOG_TEMPLATE = [
  '【青伴课堂 · 结构化课堂记录】',
  '上课日期与时长：YYYY-MM-DD HH:mm-HH:mm（1小时）',
  '本节知识点：',
  '课堂表现标签：',
  '表现补充说明：',
  '薄弱点与待强化：',
  '课后作业与要求：',
  '下次课程计划：',
  '腾讯会议回放链接：',
  '回放提取码：'
].join('\n');

module.exports = {
  PERFORMANCE_TAGS,
  BLANK_LESSON_LOG_TEMPLATE
};
