import { z } from 'zod';
import { errorCodes } from './errors';

/** UUIDv7 identifiers as strings (SYSTEM_ARCHITECTURE.md section 12.1). IDs are not secrets. */
export const id = z.uuid();
export type Id = z.infer<typeof id>;

/** ISO 8601 timestamp in UTC with `Z`. The API never formats times in a local zone. */
export const utcTimestamp = z.iso.datetime({ offset: false });

/** Calendar date without time, `YYYY-MM-DD`. */
export const calendarDate = z.iso.date();

/** Scores and marks: decimal strings with two decimals, e.g. "7.50". */
export const decimalScore = z
  .string()
  .regex(/^\d{1,6}\.\d{2}$/, 'Must be a decimal with two places');

/** Institution URL selector (DATABASE_DESIGN.md 5.3): 3-40 chars of a-z, 0-9 and hyphen. */
export const institutionSlug = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, digits and hyphens');

export const ianaTimeZone = z.string().min(1).max(64);
export const locale = z.string().min(2).max(35);

/** RFC 9457 problem details (SYSTEM_ARCHITECTURE.md section 12.3). */
export const problemDetails = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.enum(errorCodes),
  detail: z.string().optional(),
  errors: z
    .array(
      z.object({
        path: z.array(z.union([z.string(), z.number()])),
        code: z.string(),
        message: z.string(),
      }),
    )
    .optional(),
  requestId: z.string(),
});
export type ProblemDetails = z.infer<typeof problemDetails>;

/** Page-based list query for management tables (section 12.2). */
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.string().optional(),
  q: z.string().max(200).optional(),
});
export type PageQuery = z.infer<typeof pageQuery>;

export function pageResponse<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().min(0),
  });
}

/** Cursor-based feeds (audit logs, events, notifications). */
export const cursorQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function cursorResponse<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    nextCursor: z.string().nullable(),
  });
}

/** Empty response body for 204 endpoints. */
export const noContent = z.undefined();
