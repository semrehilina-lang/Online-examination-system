'use client';

import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';

export interface StepperStep {
  id: string;
  label: string;
  description?: string;
  /** Steps with problems show a marker and a word, not colour alone. */
  hasError?: boolean;
}

export interface StepperProps {
  steps: StepperStep[];
  /** Index of the current step. */
  current: number;
  /** When set, completed steps (and the current one) can be selected to move back. */
  onStepSelect?: (index: number) => void;
  /** Steps after this index cannot be selected yet (default: current). */
  maxReachable?: number;
  className?: string;
  'aria-label'?: string;
}

/** Progress through a multi-step task, e.g. the exam builder (Details … Review & Publish). */
export function Stepper({
  steps,
  current,
  onStepSelect,
  maxReachable = current,
  className,
  'aria-label': ariaLabel = 'Progress',
}: StepperProps) {
  return (
    <nav aria-label={ariaLabel} className={className}>
      <ol className="flex flex-col gap-2 md:flex-row md:items-start md:gap-0">
        {steps.map((step, index) => {
          const state = index < current ? 'complete' : index === current ? 'current' : 'upcoming';
          const selectable =
            onStepSelect !== undefined && index <= maxReachable && index !== current;
          const marker = (
            <span
              className={cn(
                'inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                state === 'complete' && 'border-primary bg-primary text-primary-foreground',
                state === 'current' && 'border-primary bg-surface text-primary',
                state === 'upcoming' && 'border-input bg-surface text-muted-foreground',
                step.hasError && 'border-danger text-danger',
              )}
              aria-hidden="true"
            >
              {state === 'complete' && !step.hasError ? <Check className="size-4" /> : index + 1}
            </span>
          );
          const text = (
            <span className="flex flex-col text-left">
              <span
                className={cn(
                  'text-sm font-medium',
                  state === 'upcoming' && 'text-muted-foreground',
                )}
              >
                {step.label}
              </span>
              {step.description ? (
                <span className="text-xs text-muted-foreground">{step.description}</span>
              ) : null}
              <span className="sr-only">
                {state === 'complete'
                  ? ', completed'
                  : state === 'current'
                    ? ', current step'
                    : ', not started'}
                {step.hasError ? ', needs attention' : ''}
              </span>
              {step.hasError ? (
                <span className="text-xs font-medium text-danger">Needs attention</span>
              ) : null}
            </span>
          );
          return (
            <li
              key={step.id}
              className="flex flex-1 items-center gap-3 md:flex-col md:items-center md:gap-2 md:text-center"
              aria-current={state === 'current' ? 'step' : undefined}
            >
              {selectable ? (
                <button
                  type="button"
                  onClick={() => onStepSelect(index)}
                  className="flex items-center gap-3 rounded-control p-1 md:flex-col md:gap-2 hover:bg-surface-sunken"
                >
                  {marker}
                  {text}
                </button>
              ) : (
                <div className="flex items-center gap-3 p-1 md:flex-col md:gap-2">
                  {marker}
                  {text}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function useStepper(count: number, initial = 0) {
  const [current, setCurrent] = React.useState(initial);
  const [maxReachable, setMaxReachable] = React.useState(initial);
  const goTo = React.useCallback(
    (index: number) => {
      const next = Math.max(0, Math.min(count - 1, index));
      setCurrent(next);
      setMaxReachable((m) => Math.max(m, next));
    },
    [count],
  );
  return {
    current,
    maxReachable,
    goTo,
    next: () => goTo(current + 1),
    back: () => goTo(current - 1),
    isFirst: current === 0,
    isLast: current === count - 1,
  };
}
