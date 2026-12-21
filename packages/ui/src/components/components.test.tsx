import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Building2, Users } from 'lucide-react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { filterNavigation, isNavItemActive, type NavItem } from '../navigation';
import { ConfirmDialog } from './dialog';
import { formatRemaining, timerTone } from './exam-status';
import { StatusBadge } from './feedback';
import { formatBytes, validateFiles } from './file-upload';
import { Stepper } from './stepper';

describe('ConfirmDialog', () => {
  function Harness({ onConfirm }: { onConfirm: () => void }) {
    const [open, setOpen] = React.useState(true);
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Suspend Greenfield Secondary School?"
        description="Members can no longer sign in. Attempts in progress run to their deadline."
        confirmLabel="Suspend institution"
        destructive
        confirmText="greenfield"
        onConfirm={onConfirm}
      />
    );
  }

  it('names the object and requires the typed confirmation before a destructive action', async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    expect(
      screen.getByRole('alertdialog', { name: 'Suspend Greenfield Secondary School?' }),
    ).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Suspend institution' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type "greenfield" to confirm'), 'greenfield');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('StatusBadge', () => {
  it('pairs colour with an icon and a word', () => {
    const { container } = render(<StatusBadge tone="danger" label="Suspended" />);
    expect(screen.getByText('Suspended')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Stepper', () => {
  const steps = ['Details', 'Questions', 'Schedule', 'Security', 'Review & Publish'].map(
    (label) => ({
      id: label,
      label,
    }),
  );

  it('marks the current step and lets the user go back to reached steps only', async () => {
    const onSelect = vi.fn();
    render(
      <Stepper
        steps={steps}
        current={2}
        maxReachable={2}
        onStepSelect={onSelect}
        aria-label="Exam builder"
      />,
    );
    const current = screen.getByText('Schedule').closest('li');
    expect(current).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: /Details/ }));
    expect(onSelect).toHaveBeenCalledWith(0);
    expect(screen.queryByRole('button', { name: /Security/ })).not.toBeInTheDocument();
  });
});

describe('validateFiles', () => {
  const rule = {
    extensions: ['pdf', 'png'],
    mimeTypes: ['application/pdf', 'image/png'],
    maxBytes: 1024 * 1024,
    maxFiles: 2,
  };
  const file = (name: string, size: number, type: string) =>
    new File([new Uint8Array(size)], name, { type });

  it('accepts allowed types within the size and count limits', () => {
    const { accepted, rejected } = validateFiles(
      [file('cert.pdf', 1000, 'application/pdf'), file('logo.png', 2000, 'image/png')],
      rule,
    );
    expect(accepted.map((f) => f.name)).toEqual(['cert.pdf', 'logo.png']);
    expect(rejected).toEqual([]);
  });

  it('rejects wrong types, oversize files and files over the count', () => {
    const { rejected } = validateFiles(
      [
        file('script.svg', 10, 'image/svg+xml'),
        file('renamed.pdf', 10, 'text/html'),
        file('big.pdf', 2 * 1024 * 1024, 'application/pdf'),
        file('a.pdf', 10, 'application/pdf'),
        file('b.pdf', 10, 'application/pdf'),
        file('c.pdf', 10, 'application/pdf'),
      ],
      rule,
    );
    expect(rejected.map((r) => [r.file.name, r.reason])).toEqual([
      ['script.svg', 'type'],
      ['renamed.pdf', 'type'],
      ['big.pdf', 'size'],
      ['c.pdf', 'count'],
    ]);
    expect(rejected[2]?.message).toBe('big.pdf is 2 MB. The limit is 1 MB.');
  });

  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});

describe('exam timer rules', () => {
  it('is neutral above 5 minutes, warning at 5 minutes, danger at 1 minute', () => {
    expect(timerTone(5 * 60_000 + 1)).toBe('neutral');
    expect(timerTone(5 * 60_000)).toBe('warning');
    expect(timerTone(60_001)).toBe('warning');
    expect(timerTone(60_000)).toBe('danger');
    expect(timerTone(0)).toBe('danger');
  });

  it('formats remaining time and never shows negative values', () => {
    expect(formatRemaining(3_723_000)).toBe('1:02:03');
    expect(formatRemaining(754_000)).toBe('12:34');
    expect(formatRemaining(59_500)).toBe('1:00');
    expect(formatRemaining(-5_000)).toBe('0:00');
  });
});

describe('navigation', () => {
  const items: NavItem<string>[] = [
    { key: 'home', label: 'Home', href: '/i/greenfield', icon: Building2, exact: true },
    {
      key: 'people',
      label: 'People',
      href: '/i/greenfield/people',
      icon: Users,
      requires: 'institution.users.manage',
    },
  ];

  it('keeps only the items the role may use', () => {
    expect(filterNavigation(items, () => false).map((i) => i.key)).toEqual(['home']);
    expect(
      filterNavigation(items, (r) => r === 'institution.users.manage').map((i) => i.key),
    ).toEqual(['home', 'people']);
  });

  it('computes the active section', () => {
    expect(isNavItemActive(items[0]!, '/i/greenfield')).toBe(true);
    expect(isNavItemActive(items[0]!, '/i/greenfield/people')).toBe(false);
    expect(isNavItemActive(items[1]!, '/i/greenfield/people/123')).toBe(true);
    expect(isNavItemActive(items[1]!, '/i/greenfield/peoples')).toBe(false);
  });
});
