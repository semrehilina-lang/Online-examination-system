import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { StartGuide } from './start-guide';

describe('StartGuide', () => {
  it('explains the three ways in without offering any form', () => {
    const { container } = render(<StartGuide />);
    expect(screen.getByRole('heading', { level: 1, name: 'Exam Player' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(container.querySelector('form, input')).toBeNull();
  });

  it('has no axe violations', async () => {
    const { container } = render(<StartGuide />);
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
