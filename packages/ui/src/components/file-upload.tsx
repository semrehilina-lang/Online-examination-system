'use client';

import { FileText, Upload, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import { Button } from './button';

export interface FileRule {
  /** File extensions without the dot, lower case, e.g. ["pdf", "png"]. */
  extensions: string[];
  /** MIME types the browser may report for those extensions. */
  mimeTypes: string[];
  /** Maximum size in bytes. */
  maxBytes: number;
  maxFiles?: number;
}

export interface FileRejection {
  file: File;
  reason: 'type' | 'size' | 'count';
  message: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)} MB`;
}

/**
 * Client-side check of type and size, for fast feedback only. The server re-checks every
 * upload by magic bytes, size and malware scan (SECURITY_ARCHITECTURE.md 9.7).
 */
export function validateFiles(
  files: File[],
  rule: FileRule,
  alreadySelected = 0,
): { accepted: File[]; rejected: FileRejection[] } {
  const accepted: File[] = [];
  const rejected: FileRejection[] = [];
  const maxFiles = rule.maxFiles ?? 1;
  for (const file of files) {
    const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
    const typeOk =
      rule.extensions.includes(extension) &&
      (file.type === '' || rule.mimeTypes.includes(file.type));
    if (!typeOk) {
      rejected.push({
        file,
        reason: 'type',
        message: `${file.name} is not an allowed file type. Allowed: ${rule.extensions.map((e) => e.toUpperCase()).join(', ')}.`,
      });
    } else if (file.size > rule.maxBytes) {
      rejected.push({
        file,
        reason: 'size',
        message: `${file.name} is ${formatBytes(file.size)}. The limit is ${formatBytes(rule.maxBytes)}.`,
      });
    } else if (alreadySelected + accepted.length >= maxFiles) {
      rejected.push({
        file,
        reason: 'count',
        message: `${file.name} was not added: at most ${maxFiles} file${maxFiles === 1 ? '' : 's'}.`,
      });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}

export interface FileUploadProps {
  id?: string;
  label: string;
  rule: FileRule;
  files: File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
  error?: string;
  className?: string;
}

/** Drag-and-drop or browse. Keyboard users use the Browse button; dropping is optional. */
export function FileUpload({
  id,
  label,
  rule,
  files,
  onFilesChange,
  disabled,
  error,
  className,
}: FileUploadProps) {
  const autoId = React.useId();
  const inputId = id ?? `upload-${autoId}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [rejections, setRejections] = React.useState<FileRejection[]>([]);

  const add = (incoming: File[]) => {
    const { accepted, rejected } = validateFiles(incoming, rule, files.length);
    setRejections(rejected);
    if (accepted.length > 0) onFilesChange([...files, ...accepted]);
  };

  const hint = `${rule.extensions.map((e) => e.toUpperCase()).join(', ')} up to ${formatBytes(rule.maxBytes)}${
    (rule.maxFiles ?? 1) > 1 ? `, at most ${rule.maxFiles} files` : ''
  }.`;
  const messages = [...rejections.map((r) => r.message), ...(error ? [error] : [])];

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <span className="text-sm font-medium text-foreground" id={`${inputId}-label`}>
        {label}
      </span>
      {/* Drop target is a pointer enhancement only; the Browse button is the keyboard path. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) add(Array.from(e.dataTransfer.files));
        }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-card border border-dashed border-input bg-surface px-6 py-8 text-center',
          dragging && 'border-primary bg-surface-sunken',
          disabled && 'opacity-55',
        )}
      >
        <Upload className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-foreground">Drag a file here, or</p>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          aria-describedby={[hintId, messages.length ? errorId : ''].filter(Boolean).join(' ')}
        >
          Browse files
        </Button>
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-labelledby={`${inputId}-label`}
          accept={[...rule.extensions.map((e) => `.${e}`), ...rule.mimeTypes].join(',')}
          multiple={(rule.maxFiles ?? 1) > 1}
          disabled={disabled}
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>
      {messages.length > 0 ? (
        <ul
          id={errorId}
          role="alert"
          className="flex flex-col gap-1 text-sm font-medium text-danger"
        >
          {messages.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : null}
      {files.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Selected files">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-control border border-border bg-surface px-3 py-2 text-sm"
            >
              <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${file.name}`}
                disabled={disabled}
                onClick={() => onFilesChange(files.filter((_, i) => i !== index))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
