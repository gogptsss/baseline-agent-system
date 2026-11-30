import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck, Terminal, Trash2 } from 'lucide-react';
import { parseSandboxAuditInput, SANDBOX_AUDIT_MAX_INPUT_LENGTH } from '../lib/sandbox-audit';
import { ModuleIntro } from './ModuleIntro';

const stateOrder = ['SUSPENDED', 'RETURN', 'RESET', 'READY'];

const copy = {
  zh: {
    eyebrow: 'P2 · 本地可逆沙箱',
    title: '沙箱审计台',
    description: '粘贴 CLI status 或本地 plan 输出，只读检查状态、事务、计划摘要与动作。',
    badge: '只读 · 不执行动作',
    importTitle: '从 CLI 导入记录',
    inputLabel: 'Status / Plan JSON',
    placeholder: '粘贴 status 或 plan 命令的输出，也可以粘贴运行时原始对象…',
    inputHint: '接受 CLI status/plan 输出或对应运行时对象；plan 会在当前页面重算 SHA-256 并核对摘要。内容不会上传、保存或用于执行。最多 200,000 字符。',
    commandLabel: '生成命令',
    inspect: '检查并显示',
    clear: '清除',
    emptyTitle: '尚未导入记录',
    emptyText: '此页面不运行沙箱，也不会读取你的文件系统。导入内容仅存在于当前页面内存。',
    errorTitle: '无法读取这份记录',
    loadedStatus: (count) => `已显示 ${count} 笔事务。`,
    loadedPlan: (count) => `已显示 ${count} 个动作，计划 SHA-256 重算一致，summary 与动作一致。`,
    sourceCliStatus: 'CLI status 输出',
    sourceRuntimeStatus: 'Runtime status 对象',
    sourceCliPlan: 'CLI plan 输出',
    sourceRuntimePlan: 'Runtime plan 对象',
    root: '沙箱根目录',
    state: '当前状态',
    transactions: '事务总数',
    committed: '已提交',
    rolledBack: '已回滚',
    unfinished: '未完成',
    stateChain: 'RAC 状态链',
    noTransactions: '这份记录没有事务。',
    noActions: '此事务没有动作。',
    actionStage: '执行阶段',
    rollbackStage: '回滚阶段',
    planTitle: '本地人工计划',
    planId: '计划 ID',
    planDescription: '计划说明',
    actionCount: '动作总数',
    mkdir: '建目录',
    create: '新建',
    update: '更新',
    delete: '删除',
    digest: '计划 SHA-256',
    digestVerified: '重算一致',
    statusFingerprint: '计划生成时状态指纹',
    actions: '计划动作',
    content: '内容',
    expectedHash: '前置 SHA-256',
    notProvided: '未提供',
    verificationTitle: '导入不等于验证',
    verificationText:
      'status 只做结构检查；plan 重算 SHA-256 一致且 summary 与动作一致，只证明粘贴内容内部一致，不验证文件来源、当前沙箱状态、journal 校验和、人工批准或真实 Agent 有效性。',
    privacyTitle: '本地内存边界',
    privacyText: '不使用网络请求、不上传、不写入浏览器存储；清除或刷新页面后内容消失。',
    errors: {
      EMPTY_INPUT: '请先粘贴 status 或 plan JSON。',
      INPUT_TOO_LARGE: '输入超过 200,000 字符，请缩短后再试。',
      INVALID_JSON: '输入不是有效 JSON。',
      INVALID_STATUS: 'JSON 不符合 sandbox status 数据结构。',
      INVALID_TRANSACTION: '事务字段不完整或状态不合法。',
      INVALID_ACTION: '动作字段不完整或类型、阶段不合法。',
      DUPLICATE_SEQUENCE: '事务 sequence 存在重复值。',
      DUPLICATE_ID: '事务 id 存在重复值。',
      INVALID_PLAN: 'JSON 不符合本地 plan 数据结构。',
      INVALID_PLAN_ACTION: '计划动作字段、类型或路径不合法。',
      PLAN_DIGEST_MISMATCH: '计划内容与 SHA-256 不一致。',
      PLAN_SUMMARY_MISMATCH: '计划 summary 与动作不一致。',
      DIGEST_UNAVAILABLE: '当前环境无法使用 Web Crypto，不能核对计划摘要。',
    },
  },
  en: {
    eyebrow: 'P2 · Local reversible sandbox',
    title: 'Sandbox Audit',
    description: 'Paste CLI status or local plan output to inspect states, transactions, plan digests, and actions read-only.',
    badge: 'Read-only · no actions',
    importTitle: 'Import a CLI record',
    inputLabel: 'Status / Plan JSON',
    placeholder: 'Paste status or plan command output, or a raw runtime object…',
    inputHint: 'Accepts CLI status/plan output or the matching runtime object. Plans are re-hashed with SHA-256 and checked against their summary in this page. Content is not uploaded, saved, or executed. Maximum 200,000 characters.',
    commandLabel: 'Generate with',
    inspect: 'Validate and display',
    clear: 'Clear',
    emptyTitle: 'No record imported',
    emptyText: 'This page does not run the sandbox or read your filesystem. Imported content stays in current page memory only.',
    errorTitle: 'This record cannot be read',
    loadedStatus: (count) => `Displayed ${count} transaction${count === 1 ? '' : 's'}.`,
    loadedPlan: (count) => `Displayed ${count} action${count === 1 ? '' : 's'}; recomputed plan SHA-256 matches and summary matches the actions.`,
    sourceCliStatus: 'CLI status output',
    sourceRuntimeStatus: 'Runtime status object',
    sourceCliPlan: 'CLI plan output',
    sourceRuntimePlan: 'Runtime plan object',
    root: 'Sandbox root',
    state: 'Current state',
    transactions: 'Transactions',
    committed: 'Committed',
    rolledBack: 'Rolled back',
    unfinished: 'Unfinished',
    stateChain: 'RAC state chain',
    noTransactions: 'This record contains no transactions.',
    noActions: 'This transaction contains no actions.',
    actionStage: 'Action stage',
    rollbackStage: 'Rollback stage',
    planTitle: 'Local manual plan',
    planId: 'Plan ID',
    planDescription: 'Description',
    actionCount: 'Actions',
    mkdir: 'mkdir',
    create: 'create',
    update: 'update',
    delete: 'delete',
    digest: 'Plan SHA-256',
    digestVerified: 'Recomputed digest matches',
    statusFingerprint: 'Status fingerprint at plan preparation',
    actions: 'Plan actions',
    content: 'Content',
    expectedHash: 'Expected SHA-256',
    notProvided: 'Not provided',
    verificationTitle: 'Import is not verification',
    verificationText:
      'Status receives structural checks only. A recomputed plan SHA-256 match plus a summary that matches the actions proves internal consistency of the pasted content, not provenance, current sandbox state, journal checksums, human approval, or real Agent effectiveness.',
    privacyTitle: 'Local memory boundary',
    privacyText: 'No network requests, uploads, or browser storage are used. Clearing or refreshing the page removes the content.',
    errors: {
      EMPTY_INPUT: 'Paste status or plan JSON first.',
      INPUT_TOO_LARGE: 'Input exceeds 200,000 characters. Shorten it and try again.',
      INVALID_JSON: 'Input is not valid JSON.',
      INVALID_STATUS: 'JSON does not match the sandbox status data contract.',
      INVALID_TRANSACTION: 'A transaction has missing fields or an invalid status.',
      INVALID_ACTION: 'An action has missing fields or an invalid type or stage.',
      DUPLICATE_SEQUENCE: 'Transaction sequence values must be unique.',
      DUPLICATE_ID: 'Transaction IDs must be unique.',
      INVALID_PLAN: 'JSON does not match the local plan data contract.',
      INVALID_PLAN_ACTION: 'A plan action has invalid fields, type, or path.',
      PLAN_DIGEST_MISMATCH: 'Plan content does not match its SHA-256 digest.',
      PLAN_SUMMARY_MISMATCH: 'Plan summary does not match its actions.',
      DIGEST_UNAVAILABLE: 'Web Crypto is unavailable, so the plan digest cannot be checked.',
    },
  },
};

function statusClass(status) {
  return status === 'COMMITTED' || status === 'ROLLED_BACK' ? 'is-complete' : 'is-pending';
}

function sourceLabel(report, c) {
  if (report.kind === 'plan') return report.source === 'cli' ? c.sourceCliPlan : c.sourceRuntimePlan;
  return report.source === 'cli' ? c.sourceCliStatus : c.sourceRuntimeStatus;
}

function PlanReport({ report, c }) {
  return (
    <>
      <div className="sandbox-report-heading">
        <div>
          <span className="sandbox-source">
            <Terminal size={15} aria-hidden="true" />
            {sourceLabel(report, c)}
          </span>
          <h3>{c.planTitle}</h3>
        </div>
        <strong className="sandbox-state">{report.mode}</strong>
      </div>

      <div className="sandbox-root-block">
        <span>{c.root}</span>
        <code>{report.root}</code>
      </div>

      <dl className="metric-strip sandbox-metrics">
        <div><dt>{c.actionCount}</dt><dd>{report.summary.actionCount}</dd></div>
        <div><dt>{c.mkdir}</dt><dd>{report.summary.counts.mkdir}</dd></div>
        <div><dt>{c.create}</dt><dd>{report.summary.counts.create}</dd></div>
        <div><dt>{c.update}</dt><dd>{report.summary.counts.update}</dd></div>
        <div><dt>{c.delete}</dt><dd>{report.summary.counts.delete}</dd></div>
      </dl>

      <div className="sandbox-root-block">
        <span>{c.planId}</span>
        <code>{report.id}</code>
      </div>
      <div className="sandbox-root-block">
        <span>{c.planDescription}</span>
        <code>{report.description || c.notProvided}</code>
      </div>
      <div className="sandbox-root-block sandbox-digest-block">
        <span>{c.digest} · {c.digestVerified}</span>
        <code>{report.digest}</code>
      </div>
      <div className="sandbox-root-block">
        <span>{c.statusFingerprint}</span>
        <code>{report.statusSha256}</code>
      </div>

      <div className="sandbox-transactions">
        <h3>{c.actions}</h3>
        <ol className="sandbox-action-list">
          {report.actions.map((action, index) => (
            <li key={`${report.id}-${index}`} className="sandbox-action sandbox-plan-action">
              <div className="sandbox-action-main">
                <strong>{action.type}</strong>
                <code>{action.path}</code>
              </div>
              {'content' in action ? (
                <div className="sandbox-plan-field">
                  <span>{c.content}</span>
                  <pre><code>{action.content}</code></pre>
                </div>
              ) : null}
              {'expectedSha256' in action ? (
                <div className="sandbox-plan-field">
                  <span>{c.expectedHash}</span>
                  <code>{action.expectedSha256}</code>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

export function SandboxAudit({ lang }) {
  const c = copy[lang];
  const [input, setInput] = useState('');
  const [report, setReport] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [message, setMessage] = useState('');
  const inspectionId = useRef(0);

  const inspect = async (event) => {
    event.preventDefault();
    const currentInspection = ++inspectionId.current;
    setMessage('');
    setReport(null);
    setErrorCode(null);
    try {
      const parsed = await parseSandboxAuditInput(input);
      if (currentInspection !== inspectionId.current) return;
      setReport(parsed);
      setErrorCode(null);
      setMessage(
        parsed.kind === 'plan'
          ? c.loadedPlan(parsed.actions.length)
          : c.loadedStatus(parsed.transactions.length),
      );
    } catch (error) {
      if (currentInspection !== inspectionId.current) return;
      setReport(null);
      setErrorCode(error.code || 'INVALID_STATUS');
    }
  };

  const clear = () => {
    inspectionId.current += 1;
    setInput('');
    setReport(null);
    setErrorCode(null);
    setMessage('');
  };

  const transactions = report?.kind === 'status' ? report.transactions : [];
  const committed = transactions.filter((item) => item.status === 'COMMITTED').length;
  const rolledBack = transactions.filter((item) => item.status === 'ROLLED_BACK').length;
  const unfinished = transactions.length - committed - rolledBack;

  return (
    <section id="sandbox-panel" className="panel sandbox-panel" aria-labelledby="sandbox-title" tabIndex={-1}>
      <ModuleIntro
        eyebrow={c.eyebrow}
        title={<span id="sandbox-title">{c.title}</span>}
        description={c.description}
        badge={c.badge}
      />

      <div className="sandbox-layout">
        <form className="subpanel sandbox-import" onSubmit={inspect}>
          <h3>{c.importTitle}</h3>
          <label htmlFor="sandbox-status-json">{c.inputLabel}</label>
          <textarea
            id="sandbox-status-json"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={c.placeholder}
            rows={10}
            maxLength={SANDBOX_AUDIT_MAX_INPUT_LENGTH}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-describedby="sandbox-input-hint"
          />
          <p id="sandbox-input-hint" className="field-hint">{c.inputHint}</p>

          <div className="sandbox-command">
            <span>{c.commandLabel}</span>
            <code>node sandbox/cli.mjs status --root &quot;&lt;absolute-path&gt;&quot;</code>
            <code>node sandbox/cli.mjs plan --root &quot;&lt;absolute-path&gt;&quot; --file &quot;&lt;plan.json&gt;&quot;</code>
          </div>

          <div className="toolbar sandbox-actions">
            <button type="submit" className="button button-primary">
              <ShieldCheck size={17} aria-hidden="true" />
              {c.inspect}
            </button>
            <button type="button" className="button" onClick={clear}>
              <Trash2 size={17} aria-hidden="true" />
              {c.clear}
            </button>
          </div>

          {message ? <p className="sandbox-message" role="status">{message}</p> : null}
          {errorCode ? (
            <div className="sandbox-error" role="alert">
              <AlertTriangle size={19} aria-hidden="true" />
              <div>
                <strong>{c.errorTitle}</strong>
                <p>{c.errors[errorCode] || c.errors.INVALID_STATUS}</p>
              </div>
            </div>
          ) : null}
        </form>

        <div className="sandbox-result" aria-live="off">
          {report?.kind === 'plan' ? (
            <PlanReport report={report} c={c} />
          ) : report ? (
            <>
              <div className="sandbox-report-heading">
                <div>
                  <span className="sandbox-source">
                    <Terminal size={15} aria-hidden="true" />
                    {sourceLabel(report, c)}
                  </span>
                  <h3>{c.state}</h3>
                </div>
                <strong className="sandbox-state">{report.state}</strong>
              </div>

              <div className="sandbox-root-block">
                <span>{c.root}</span>
                <code>{report.root}</code>
              </div>

              <dl className="metric-strip sandbox-metrics">
                <div><dt>{c.transactions}</dt><dd>{transactions.length}</dd></div>
                <div><dt>{c.committed}</dt><dd>{committed}</dd></div>
                <div><dt>{c.rolledBack}</dt><dd>{rolledBack}</dd></div>
                <div><dt>{c.unfinished}</dt><dd>{unfinished}</dd></div>
              </dl>

              <div className="sandbox-state-block">
                <h3>{c.stateChain}</h3>
                <ol className="state-sequence sandbox-state-sequence" aria-label={c.stateChain}>
                  {stateOrder.map((state) => (
                    <li key={state} className={report.state === state ? 'is-active' : ''}>
                      {state}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="sandbox-transactions">
                <h3>{c.transactions}</h3>
                {transactions.length === 0 ? (
                  <p className="sandbox-empty">{c.noTransactions}</p>
                ) : (
                  <ol className="sandbox-transaction-list">
                    {transactions.map((transaction) => (
                      <li key={transaction.id} className="sandbox-transaction">
                        <header>
                          <div>
                            <span className="sandbox-sequence">#{transaction.sequence}</span>
                            <code>{transaction.id}</code>
                          </div>
                          <span
                            className={`sandbox-transaction-status ${statusClass(transaction.status)}`}
                            data-status={transaction.status}
                          >
                            {transaction.status}
                          </span>
                        </header>
                        {transaction.actions.length === 0 ? (
                          <p className="sandbox-empty">{c.noActions}</p>
                        ) : (
                          <ol className="sandbox-action-list">
                            {transaction.actions.map((action, index) => (
                              <li key={`${transaction.id}-${index}`} className="sandbox-action">
                                <div className="sandbox-action-main">
                                  <strong>{action.type}</strong>
                                  <code>{action.path}</code>
                                </div>
                                <dl>
                                  <div>
                                    <dt>{c.actionStage}</dt>
                                    <dd>{action.stage}</dd>
                                  </div>
                                  <div>
                                    <dt>{c.rollbackStage}</dt>
                                    <dd>{action.rollbackStage || c.notProvided}</dd>
                                  </div>
                                </dl>
                              </li>
                            ))}
                          </ol>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </>
          ) : (
            <div className="subpanel sandbox-placeholder">
              <Terminal size={30} aria-hidden="true" />
              <h3>{c.emptyTitle}</h3>
              <p>{c.emptyText}</p>
              <ArrowRight size={18} aria-hidden="true" />
            </div>
          )}
        </div>
      </div>

      <div className="sandbox-boundaries">
        <section className="subpanel">
          <ShieldCheck size={20} aria-hidden="true" />
          <div>
            <h3>{c.verificationTitle}</h3>
            <p>{c.verificationText}</p>
          </div>
        </section>
        <section className="subpanel">
          <Terminal size={20} aria-hidden="true" />
          <div>
            <h3>{c.privacyTitle}</h3>
            <p>{c.privacyText}</p>
          </div>
        </section>
      </div>
    </section>
  );
}
