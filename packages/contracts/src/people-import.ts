import { z } from 'zod';
import { SignInCode } from './people.js';

export const IMPORT_LIMITS = {
  bytes: 5 * 1024 * 1024,
  /** People one file may hold; the line that names the columns is not counted. */
  lines: 20_000,
  /** Lines a check answers with, besides those it refuses: they are all there. */
  rowsShown: 500,
  /** People named as having a step left on the sign-in server. */
  codesShown: 50,
} as const;

/** The file is sent as it is, as the request's body. */
export const IMPORT_MEDIA_TYPE = 'text/csv';

/** Why a file cannot be read at all: the `path` of the error's detail. */
export const IMPORT_FILE_PROBLEMS = [
  'file.empty',
  'file.encoding',
  'file.columns',
  'file.quotes',
  'file.lines',
] as const;
export type ImportFileProblem = (typeof IMPORT_FILE_PROBLEMS)[number];

/** `existing`: someone with this email is here already. An import never changes them. */
export const IMPORT_OUTCOMES = ['new', 'existing', 'refused'] as const;
export const ImportOutcome = z.enum(IMPORT_OUTCOMES);
export type ImportOutcome = z.infer<typeof ImportOutcome>;

export const IMPORT_REASONS = [
  /** More cells than the first line names, as when a comma in a name is not in quotes. */
  'extra_cells',
  'no_email',
  'invalid_email',
  /** The same email is on an earlier line. */
  'duplicate',
  'invalid_name',
  'unknown_role',
  /** The caller may not give this role, or it is never given by a file. */
  'role_not_allowed',
  'unknown_team',
  /** Several teams have the name. Written with the one above, "Sales > North", it can be told. */
  'ambiguous_team',
] as const;
export const ImportReason = z.enum(IMPORT_REASONS);
export type ImportReason = z.infer<typeof ImportReason>;

/** One person of the file. Every cell is text as it was typed, whatever character it starts with. */
export const ImportRow = z.object({
  /** The line of the file it starts on; the first line is 1. */
  line: z.number().int().min(1),
  email: z.string(),
  displayName: z.string(),
  team: z.string(),
  role: z.string(),
  outcome: ImportOutcome,
  /** Set for `refused` only. */
  reason: ImportReason.optional(),
});
export type ImportRow = z.infer<typeof ImportRow>;

export const ImportCheckResponse = z.object({
  counts: z.object({
    new: z.number().int().min(0),
    existing: z.number().int().min(0),
    refused: z.number().int().min(0),
  }),
  /** `windows-1252` is a guess: names with letters outside Western Europe may read wrongly. */
  encoding: z.enum(['utf-8', 'utf-16', 'windows-1252']),
  /** Columns of the file that are not used, as it names them. */
  ignoredColumns: z.array(z.string()),
  /** Every refused line first, then the first of the others, each in the order of the file. */
  rows: z.array(ImportRow),
  /** Lines that are new or existing and not in `rows`. */
  rowsLeftOut: z.number().int().min(0),
});
export type ImportCheckResponse = z.infer<typeof ImportCheckResponse>;

export const ImportQuery = z.object({
  /** Leaves out the refused lines. Without it, one of them means nobody is imported. */
  skipRefused: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});
export type ImportQuery = z.infer<typeof ImportQuery>;

/** Someone a person still has to look at on the sign-in server before their role works. */
export const ImportCodeLeft = z.object({
  id: z.guid(),
  email: z.string(),
  displayName: z.string().nullable(),
  state: SignInCode.shape.state.extract(['check_device', 'unconfirmed']),
});
export type ImportCodeLeft = z.infer<typeof ImportCodeLeft>;

/** How the sign-in server stands with the people an import gave a role that needs a code. */
export const ImportSignInCode = z.object({
  /** The sign-in server's own role, as whoever finishes by hand looks for it. */
  serverRole: z.string(),
  /** How many people it now asks for a code. */
  asked: z.number().int().min(0),
  /** How many have no account yet. The invite that makes it also turns the code on. */
  noAccount: z.number().int().min(0),
  /** Those with something left to do by hand, `check_device` first. */
  people: z.array(ImportCodeLeft),
  /** How many more there are than `people` holds. */
  more: z.number().int().min(0),
});
export type ImportSignInCode = z.infer<typeof ImportSignInCode>;

/** What was true at the moment of the import, which can differ from an earlier check. */
export const ImportResponse = z.object({
  added: z.number().int().min(0),
  existing: z.number().int().min(0),
  /** Refused lines that were left out. */
  skipped: z.number().int().min(0),
  /**
   * Left out when the install does not manage its sign-in accounts, or asks admins for no one-time
   * code: then nothing was done. It is told this once: a later check of the file does not know it.
   */
  signInCode: ImportSignInCode.optional(),
});
export type ImportResponse = z.infer<typeof ImportResponse>;
