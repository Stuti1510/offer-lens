import { z } from 'zod';
import { HttpError } from './errors.js';

export const STATUSES = ['saved', 'applied', 'interview', 'offer'];
export const WORK_MODES = ['remote', 'hybrid', 'onsite', 'unclear'];
export const PAY_TYPES = ['fixed', 'incentive', 'mixed', 'unpaid', 'unclear'];
export const FIELDS = ['company', 'role', 'location', 'workMode', 'duration', 'deadline', 'pay', 'skills'];
export const TOPICS = ['pay', 'deadline', 'duration', 'hours', 'location', 'skills', 'fee', 'bond', 'conversion', 'other'];
export const MAX_POSTING = 20_000;

const text = (max) => z.string().trim().max(max);
const date = z.iso.date();

export const credentials = z.object({
  email: z.email('Enter a valid email address.').trim().toLowerCase().max(254),
  password: z.string().min(10, 'Use at least 10 characters for the password.').max(200),
});

// Null bytes are valid in JSON but Postgres text columns reject them.
export const postingText = z
  .string()
  .max(MAX_POSTING, `Paste at most ${MAX_POSTING.toLocaleString('en')} characters.`)
  .refine((s) => s.trim().length >= 40, 'Paste the full posting. This is too short to read.')
  .refine((s) => !s.includes('\0'), 'The posting contains characters that cannot be saved.');

const question = z.object({
  topic: z.enum(TOPICS),
  level: z.enum(['ask', 'warning']),
  question: text(400).min(1),
  reason: text(400),
  answer: text(1000).default(''),
});

export const details = z.object({
  company: text(200),
  role: text(200),
  location: text(200),
  workMode: z.enum(WORK_MODES),
  duration: text(100),
  deadline: date.nullable(),
  payType: z.enum(PAY_TYPES),
  payText: text(300),
  skills: z.array(text(60).min(1)).max(40),
  questions: z.array(question).max(20),
});

export const newApplication = details.extend({
  text: postingText,
  readBy: z.enum(['claude', 'rules']),
  highlights: z
    .array(z.object({ field: z.enum(FIELDS), start: z.int().min(0), end: z.int().max(MAX_POSTING) }))
    .max(60),
}).refine((v) => v.highlights.every((h) => h.start < h.end && h.end <= v.text.length), 'A highlight is outside the posting.');

export const applicationPatch = details.partial().extend({ notes: text(10_000).optional() })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change.');

export const move = z.object({ status: z.enum(STATUSES), index: z.int().min(0).max(10_000) });
export const newReminder = z.object({ title: text(200).min(1, 'Say what to be reminded about.'), dueOn: date });
export const reminderPatch = z.object({ done: z.boolean() });

export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const where = issue.path.join('.');
  throw new HttpError(400, issue.code === 'custom' || !where ? issue.message : `${where}: ${issue.message}`);
}

const uuid = z.uuid();
export function parseId(value) {
  if (!uuid.safeParse(value).success) throw new HttpError(404, 'That item does not exist.');
  return value;
}
