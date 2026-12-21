'use client';

import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner';

/** Toast region. Place once per app, inside the theme provider. */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      icons={{
        success: <CircleCheck className="size-4 text-success" aria-hidden="true" />,
        error: <CircleAlert className="size-4 text-danger" aria-hidden="true" />,
        warning: <TriangleAlert className="size-4 text-warning" aria-hidden="true" />,
        info: <Info className="size-4 text-info" aria-hidden="true" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'rounded-card border border-border bg-surface text-foreground shadow-popover font-sans text-sm',
          description: 'text-muted-foreground',
          actionButton: 'bg-primary text-primary-foreground',
          closeButton: 'border-border bg-surface text-foreground',
        },
      }}
    />
  );
}

/** Feedback after user actions. Messages are plain sentences; colour is never the only signal. */
export const toast = {
  success: (message: string, description?: string) => sonnerToast.success(message, { description }),
  error: (message: string, description?: string) => sonnerToast.error(message, { description }),
  warning: (message: string, description?: string) => sonnerToast.warning(message, { description }),
  info: (message: string, description?: string) => sonnerToast.info(message, { description }),
};
