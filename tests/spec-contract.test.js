import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('Issue #11 spec contract', () => {
  it('names Governance Hierarchy and Scale Ontology separately', async () => {
    const readme = await readFile(path.join(root, 'README.md'), 'utf8');
    expect(readme).toContain('Governance Hierarchy');
    expect(readme).toContain('Scale Ontology');
    expect(readme).toContain('frozen ontology language only');
    expect(readme).not.toContain('Cross-scale governance: six illustrative levels');
  });

  it('splits E0-E6 into three dimensions with judgement sentences', async () => {
    const readme = await readFile(path.join(root, 'README.md'), 'utf8');
    for (const term of ['流程状态', '证据质量', '最终结果', '贴了≠落地', '流程状态＝已合并 / 证据质量＝待核实 / 最终结果＝未通过']) {
      expect(readme).toContain(term);
    }
  });

  it('defines dual ledger, Recover Before Reset, and irreversible side effects', async () => {
    const readme = await readFile(path.join(root, 'README.md'), 'utf8');
    for (const term of ['状态账本', '事件账本', 'Recover Before Reset', 'Pre-reset checklist', '已发送', '已支付', '已撤销授权', '额度消耗']) {
      expect(readme).toContain(term);
    }
    expect(readme).not.toContain('，永不重置**');
  });

  it('pins mcp-server-fetch exactly in config, guide, and CI', async () => {
    const mcp = await readFile(path.join(root, '.mcp.json'), 'utf8');
    const guide = await readFile(path.join(root, 'mcp/MCP-GUIDE.md'), 'utf8');
    const ci = await readFile(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(mcp).toContain('"mcp-server-fetch@2026.12.25"');
    expect(mcp).not.toContain('"mcp-server-fetch"]');
    expect(guide).toContain('mcp-server-fetch@2026.12.25');
    expect(ci).toContain('mcp-server-fetch@2026.12.25');
  });
});
