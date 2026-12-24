import type { Receipt } from '../types';

/** fix: the records are wrong or incomplete. check: probably wrong, someone has to look. watch: worth knowing. */
export type Severity = 'fix' | 'check' | 'watch';
export type IssueArea = 'receipts' | 'allocations' | 'requirements';

/** Values the hub can put into the receipt form. Nothing is saved until the person presses Save. */
export type ReceiptPatch = Partial<Pick<Receipt, 'date' | 'careOf' | 'mode' | 'materials'>>;

export interface Finding {
  /** Stays the same while the problem is the same, so "Not a problem" is remembered; changes when the data does. */
  key: string;
  title: string;
  detail: string;
  /** The likely correction, in words. */
  suggestion?: string;
  serialNo?: number;
  patch?: ReceiptPatch;
  allocationId?: string;
  /** With allocationId: the receipt this allocation probably arrived on. */
  link?: { serialNo: number; receiptNo: string };
}

export interface Issue {
  id: string;
  severity: Severity;
  area: IssueArea;
  title: string;
  /** Why it matters, or how it was worked out. */
  why: string;
  findings: Finding[];
}

export const issue = (id: string, severity: Severity, area: IssueArea, title: string, why: string, findings: Finding[]): Issue[] =>
  findings.length ? [{ id, severity, area, title, why, findings }] : [];
