import { render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { DesignSystemShowcase } from './design-system-showcase';

describe('DesignSystemShowcase', () => {
  it('renders every section once per theme', () => {
    render(<DesignSystemShowcase />);
    const light = screen.getByRole('region', { name: 'Light theme' });
    const dark = screen.getByRole('region', { name: 'Dark theme' });
    expect(light).toHaveClass('light');
    expect(dark).toHaveClass('dark');
    for (const panel of [light, dark]) {
      for (const title of [
        'Buttons',
        'Form controls',
        'Status badges and tags',
        'Loading, empty and error states',
        'Stepper',
        'Dialogs, menus and toasts',
        'File upload',
        'Data table',
        'Exam Player status',
      ]) {
        expect(within(panel).getByRole('heading', { name: title })).toBeInTheDocument();
      }
      expect(within(panel).getByRole('table', { name: 'Sample exams' })).toBeInTheDocument();
    }
  });

  it('has no axe violations (structure; contrast is checked in the browser)', async () => {
    const { container } = render(<DesignSystemShowcase />);
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`),
    ).toEqual([]);
  });
});
