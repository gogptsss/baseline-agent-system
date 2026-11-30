import { createHash, webcrypto } from 'node:crypto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SandboxAudit } from '../src/components/SandboxAudit';
import { parseSandboxAuditInput, SANDBOX_AUDIT_MAX_INPUT_LENGTH } from '../src/lib/sandbox-audit';

const status = {
  root: 'C:\\sandbox\\baseline',
  state: 'READY',
  transactions: [
    {
      id: 'tx-001',
      sequence: 1,
      status: 'COMMITTED',
      actions: [
        { type: 'mkdir', path: 'work', stage: 'applied' },
        { type: 'create', path: 'work/output.txt', stage: 'applied' },
      ],
    },
    {
      id: 'tx-002',
      sequence: 2,
      status: 'ROLLING_BACK',
      actions: [
        {
          type: 'update',
          path: 'work/output.txt',
          stage: 'applied',
          rollbackStage: 'prepared',
        },
      ],
    },
  ],
};

const cliOutput = JSON.stringify({ command: 'status', result: status });

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function makePlan(overrides = {}) {
  const core = {
    version: 1,
    mode: 'local-manual',
    id: 'manual-write',
    description: 'Write local files only after human approval.',
    root: status.root,
    statusSha256: 'a'.repeat(64),
    actions: [
      { type: 'mkdir', path: 'work' },
      { type: 'create', path: 'work/output.txt', content: 'approved\n' },
      {
        type: 'update',
        path: 'work/output.txt',
        content: 'approved twice\n',
        expectedSha256: sha256('approved\n'),
      },
      { type: 'delete', path: 'work/obsolete.txt', expectedSha256: 'b'.repeat(64) },
    ],
    ...overrides,
  };
  const counts = { mkdir: 0, create: 0, update: 0, delete: 0 };
  for (const action of core.actions) {
    if (action && action.type in counts) counts[action.type] += 1;
  }
  return {
    ...core,
    digest: sha256(JSON.stringify(core)),
    summary: {
      actionCount: core.actions.length,
      counts,
      paths: core.actions.map((action) => action?.path),
    },
  };
}

const plan = makePlan();
const cliPlanOutput = JSON.stringify({ command: 'plan', result: plan });

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sandbox audit parser', () => {
  it('accepts CLI envelopes and raw runtime status objects', async () => {
    await expect(parseSandboxAuditInput(cliOutput)).resolves.toMatchObject({
      kind: 'status',
      source: 'cli',
      root: status.root,
      state: 'READY',
    });
    await expect(parseSandboxAuditInput(JSON.stringify(status))).resolves.toMatchObject({
      kind: 'status',
      source: 'runtime',
      transactions: [
        { sequence: 1 },
        { sequence: 2 },
      ],
    });
  });

  it('sorts transactions by sequence', async () => {
    const reversed = {
      ...status,
      transactions: [...status.transactions].reverse(),
    };
    const report = await parseSandboxAuditInput(JSON.stringify(reversed));
    expect(report.transactions.map((item) => item.sequence)).toEqual([1, 2]);
  });

  it.each([
    ['', 'EMPTY_INPUT'],
    ['{', 'INVALID_JSON'],
    [JSON.stringify({ command: 'run', result: status }), 'INVALID_STATUS'],
    [JSON.stringify({ command: 'status', result: null }), 'INVALID_STATUS'],
    [JSON.stringify({ ...status, state: 'UNKNOWN' }), 'INVALID_STATUS'],
    [JSON.stringify({ ...status, transactions: [{ ...status.transactions[0], sequence: 0 }] }), 'INVALID_TRANSACTION'],
    [JSON.stringify({ ...status, transactions: [{ ...status.transactions[0], actions: [] }] }), 'INVALID_TRANSACTION'],
    [JSON.stringify({ ...status, transactions: [{ ...status.transactions[0], actions: [{ type: 'shell', path: 'x', stage: 'applied' }] }] }), 'INVALID_ACTION'],
    [JSON.stringify({ ...status, transactions: [status.transactions[0], status.transactions[0]] }), 'DUPLICATE_SEQUENCE'],
    [JSON.stringify({ ...status, transactions: [status.transactions[0], { ...status.transactions[1], id: status.transactions[0].id }] }), 'DUPLICATE_ID'],
  ])('rejects invalid status input case %#', async (input, code) => {
    await expect(parseSandboxAuditInput(input)).rejects.toMatchObject({
      name: 'SandboxAuditError',
      code,
    });
  });

  it('rejects oversized input', async () => {
    await expect(parseSandboxAuditInput('x'.repeat(SANDBOX_AUDIT_MAX_INPUT_LENGTH + 1)))
      .rejects.toMatchObject({ code: 'INPUT_TOO_LARGE' });
  });

  it('accepts CLI and runtime plans and verifies their canonical digest', async () => {
    await expect(parseSandboxAuditInput(cliPlanOutput)).resolves.toMatchObject({
      kind: 'plan',
      source: 'cli',
      id: plan.id,
      digest: plan.digest,
      digestVerified: true,
      summary: plan.summary,
    });
    await expect(parseSandboxAuditInput(JSON.stringify(plan))).resolves.toMatchObject({
      kind: 'plan',
      source: 'runtime',
      digestVerified: true,
    });
  });

  it('hashes normalized plan fields rather than pasted JSON key order', async () => {
    const reordered = {
      summary: plan.summary,
      digest: plan.digest,
      actions: plan.actions.map((action) => Object.fromEntries(Object.entries(action).reverse())),
      statusSha256: plan.statusSha256,
      root: plan.root,
      description: plan.description,
      id: plan.id,
      mode: plan.mode,
      version: plan.version,
    };

    await expect(parseSandboxAuditInput(JSON.stringify(reordered))).resolves.toMatchObject({
      digestVerified: true,
      actions: plan.actions,
    });
  });

  it('accepts canonical POSIX, Windows drive, UNC, and long extended plan roots', async () => {
    const roots = [
      '/var/lib/bas sandbox',
      'C:\\sandbox\\baseline',
      'C:/sandbox/baseline',
      '\\\\server\\share\\sandbox',
      '\\\\?\\C:\\sandbox\\baseline',
      '\\\\?\\C:\\' + 'a'.repeat(6000),
    ];

    for (const root of roots) {
      await expect(parseSandboxAuditInput(JSON.stringify(makePlan({ root })))).resolves.toMatchObject({
        root,
        digestVerified: true,
      });
    }
  });

  it('preserves valid Unicode and repeated spaces in plan paths', async () => {
    const validPlan = makePlan({
      actions: [{ type: 'create', path: 'work  directory/输出 文件.txt', content: '基线\n' }],
    });

    await expect(parseSandboxAuditInput(JSON.stringify(validPlan))).resolves.toMatchObject({
      digestVerified: true,
      actions: validPlan.actions,
    });
  });

  it('rejects plan content that no longer matches its digest', async () => {
    const tampered = {
      ...plan,
      actions: plan.actions.map((action, index) => (
        index === 1 ? { ...action, content: 'tampered\n' } : action
      )),
    };

    await expect(parseSandboxAuditInput(JSON.stringify(tampered)))
      .rejects.toMatchObject({ code: 'PLAN_DIGEST_MISMATCH' });
  });

  it.each([
    [{ ...plan.summary, actionCount: 99 }],
    [{ ...plan.summary, counts: { ...plan.summary.counts, create: 2 } }],
    [{ ...plan.summary, paths: ['misleading-path', ...plan.summary.paths.slice(1)] }],
    [{ ...plan.summary, extra: true }],
  ])('rejects a tampered plan summary', async (summary) => {
    await expect(parseSandboxAuditInput(JSON.stringify({ ...plan, summary })))
      .rejects.toMatchObject({ code: 'PLAN_SUMMARY_MISMATCH' });
  });

  it.each([
    makePlan({ version: 2 }),
    makePlan({ mode: 'external' }),
    makePlan({ id: '' }),
    makePlan({ description: null }),
    makePlan({ root: '' }),
    makePlan({ root: 'relative/root' }),
    makePlan({ root: 'C:relative' }),
    makePlan({ root: '\\rooted' }),
    makePlan({ root: '\\\\server' }),
    makePlan({ statusSha256: 'A'.repeat(64) }),
    makePlan({ actions: [] }),
    { ...plan, digest: '0'.repeat(63) },
    makePlan({ extra: true }),
  ])('rejects invalid plan fields', async (invalidPlan) => {
    await expect(parseSandboxAuditInput(JSON.stringify(invalidPlan)))
      .rejects.toMatchObject({ code: 'INVALID_PLAN' });
  });

  it.each([
    [{ type: 'shell', path: 'work' }],
    [{ type: 'create', path: 'work/output.txt' }],
    [{ type: 'mkdir', path: 'work', content: 'not allowed' }],
    [{ type: 'update', path: 'work/output.txt', content: 'x' }],
    [{ type: 'delete', path: 'work/output.txt', expectedSha256: 'invalid' }],
    [{ type: 'create', path: 'work/output.txt', content: 'x', expectedSha256: 'a'.repeat(64) }],
    [{ type: 'mkdir', path: 'work', extra: true }],
    [{ type: 'mkdir', path: '   ' }],
    [{ type: 'mkdir', path: '' }],
    [{ type: 'mkdir', path: '../escape.txt' }],
    [{ type: 'mkdir', path: '/absolute.txt' }],
    [{ type: 'mkdir', path: 'C:relative.txt' }],
    [{ type: 'mkdir', path: 'C:\\absolute.txt' }],
    [{ type: 'mkdir', path: 'work\\output.txt' }],
    [{ type: 'mkdir', path: 'work//output.txt' }],
    [{ type: 'mkdir', path: 'work/./output.txt' }],
    [{ type: 'mkdir', path: 'work/../output.txt' }],
    [{ type: 'mkdir', path: '.bas/journal' }],
    [{ type: 'mkdir', path: 'work/.BAS/journal' }],
    [{ type: 'mkdir', path: 'work/CON.txt' }],
    [{ type: 'mkdir', path: 'work/LPT¹.log' }],
    [{ type: 'mkdir', path: 'work/file<>:"|?*.txt' }],
    [{ type: 'mkdir', path: 'work/file.' }],
    [{ type: 'mkdir', path: 'work/file ' }],
    [{ type: 'mkdir', path: 'work/\u0000.txt' }],
    [null],
  ])('rejects invalid plan actions', async (action) => {
    const invalidPlan = makePlan({ actions: [action] });
    await expect(parseSandboxAuditInput(JSON.stringify(invalidPlan)))
      .rejects.toMatchObject({ code: 'INVALID_PLAN_ACTION' });
  });

  it('uses a plan-specific error for a malformed CLI plan result', async () => {
    await expect(parseSandboxAuditInput(JSON.stringify({ command: 'plan', result: null })))
      .rejects.toMatchObject({ code: 'INVALID_PLAN' });
  });

  it('reports unavailable Web Crypto without claiming digest verification', async () => {
    vi.stubGlobal('crypto', undefined);
    await expect(parseSandboxAuditInput(cliPlanOutput))
      .rejects.toMatchObject({ code: 'DIGEST_UNAVAILABLE' });
  });
});

describe('SandboxAudit', () => {
  it('renders the read-only boundary and both CLI commands before import', () => {
    render(<SandboxAudit lang="zh" />);

    expect(screen.getByRole('heading', { name: '沙箱审计台' })).toBeInTheDocument();
    expect(screen.getByLabelText('Status / Plan JSON')).toHaveAttribute('maxlength', String(SANDBOX_AUDIT_MAX_INPUT_LENGTH));
    expect(screen.getByText(/接受 CLI status\/plan 输出或对应运行时对象/)).toBeInTheDocument();
    expect(screen.getByText('尚未导入记录')).toBeInTheDocument();
    expect(screen.getByText(/此页面不运行沙箱/)).toBeInTheDocument();
    expect(screen.getByText('node sandbox/cli.mjs status --root "<absolute-path>"')).toBeInTheDocument();
    expect(screen.getByText('node sandbox/cli.mjs plan --root "<absolute-path>" --file "<plan.json>"')).toBeInTheDocument();
    expect(screen.getByText(/不验证文件来源、当前沙箱状态、journal 校验和/)).toBeInTheDocument();
  });

  it('validates and displays CLI status without executing actions', async () => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliOutput } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));

    expect(await screen.findByRole('status')).toHaveTextContent('已显示 2 笔事务。');
    expect(screen.getByText('C:\\sandbox\\baseline')).toBeInTheDocument();
    expect(screen.getByText('CLI status 输出')).toBeInTheDocument();
    expect(screen.getByText('tx-001')).toBeInTheDocument();
    expect(screen.getByText('tx-002')).toBeInTheDocument();
    expect(screen.getByText('COMMITTED')).toBeInTheDocument();
    expect(screen.getByText('ROLLING_BACK')).toBeInTheDocument();
    expect(screen.getAllByText('work/output.txt')).toHaveLength(2);
    expect(screen.getByText('prepared')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run|return|reset|recover|执行/i })).not.toBeInTheDocument();
  });

  it('preserves repeated spaces in root and action paths', async () => {
    const user = userEvent.setup();
    const spacedStatus = {
      ...status,
      root: 'C:\\sandbox  root',
      transactions: [{
        ...status.transactions[0],
        actions: [{ type: 'create', path: 'work  /output  file.txt', stage: 'applied' }],
      }],
    };
    const { container } = render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), {
      target: { value: JSON.stringify(spacedStatus) },
    });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));

    expect(container.querySelector('.sandbox-root-block code').textContent).toBe('C:\\sandbox  root');
    expect(container.querySelector('.sandbox-action-main code').textContent).toBe('work  /output  file.txt');
  });

  it('shows a localized error for malformed JSON and can clear it', async () => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: '{' } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));
    expect(screen.getByRole('alert')).toHaveTextContent('输入不是有效 JSON。');

    await user.click(screen.getByRole('button', { name: '清除' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Status / Plan JSON')).toHaveValue('');
    expect(screen.getByText('尚未导入记录')).toBeInTheDocument();
  });

  it('switches status audit copy and stage labels to English', async () => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="en" />);

    expect(screen.getByRole('heading', { name: 'Sandbox Audit' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliOutput } });
    await user.click(screen.getByRole('button', { name: 'Validate and display' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Displayed 2 transactions.');
    expect(screen.getByText('Import is not verification')).toBeInTheDocument();
    expect(screen.getAllByText('Action stage')).toHaveLength(3);
    expect(screen.getAllByText('Rollback stage')).toHaveLength(3);
  });

  it('validates and displays a CLI plan without adding execution controls', async () => {
    const user = userEvent.setup();
    const { container } = render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliPlanOutput } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));

    expect(await screen.findByRole('status')).toHaveTextContent('已显示 4 个动作，计划 SHA-256 重算一致，summary 与动作一致。');
    expect(screen.getByText('CLI plan 输出')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '本地人工计划' })).toBeInTheDocument();
    expect(screen.getByText('local-manual')).toBeInTheDocument();
    expect(screen.getByText(plan.id)).toBeInTheDocument();
    expect(screen.getByText(plan.description)).toBeInTheDocument();
    expect(screen.getByText(plan.digest)).toBeInTheDocument();
    expect(screen.getByText(plan.statusSha256)).toBeInTheDocument();
    expect(screen.getByText(/计划 SHA-256 · 重算一致/)).toBeInTheDocument();
    expect(container.querySelectorAll('.sandbox-plan-action')).toHaveLength(4);
    expect(container.querySelector('.sandbox-plan-field pre code').textContent).toBe('approved\n');
    expect(screen.getByText(plan.actions[2].expectedSha256)).toBeInTheDocument();
    expect(screen.getByText(plan.actions[3].expectedSha256)).toBeInTheDocument();
    expect(screen.queryByText('RAC 状态链')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run|return|reset|recover|approve|execute|执行|批准/i })).not.toBeInTheDocument();
  });

  it('identifies raw runtime plans and can clear them', async () => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: JSON.stringify(plan) } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));
    expect(await screen.findByText('Runtime plan 对象')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '清除' }));
    expect(screen.getByLabelText('Status / Plan JSON')).toHaveValue('');
    expect(screen.getByText('尚未导入记录')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it.each([
    [
      { ...plan, description: 'tampered after digest' },
      '计划内容与 SHA-256 不一致。',
    ],
    [
      { ...plan, summary: { ...plan.summary, actionCount: 99 } },
      '计划 summary 与动作不一致。',
    ],
  ])('shows localized plan verification failures', async (invalidPlan, message) => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: JSON.stringify(invalidPlan) } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('heading', { name: '本地人工计划' })).not.toBeInTheDocument();
  });

  it('does not claim plan verification when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', undefined);
    const user = userEvent.setup();
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliPlanOutput } });
    await user.click(screen.getByRole('button', { name: '检查并显示' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('当前环境无法使用 Web Crypto，不能核对计划摘要。');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(/重算一致/)).not.toBeInTheDocument();
  });

  it('switches plan audit copy to English', async () => {
    const user = userEvent.setup();
    render(<SandboxAudit lang="en" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliPlanOutput } });
    await user.click(screen.getByRole('button', { name: 'Validate and display' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Displayed 4 actions; recomputed plan SHA-256 matches and summary matches the actions.');
    expect(screen.getByText('CLI plan output')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Local manual plan' })).toBeInTheDocument();
    expect(screen.getByText('Plan SHA-256 · Recomputed digest matches')).toBeInTheDocument();
    expect(screen.getByText('Status fingerprint at plan preparation')).toBeInTheDocument();
    expect(screen.getAllByText('Expected SHA-256')).toHaveLength(2);
  });

  it('ignores a pending digest result after the record is cleared', async () => {
    let resolveDigest;
    vi.stubGlobal('crypto', {
      subtle: {
        digest: vi.fn(() => new Promise((resolve) => {
          resolveDigest = resolve;
        })),
      },
    });
    render(<SandboxAudit lang="zh" />);

    fireEvent.change(screen.getByLabelText('Status / Plan JSON'), { target: { value: cliPlanOutput } });
    fireEvent.click(screen.getByRole('button', { name: '检查并显示' }));
    await waitFor(() => expect(resolveDigest).toBeTypeOf('function'));

    fireEvent.click(screen.getByRole('button', { name: '清除' }));
    const bytes = Uint8Array.from(plan.digest.match(/../g).map((byte) => Number.parseInt(byte, 16)));
    await act(async () => {
      resolveDigest(bytes.buffer);
      await Promise.resolve();
    });

    expect(screen.getByText('尚未导入记录')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '本地人工计划' })).not.toBeInTheDocument();
  });
});
