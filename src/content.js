export const modules = [
  { id: 'paper', icon: 'file', zh: '概念论文', en: 'Paper' },
  { id: 'topology', icon: 'orbit', zh: '三维拓扑', en: '3D Topology' },
  { id: 'cognitive', icon: 'brain', zh: '认知 OS', en: 'Cognitive OS' },
  { id: 'rac', icon: 'gauge', zh: 'RAC 控制器', en: 'RAC Controller' },
  { id: 'zscale', icon: 'scale', zh: 'Z Scale 测评', en: 'Z Scale' },
  { id: 'governance', icon: 'layers', zh: '尺度本体 W0–W5', en: 'Scale Ontology W0–W5' },
  { id: 'sandbox', icon: 'sandbox', zh: '沙箱审计', en: 'Sandbox Audit' },
];

export const zScaleQuestions = [
  {
    zh: '我在行动前能先停下来观察自己的反应。',
    en: 'I pause to observe my own reaction before acting.',
  },
  {
    zh: '我能区分事实、感受与评价。',
    en: 'I can separate facts, feelings, and evaluations.',
  },
  {
    zh: '系统过载时，我愿意主动归零而非硬撑。',
    en: 'When overloaded, I choose to reset rather than push through.',
  },
  {
    zh: '我能在错误后回滚到稳定的基线。',
    en: 'I can roll back to a stable baseline after an error.',
  },
  {
    zh: '我会把一次经验提炼为可复用的规则。',
    en: 'I turn experience into reusable rules.',
  },
  {
    zh: '我能同时看见个人与系统两个尺度。',
    en: 'I can see both the personal and systemic scales.',
  },
  {
    zh: '面对不确定，我仍保持一致的节奏。',
    en: 'I keep a consistent rhythm amid uncertainty.',
  },
  {
    zh: '我能识别自己正在重复的旧循环。',
    en: 'I notice when I am repeating an old loop.',
  },
  {
    zh: '我会定期反思决策的前提假设。',
    en: 'I regularly reflect on the premises of decisions.',
  },
  {
    zh: '我的行动在不同情境中保持可回可调。',
    en: 'My actions remain reversible and adjustable across contexts.',
  },
];

export const cognitiveModules = [
  {
    id: 1,
    icon: 'eye',
    zh: '感知',
    en: 'Perception',
    capacity: 88,
    log: {
      zh: '演示输入信号稳定，噪声已过滤。',
      en: 'Illustrative input is stable; noise is filtered.',
    },
  },
  {
    id: 2,
    icon: 'memory',
    zh: '记忆',
    en: 'Memory',
    capacity: 76,
    log: {
      zh: '演示基线已存档，可模拟回滚。',
      en: 'An illustrative baseline is archived for simulated rollback.',
    },
  },
  {
    id: 3,
    icon: 'reasoning',
    zh: '推理',
    en: 'Reasoning',
    capacity: 82,
    log: {
      zh: '演示前提已显式化，推理链可追溯。',
      en: 'Illustrative premises are explicit and the reasoning traceable.',
    },
  },
  {
    id: 4,
    icon: 'planning',
    zh: '规划',
    en: 'Planning',
    capacity: 69,
    log: {
      zh: '演示计划留有余量，避免单点过载。',
      en: 'The illustrative plan includes slack to avoid overload.',
    },
  },
  {
    id: 5,
    icon: 'execution',
    zh: '执行',
    en: 'Execution',
    capacity: 91,
    log: {
      zh: '演示执行与基线一致，偏差小于 3%。',
      en: 'Illustrative execution aligns with baseline; deviation is below 3%.',
    },
  },
  {
    id: 6,
    icon: 'reflection',
    zh: '反思',
    en: 'Reflection',
    capacity: 84,
    log: {
      zh: '已完成一次演示递归迭代，规则已更新。',
      en: 'One illustrative recursive iteration is complete; rules are updated.',
    },
  },
];

export const witnessDimensions = [
  { code: 'W0', zh: '反应', en: 'Reaction' },
  { code: 'W1', zh: '观察', en: 'Observation' },
  { code: 'W2', zh: '自我观察', en: 'Self-observation' },
  { code: 'W3', zh: '系统观察', en: 'System observation' },
  { code: 'W4', zh: '范式观察', en: 'Paradigm observation' },
  { code: 'W5', zh: '文明观察', en: 'Civilization observation' },
];

export const governanceLevels = [
  { code: 'W0', icon: 'user', zh: '个体', en: 'Individual', rule: { zh: '定锚', en: 'Anchor' } },
  { code: 'W1', icon: 'building', zh: '组织', en: 'Organization', rule: { zh: '一致性', en: 'Consistency' } },
  { code: 'W2', icon: 'users', zh: '社会', en: 'Society', rule: { zh: '可逆性', en: 'Reversibility' } },
  { code: 'W3', icon: 'landmark', zh: '文明', en: 'Civilization', rule: { zh: '递归', en: 'Recursion' } },
  { code: 'W4', icon: 'globe', zh: '宇宙', en: 'Cosmos', rule: { zh: '归零', en: 'Zero reset' } },
  { code: 'W5', icon: 'network', zh: '跨尺度', en: 'Cross-scale', rule: { zh: '可回可调', en: 'Retunability' } },
];

// Governance Hierarchy is separate from Scale Ontology (W0-W5):
// Personal/Team/Org is the workflow structure; W0-W5 are frozen ontology
// language only, not schedules and not acceptance grades.
export const governanceHierarchy = [
  { code: 'Personal', zh: '个人层', en: 'Personal' },
  { code: 'Team', zh: '团队层', en: 'Team' },
  { code: 'Org', zh: '组织层', en: 'Org' },
];
