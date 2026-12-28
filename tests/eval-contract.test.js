import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
const root = process.cwd();
describe('Issue #14 evaluation landing', () => {
  it('states one testable core claim and evidence grading', async () => {
    const r = await readFile(path.join(root, 'README.md'), 'utf8');
    for (const t of ['Core claim (testable)', 'Evidence grading', 'Independent experiment', 'does not represent method effectiveness']) expect(r).toContain(t);
  });
  it('separates Scale Ontology from Governance Hierarchy on homepage content', async () => {
    const c = await readFile(path.join(root, 'src/content.js'), 'utf8');
    expect(c).toContain('Scale Ontology W0–W5');
    expect(c).toContain('governanceHierarchy');
    expect(c).not.toContain('跨尺度治理');
  });
  it('provides external review entry with references marked unverified', async () => {
    const v = await readFile(path.join(root, 'REVIEW.md'), 'utf8');
    for (const t of ['External Review Entry', 'Known limitations', '待核验', 'REPLICATION.md']) expect(v).toContain(t);
  });
});
