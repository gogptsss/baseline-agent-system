import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Topology } from '../src/components/Topology';

function mockCanvas() {
  const context = {
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    ellipse: vi.fn(),
    fillText: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    closePath: vi.fn(),
  };
  HTMLCanvasElement.prototype.getContext.mockReturnValue(context);
  HTMLCanvasElement.prototype.toBlob.mockImplementation((callback) => {
    callback(new Blob(['png-frame'], { type: 'image/png' }));
  });
  return context;
}

describe('Topology canvas', () => {
  it('draws through refs and updates the loop UI no more than once per second', () => {
    mockCanvas();
    vi.spyOn(performance, 'now').mockReturnValue(0);
    let nextFrame;
    window.requestAnimationFrame.mockImplementation((callback) => {
      nextFrame = callback;
      return 1;
    });
    render(<Topology lang="zh" notify={vi.fn()} active />);

    expect(screen.getByRole('img', { name: /三维拓扑模拟画布/ })).toBeInTheDocument();
    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(1);

    for (let frame = 1; frame < 60; frame += 1) {
      act(() => nextFrame(frame * 16));
    }
    expect(document.querySelectorAll('.metric-strip dd')[1]).toHaveTextContent('0');

    act(() => nextFrame(1000));
    expect(document.querySelectorAll('.metric-strip dd')[1]).not.toHaveTextContent('0');
  });

  it('starts paused when reduced motion is requested', () => {
    mockCanvas();
    window.matchMedia.mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(<Topology lang="en" notify={vi.fn()} active />);

    expect(screen.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
    expect(screen.getByText('Animation paused')).toBeVisible();
    expect(screen.getByText(/Reduced motion is enabled/)).toBeVisible();
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
  });

  it('redraws a paused baseline when reset is pressed', async () => {
    const context = mockCanvas();
    window.matchMedia.mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const user = userEvent.setup();
    render(<Topology lang="en" notify={vi.fn()} active />);
    const drawsBeforeReset = context.fillRect.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Reset to Baseline' }));

    expect(context.fillRect.mock.calls.length).toBeGreaterThan(drawsBeforeReset);
    expect(screen.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  });

  it('resets baseline controls and exports one PNG frame', async () => {
    const user = userEvent.setup();
    mockCanvas();
    const notify = vi.fn();
    let downloadedName;
    HTMLAnchorElement.prototype.click.mockImplementation(function captureDownload() {
      downloadedName = this.download;
    });
    render(<Topology lang="zh" notify={notify} active />);

    fireEvent.change(screen.getByLabelText('ΔS(t) · 元认知偏移'), { target: { value: '0.8' } });
    fireEvent.change(screen.getByLabelText('升维高度'), { target: { value: '90' } });
    await user.click(screen.getByRole('button', { name: '归零重置' }));
    expect(screen.getByLabelText('ΔS(t) · 元认知偏移')).toHaveValue('0.1');
    expect(screen.getByLabelText('升维高度')).toHaveValue('10');

    await user.click(screen.getByRole('button', { name: '导出 PNG 帧' }));
    expect(downloadedName).toBe('topology-spiral.png');
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(notify).toHaveBeenCalledWith('已导出 PNG 单帧（不是动画）。');
  });
});
