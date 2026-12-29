import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { releaseVersion, siteVersion } from '../src/lib/version';

describe('application shell', () => {
  it('shows the evidence boundary, real media, seven modules, and YAML versions', () => {
    const { container } = render(<App />);

    expect(screen.getByText('Concept Demo / 概念演示')).toBeInTheDocument();
    expect(screen.getByText(/未经独立验证 · 未连接真实 Agent/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '查看 README 边界说明' })).toHaveAttribute(
      'href',
      './README.md#current-implementation-and-evidence-boundaries',
    );
    expect(screen.getByRole('navigation', { name: '六个概念演示 + 沙箱审计' }).querySelectorAll('button')).toHaveLength(7);
    expect(screen.getByRole('heading', { name: /基于基线的可逆智能体/ })).toBeInTheDocument();
    expect(container.querySelector('video')).toHaveAttribute(
      'src',
      './assets/baseline_50s_trailer.mp4',
    );
    expect(screen.getByText(`版本 ${releaseVersion} · 站点 ${siteVersion}`)).toBeInTheDocument();
  });

  it('opens the read-only status and plan audit from application navigation', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: '沙箱审计', exact: true }));

    expect(screen.getByRole('heading', { name: '沙箱审计台' })).toBeInTheDocument();
    expect(screen.getByLabelText('Status / Plan JSON')).toBeVisible();
    expect(screen.getByText('尚未导入记录')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run-plan|approve|执行|批准/i })).not.toBeInTheDocument();
  });

  it('switches navigation, content, controls, results, and document language', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'English EN' }));
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toContain('Concept Demo');
    expect(screen.getByText(/Not independently validated · Not connected to a live Agent/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Paper', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: /Reversible Agents on a Baseline/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '3D Topology', exact: true }));
    expect(screen.getByRole('heading', { name: /3D Topology Calculator/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    expect(screen.getByLabelText('Evolution speed')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Scale Ontology W0–W5', exact: true }));
    expect(screen.getByText(/Simulation output \(not empirical evidence\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sandbox Audit', exact: true })).toBeVisible();
    expect(screen.getByText(`Version ${releaseVersion} · Site ${siteVersion}`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '中文 CN' }));
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(screen.getByRole('heading', { name: '尺度本体 W0–W5 演示' })).toBeInTheDocument();
  });
});
