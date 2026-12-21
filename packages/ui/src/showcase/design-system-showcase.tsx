'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, FilePlus2, Inbox, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { Button } from '../components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/card';
import {
  DataTable,
  type DataTableQueryState,
  initialTableState,
  queryLocalRows,
} from '../components/data-table';
import {
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../components/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/dropdown-menu';
import {
  ConnectionIndicator,
  ExamTimer,
  TextSizeControl,
  type TextSize,
} from '../components/exam-status';
import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  Notice,
  Skeleton,
  StatusBadge,
  Tag,
} from '../components/feedback';
import { FileUpload } from '../components/file-upload';
import {
  Checkbox,
  FormField,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  Switch,
  Textarea,
} from '../components/form-controls';
import { Stepper, useStepper } from '../components/stepper';
import { toast } from '../components/toast';
import { cn } from '../lib/cn';

/*
 * Reference page for the Classic design system. Every component is rendered once per theme.
 * The sample rows below are illustrative fixtures for this page only.
 */

const swatches = [
  ['background', 'bg-background'],
  ['surface', 'bg-surface'],
  ['surface-sunken', 'bg-surface-sunken'],
  ['sidebar', 'bg-sidebar'],
  ['foreground', 'bg-foreground'],
  ['muted-foreground', 'bg-muted-foreground'],
  ['border', 'bg-border'],
  ['input', 'bg-input'],
  ['primary', 'bg-primary'],
  ['primary-hover', 'bg-primary-hover'],
  ['danger', 'bg-danger'],
  ['success', 'bg-success'],
  ['warning', 'bg-warning'],
  ['info', 'bg-info'],
  ['chart-1', 'bg-chart-1'],
  ['chart-2', 'bg-chart-2'],
  ['chart-3', 'bg-chart-3'],
  ['chart-4', 'bg-chart-4'],
  ['chart-5', 'bg-chart-5'],
] as const;

interface SampleRow extends Record<string, unknown> {
  id: string;
  title: string;
  course: string;
  status: 'Draft' | 'Published' | 'Closed';
  candidates: number;
}

const sampleRows: SampleRow[] = [
  {
    id: '1',
    title: 'Mid-term Mathematics',
    course: 'Form 3 Mathematics',
    status: 'Published',
    candidates: 124,
  },
  { id: '2', title: 'Organic Chemistry Quiz', course: 'CHEM 210', status: 'Draft', candidates: 0 },
  {
    id: '3',
    title: 'History End of Term',
    course: 'Form 2 History',
    status: 'Closed',
    candidates: 96,
  },
  {
    id: '4',
    title: 'Linear Algebra Final',
    course: 'MATH 221',
    status: 'Published',
    candidates: 312,
  },
  {
    id: '5',
    title: 'English Composition',
    course: 'Form 4 English',
    status: 'Draft',
    candidates: 0,
  },
  {
    id: '6',
    title: 'Data Structures Midterm',
    course: 'CS 201',
    status: 'Closed',
    candidates: 188,
  },
  {
    id: '7',
    title: 'Biology Practical',
    course: 'Form 3 Biology',
    status: 'Published',
    candidates: 87,
  },
];

const statusTone = { Draft: 'pending', Published: 'success', Closed: 'neutral' } as const;

const columns: ColumnDef<SampleRow, unknown>[] = [
  { accessorKey: 'title', header: 'Exam', enableHiding: false },
  { accessorKey: 'course', header: 'Course' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge tone={statusTone[row.original.status]} label={row.original.status} />
    ),
  },
  {
    accessorKey: 'candidates',
    header: 'Candidates',
    cell: ({ row }) => <span className="tabular-nums">{row.original.candidates}</span>,
  },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg">{title}</h3>
      {children}
    </section>
  );
}

function TableDemo() {
  const [state, setState] = React.useState<DataTableQueryState>(initialTableState({ pageSize: 5 }));
  const [mode, setMode] = React.useState<'success' | 'pending' | 'error' | 'empty'>('success');
  const { data, total } = queryLocalRows(sampleRows, state, ['title', 'course']);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Table state">
        {(['success', 'pending', 'empty', 'error'] as const).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? 'secondary' : 'ghost'}
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {m === 'success'
              ? 'Data'
              : m === 'pending'
                ? 'Loading'
                : m === 'empty'
                  ? 'Empty'
                  : 'Error'}
          </Button>
        ))}
      </div>
      <DataTable
        label="Sample exams"
        columns={columns}
        data={mode === 'empty' ? [] : data}
        total={mode === 'empty' ? 0 : total}
        state={state}
        onStateChange={setState}
        status={mode === 'empty' ? 'success' : mode}
        errorMessage="The exams could not be loaded."
        requestId="req-sample-01"
        onRetry={() => setMode('success')}
        getRowId={(row) => row.id}
        filters={[
          {
            id: 'status',
            label: 'Status',
            options: [
              { value: 'Draft', label: 'Draft' },
              { value: 'Published', label: 'Published' },
              { value: 'Closed', label: 'Closed' },
            ],
          },
        ]}
        searchPlaceholder="Search exams"
        bulkActions={(ids, clear) => (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              toast.info(`${ids.length} selected`, 'Bulk actions act on the selected rows.');
              clear();
            }}
          >
            Export selected
          </Button>
        )}
        empty={{
          title: 'No exams yet',
          description: 'Create the first exam for this course to see it here.',
          action: (
            <Button size="sm">
              <Plus aria-hidden="true" />
              New exam
            </Button>
          ),
        }}
        pageSizeOptions={[5, 10, 25]}
      />
    </div>
  );
}

function ThemePanel({ theme }: { theme: 'light' | 'dark' }) {
  const label = theme === 'light' ? 'Light theme' : 'Dark theme';
  const headingId = React.useId();
  const stepper = useStepper(5, 1);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [files, setFiles] = React.useState<File[]>([]);
  const [textSize, setTextSize] = React.useState<TextSize>(18);
  const [agree, setAgree] = React.useState(true);

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        theme,
        'rounded-card border border-border bg-background p-4 text-foreground sm:p-6',
      )}
    >
      <h2 id={headingId} className="mb-6 text-2xl">
        {label}
      </h2>
      <div className="flex flex-col gap-10">
        <Section title="Colour tokens">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {swatches.map(([name, className]) => (
              <li key={name} className="flex items-center gap-2 text-sm">
                <span
                  className={cn('size-8 shrink-0 rounded-control border border-border', className)}
                />
                <span className="font-mono text-xs">--{name}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Typography">
          <div className="flex flex-col gap-2">
            <p className="font-display text-4xl font-semibold">Fraunces display, 600</p>
            <p className="text-base">Inter body text at 16 px with a line height of 1.5.</p>
            <p className="text-sm text-muted-foreground">Inter 14 px for dense admin tables.</p>
            <p className="font-mono text-sm">JetBrains Mono: K7Q2-M9XD · 4TZP-8WNE-R3HC</p>
            <p>
              Links look like{' '}
              <a href="#top" className="text-primary underline underline-offset-4">
                this
              </a>
              .
            </p>
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="link">Link</Button>
            <Button variant="danger">
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" variant="secondary" aria-label="Add">
              <Plus aria-hidden="true" />
            </Button>
          </div>
        </Section>

        <Section title="Form controls">
          <div className="grid gap-5 md:grid-cols-2">
            <FormField label="Exam title" required description="Students see this title.">
              {(control) => <Input {...control} defaultValue="Mid-term Mathematics" />}
            </FormField>
            <FormField
              label="Duration (minutes)"
              required
              error="Enter a duration between 1 and 600."
            >
              {(control) => <Input {...control} inputMode="numeric" defaultValue="0" />}
            </FormField>
            <FormField label="Instructions">
              {(control) => <Textarea {...control} rows={3} defaultValue="Answer all questions." />}
            </FormField>
            <FormField label="Closing policy">
              {(control) => (
                <Select
                  id={control.id}
                  aria-describedby={control['aria-describedby']}
                  defaultValue="hard"
                  options={[
                    { value: 'hard', label: 'Close at the window end' },
                    { value: 'grace', label: 'Allow the full duration' },
                  ]}
                />
              )}
            </FormField>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Question order</legend>
              <RadioGroup defaultValue="fixed" aria-label="Question order">
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="fixed" id={`${headingId}-fixed`} />
                  <Label htmlFor={`${headingId}-fixed`}>Fixed</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="shuffle" id={`${headingId}-shuffle`} />
                  <Label htmlFor={`${headingId}-shuffle`}>Shuffled per candidate</Label>
                </div>
              </RadioGroup>
            </fieldset>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${headingId}-agree`}
                  checked={agree}
                  onCheckedChange={(v) => setAgree(v === true)}
                />
                <Label htmlFor={`${headingId}-agree`}>Show results after grading</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch id={`${headingId}-switch`} defaultChecked />
                <Label htmlFor={`${headingId}-switch`}>Require full screen</Label>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Status badges and tags">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="neutral" label="Closed" />
            <StatusBadge tone="info" label="Scheduled" />
            <StatusBadge tone="success" label="Published" />
            <StatusBadge tone="warning" label="Needs grading" />
            <StatusBadge tone="danger" label="Failed" />
            <StatusBadge tone="pending" label="Draft" />
            <StatusBadge tone="blocked" label="Suspended" />
            <Tag>Form 3</Tag>
            <Tag>MATH 221</Tag>
          </div>
        </Section>

        <Section title="Notices">
          <div className="grid gap-3 md:grid-cols-2">
            <Notice tone="info" title="Scheduled">
              The exam opens on Monday at 09:00 (Africa/Nairobi).
            </Notice>
            <Notice tone="success" title="Published">
              Students can see the exam on their home page.
            </Notice>
            <Notice tone="warning" title="Check the window">
              The window closes before the duration ends.
            </Notice>
            <Notice tone="danger" title="Not saved">
              Two answers could not be saved. They will retry automatically.
            </Notice>
          </div>
        </Section>

        <Section title="Loading, empty and error states">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardContent className="pt-5">
                <LoadingRegion label="Loading exams">
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                  </div>
                </LoadingRegion>
              </CardContent>
            </Card>
            <EmptyState
              icon={Inbox}
              title="No question banks yet"
              description="Create a bank to start writing questions."
              action={
                <Button size="sm">
                  <FilePlus2 aria-hidden="true" />
                  New bank
                </Button>
              }
            />
            <ErrorState
              message="The results could not be loaded."
              requestId="req-sample-02"
              onRetry={() => toast.info('Retrying')}
            />
          </div>
        </Section>

        <Section title="Card">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle>Form 3 Mathematics</CardTitle>
              <CardDescription>Term 1 · 124 students</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">Two exams scheduled this week.</CardContent>
            <CardFooter>
              <Button size="sm" variant="secondary">
                <BookOpen aria-hidden="true" />
                Open course
              </Button>
            </CardFooter>
          </Card>
        </Section>

        <Section title="Stepper">
          <Stepper
            steps={[
              { id: 'details', label: 'Details' },
              { id: 'questions', label: 'Questions' },
              { id: 'schedule', label: 'Schedule' },
              { id: 'security', label: 'Security' },
              { id: 'review', label: 'Review & Publish' },
            ]}
            current={stepper.current}
            maxReachable={stepper.maxReachable}
            onStepSelect={stepper.goTo}
            aria-label={`Exam builder progress (${label})`}
          />
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={stepper.back} disabled={stepper.isFirst}>
              Back
            </Button>
            <Button size="sm" onClick={stepper.next} disabled={stepper.isLast}>
              Next
            </Button>
          </div>
        </Section>

        <Section title="Dialogs, menus and toasts">
          <div className="flex flex-wrap gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary">Open dialog</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Rename exam</DialogTitle>
                  <DialogDescription>The new title is shown to students.</DialogDescription>
                </DialogHeader>
                <FormField label="Title">
                  {(control) => <Input {...control} defaultValue="Mid-term" />}
                </FormField>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button onClick={() => toast.success('Exam renamed')}>Save</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button variant="danger" onClick={() => setConfirmOpen(true)}>
              <Trash2 aria-hidden="true" />
              Delete question bank
            </Button>
            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Delete “Algebra basics”?"
              description="The bank and its 42 draft questions are removed. Published exams keep their copies."
              confirmLabel="Delete bank"
              destructive
              confirmText="Algebra basics"
              onConfirm={() => {
                setConfirmOpen(false);
                toast.success('Question bank deleted');
              }}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary">Menu</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Exam</DropdownMenuLabel>
                <DropdownMenuItem>Duplicate</DropdownMenuItem>
                <DropdownMenuItem>Export results</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem>Archive</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              onClick={() => toast.success('Saved', 'All changes are stored.')}
            >
              Success toast
            </Button>
            <Button
              variant="ghost"
              onClick={() => toast.error('Not saved', 'Check your connection.')}
            >
              Error toast
            </Button>
          </div>
        </Section>

        <Section title="File upload">
          <FileUpload
            label="Import students (CSV)"
            rule={{
              extensions: ['.csv'],
              mimeTypes: ['text/csv'],
              maxBytes: 2 * 1024 * 1024,
              maxFiles: 1,
            }}
            files={files}
            onFilesChange={setFiles}
          />
        </Section>

        <Section title="Data table">
          <TableDemo />
        </Section>

        <Section title="Exam Player status">
          <div className="flex flex-wrap items-center gap-6 rounded-card border border-border bg-surface p-4">
            <ExamTimer remainingMs={42 * 60_000 + 10_000} />
            <ExamTimer remainingMs={4 * 60_000 + 30_000} />
            <ExamTimer remainingMs={45_000} />
            <ConnectionIndicator connection="online" save="saved" />
            <ConnectionIndicator connection="online" save="saving" pendingCount={1} />
            <ConnectionIndicator connection="offline" save="unsaved" pendingCount={3} />
            <TextSizeControl value={textSize} onChange={setTextSize} />
          </div>
        </Section>
      </div>
    </section>
  );
}

/** Every component in both themes, side by side on wide screens and stacked otherwise. */
export function DesignSystemShowcase() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl">Design system</h1>
        <p className="max-w-prose text-muted-foreground">
          The Classic components in the light and dark themes. Dialogs, menus and toasts open in the
          page theme, which the theme switcher sets.
        </p>
      </div>
      <div className="grid gap-6 min-[1800px]:grid-cols-2">
        <ThemePanel theme="light" />
        <ThemePanel theme="dark" />
      </div>
    </div>
  );
}
