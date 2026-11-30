import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RacController } from '../src/components/RacController';

describe('RAC controller interactions', () => {
  it('auto-suspends the overloaded default once, then completes N-1-0', async () => {
    const user = userEvent.setup();
    const notify = vi.fn();
    const { container } = render(
      <StrictMode>
        <RacController lang="zh" notify={notify} active />
      </StrictMode>,
    );

    await waitFor(() => {
      expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('SUSPENDED');
    });
    expect(screen.getByLabelText('需求 Demand')).toHaveValue('78');
    expect(screen.getByLabelText('容量 Capacity')).toHaveValue('62');
    expect(screen.getByText('-16')).toBeVisible();
    expect(screen.getAllByText(/系统就绪 · SG 监测中/)).toHaveLength(1);
    expect(screen.getByRole('log')).toHaveTextContent('SG < 0');

    const advance = screen.getByRole('button', { name: '推进 N-1-0 协议' });
    await user.click(advance);
    expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('RETURN');
    await user.click(advance);
    expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('RESET');
    await user.click(advance);
    expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('READY');
    expect(screen.getByLabelText('需求 Demand')).toHaveValue('45');
    expect(screen.getByLabelText('容量 Capacity')).toHaveValue('72');
    expect(screen.getByText('27')).toBeVisible();
    expect(screen.getByRole('log')).toHaveTextContent('协议完成');
    expect(notify).toHaveBeenLastCalledWith('READY');
  });

  it('waits until the module is visible before initializing and auto-suspending', async () => {
    const { container, rerender } = render(
      <RacController lang="zh" notify={vi.fn()} active={false} />,
    );

    expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('READY');
    expect(screen.queryByText(/系统就绪 · SG 监测中/)).not.toBeInTheDocument();

    rerender(<RacController lang="zh" notify={vi.fn()} active />);

    await waitFor(() => {
      expect(container.querySelector('.state-sequence .is-active')).toHaveTextContent('SUSPENDED');
    });
    expect(screen.getAllByText(/系统就绪 · SG 监测中/)).toHaveLength(1);
    expect(screen.getByRole('log')).toHaveTextContent('SG < 0');
  });

  it('translates the title, protocol explanations, and existing logs', () => {
    const { rerender } = render(<RacController lang="zh" notify={vi.fn()} active />);
    rerender(<RacController lang="en" notify={vi.fn()} active />);

    expect(screen.getByRole('heading', { name: /RAC Reversible Agent Controller/ })).toBeInTheDocument();
    expect(screen.getByText('System ready · SG monitoring')).toBeInTheDocument();
    expect(screen.getByText('Pause simulated action and protect the baseline.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Advance N-1-0' })).toBeVisible();
  });
});
