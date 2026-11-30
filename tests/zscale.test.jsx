import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ZScale } from '../src/components/ZScale';

describe('Z Scale interactions', () => {
  it('keeps ten default answers, submits, grades, and tracks Collected in memory', async () => {
    const user = userEvent.setup();
    render(<ZScale lang="zh" notify={vi.fn()} />);

    expect(screen.getAllByRole('group')).toHaveLength(10);
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(10);
    expect(screen.queryByText('自评结果（非实证）')).not.toBeInTheDocument();

    const firstQuestion = screen.getByRole('group', { name: /Q1\./ });
    await user.click(within(firstQuestion).getByRole('button', { name: '5', exact: true }));
    await user.click(screen.getByRole('button', { name: '提交测评 · 计算 Z Scale' }));

    expect(screen.getByText('自评结果（非实证）')).toBeInTheDocument();
    expect(document.querySelector('.result-value')).toHaveTextContent('32 / 50 · 3.20');
    expect(screen.getByText('中基线 · 可提升（自评分级）')).toBeInTheDocument();
    expect(document.querySelector('.sample-count')).toHaveTextContent('已收集样本: 1');

    await user.click(screen.getByRole('button', { name: '提交测评 · 计算 Z Scale' }));
    expect(document.querySelector('.sample-count')).toHaveTextContent('已收集样本: 2');

    await user.click(within(firstQuestion).getByRole('button', { name: '1', exact: true }));
    expect(screen.queryByText('自评结果（非实证）')).not.toBeInTheDocument();
    expect(document.querySelector('.sample-count')).toHaveTextContent('已收集样本: 2');
  });

  it('exports CSV, JSON, and TXT through local Blob URLs', async () => {
    const user = userEvent.setup();
    const downloads = [];
    HTMLAnchorElement.prototype.click.mockImplementation(function captureDownload() {
      downloads.push(this.download);
    });
    render(<ZScale lang="en" notify={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await user.click(screen.getByRole('button', { name: 'Export JSON' }));
    await user.click(screen.getByRole('button', { name: 'Export Report' }));

    expect(downloads).toEqual(['zscale.csv', 'zscale.json', 'zscale-report.txt']);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(3);
    expect(URL.createObjectURL.mock.calls.map(([blob]) => blob.type)).toEqual([
      'text/csv;charset=utf-8',
      'application/json;charset=utf-8',
      'text/plain;charset=utf-8',
    ]);
    expect(screen.getByText('Collected:')).toBeInTheDocument();
  });
});
