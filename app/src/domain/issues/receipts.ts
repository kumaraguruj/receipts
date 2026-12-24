import { CAREOFF_CATALOG, RECEIPT_BOOKS, RECEIPTS_PER_BOOK } from '../catalog';
import { formatINR, isISODate, plural, toDisplayDate } from '../format';
import { getBookNumber, normalizeReceiptNo } from '../receipts';
import { catalogItemFor, formatMaterials } from '../requirements';
import type { CatalogItem, Material, Receipt } from '../types';
import { convertQty, isCancelled, notedItems, oneEditApart, receiptLabel, squash, toMaterial } from './text';
import { issue, type Finding, type Issue } from './types';

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const isKind = (r: Receipt) => r.mode === 'Annadhanam' || r.mode === 'Pooja Items';
const leafNo = (r: Receipt) => parseInt(r.receiptNo.replace(/\D/g, ''), 10);
const on = (r: Receipt, key: string, detail: string, more: Partial<Finding> = {}): Finding => ({
  key: `${r.serialNo}|${key}`,
  title: receiptLabel(r),
  detail,
  serialNo: r.serialNo,
  ...more,
});

function groupBy(list: readonly Receipt[], key: (r: Receipt) => string): Receipt[][] {
  const map = new Map<string, Receipt[]>();
  for (const r of list) {
    const k = key(r);
    if (k) map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.values()];
}

/** The rows of each receipt book in leaf order. */
function books(list: readonly Receipt[]): Map<number, Receipt[]> {
  const map = new Map<number, Receipt[]>();
  for (const r of list) {
    const book = getBookNumber(r.receiptNo);
    if (book) map.set(book, [...(map.get(book) ?? []), r]);
  }
  for (const rows of map.values()) rows.sort((a, b) => leafNo(a) - leafNo(b));
  return map;
}

function duplicateNumbers(all: readonly Receipt[]): Issue[] {
  const findings = groupBy(all, r => normalizeReceiptNo(r.receiptNo))
    .filter(g => g.length > 1)
    .flatMap(g =>
      g.map(r =>
        on(r, `no:${r.receiptNo}:${g.length}`, `${formatINR(r.amount)} on ${toDisplayDate(r.date)}. ${plural(g.length, 'row')} use this receipt number.`),
      ),
    );
  return issue(
    'dup-number',
    'fix',
    'receipts',
    'Same receipt number used twice',
    'Each leaf of a receipt book is one receipt, so one of these rows is wrong or entered twice.',
    findings,
  );
}

function badFields(list: readonly Receipt[], today: string): Issue[] {
  const lastNo = RECEIPT_BOOKS.length * RECEIPTS_PER_BOOK;
  const findings = list.flatMap(r => {
    const faults: string[] = [];
    if (!r.donorName) faults.push('no donor name');
    if (!r.receiptNo) faults.push('no receipt number');
    else if (getBookNumber(r.receiptNo) === null) faults.push(`receipt number is not between 1 and ${lastNo}`);
    if (r.phoneNo && !/^[6-9]\d{9}$/.test(r.phoneNo)) faults.push(`phone ${r.phoneNo} is not a 10-digit mobile number`);
    if (!isISODate(r.date)) faults.push(`date "${r.date}" cannot be read`);
    else if (r.date > today) faults.push(`dated ${toDisplayDate(r.date)}, which is in the future`);
    if (r.amount < 0) faults.push(`amount is ${formatINR(r.amount)}`);
    return faults.length ? [on(r, faults.join(), `${faults.join('; ')}.`)] : [];
  });
  return issue('bad-field', 'fix', 'receipts', 'Missing or impossible details', 'These rows cannot be right as they stand.', findings);
}

/** A note such as "pls check 521" left in any column. */
function openNotes(list: readonly Receipt[]): Issue[] {
  const findings = list.flatMap(r => {
    const notes = [r.donorName, r.careOf, r.address, r.reference].filter(v => /\b(check|verify|confirm|unclear)\b|\?/i.test(v));
    return notes.length ? [on(r, notes.join(), `Says "${[...new Set(notes)].join('", "')}".`)] : [];
  });
  return issue('open-note', 'fix', 'receipts', 'Notes to check that are still open', 'Someone left a reminder in the row instead of the real value.', findings);
}

function goodsNotItemised(list: readonly Receipt[], catalog: readonly CatalogItem[]): Issue[] {
  const listed = (r: Receipt) => new Set(r.materials.map(m => catalogItemFor(catalog, m)?.id));
  const findings = list.flatMap(r => {
    // On a paid receipt the note may describe what the money was for.
    if (r.amount > 0) return [];
    const noted = notedItems(r.reference, catalog);
    const have = listed(r);
    const missing = noted.filter(n => n.item && !have.has(n.item.id));
    if (r.materials.length > 0 ? missing.length === 0 : !isKind(r)) return [];
    const add = missing.map(toMaterial).filter(m => m !== null);
    const unclear = missing.filter(n => !toMaterial(n)).map(n => `"${n.text}" (kept in ${n.item!.unit})`);
    const unlisted = r.materials.length > 0 ? [] : noted.filter(n => !n.item).map(n => `"${n.text}"`);
    const suggestion = [
      add.length && `Add ${formatMaterials(add)}.`,
      unclear.length && `Work out the quantity for ${unclear.join(', ')}.`,
      unlisted.length && `${unlisted.join(', ')} ${unlisted.length > 1 ? 'have' : 'has'} no matching name in Requirements.`,
    ]
      .filter(Boolean)
      .join(' ');
    const detail =
      r.materials.length > 0
        ? `Lists ${formatMaterials(r.materials)}, but the note says "${r.reference}".`
        : r.reference
          ? `No materials listed. The note says "${r.reference}".`
          : 'No materials, no amount and no note.';
    return [
      on(r, `${r.reference}|${formatMaterials(r.materials)}`, detail, {
        suggestion: suggestion || undefined,
        patch: add.length ? { materials: [...r.materials, ...add] } : undefined,
      }),
    ];
  });
  return issue(
    'goods-missing',
    'fix',
    'receipts',
    'Donated goods missing from the materials list',
    'Only listed materials count as received, so Requirements still shows these goods as needed.',
    // Rows with a ready correction first.
    findings.sort((a, b) => Number(!!b.patch) - Number(!!a.patch)),
  );
}

function nothingRecorded(list: readonly Receipt[]): Issue[] {
  const findings = list
    .filter(r => !isKind(r) && r.amount === 0 && r.materials.length === 0)
    .map(r => on(r, 'empty', `${r.mode} receipt with no amount and no materials.`));
  return issue('no-amount', 'fix', 'receipts', 'Receipts with no amount', 'The collection total is short by whatever these donors gave.', findings);
}

function wrongMode(list: readonly Receipt[]): Issue[] {
  const findings = list.flatMap(r => {
    if (!isKind(r) && r.amount === 0 && r.materials.length > 0) {
      return [
        on(r, `mode:${r.mode}`, `${r.mode}, but no amount: only ${formatMaterials(r.materials)}.`, {
          suggestion: 'Change the mode to Annadhanam.',
          patch: { mode: 'Annadhanam' },
        }),
      ];
    }
    return isKind(r) && r.amount > 0
      ? [on(r, `mode:${r.mode}:${r.amount}`, `${r.mode} receipt with ${formatINR(r.amount)}. The amount is in no cash, online or cheque total.`)]
      : [];
  });
  return issue('mode', 'fix', 'receipts', 'Payment mode does not fit the receipt', 'The mode decides which total a receipt is counted in.', findings);
}

function oddMaterials(list: readonly Receipt[], catalog: readonly CatalogItem[]): Issue[] {
  const fault = (m: Material) => {
    const item = catalogItemFor(catalog, m);
    if (!item) return `"${m.name}" is not in the Requirements list`;
    if (!(m.qty > 0)) return `${m.name} has no quantity`;
    return convertQty(m.qty, m.unit, item.unit) === m.qty ? null : `${m.name} is in ${m.unit}, but Requirements counts it in ${item.unit}`;
  };
  const findings = list.flatMap(r => {
    const faults = r.materials.map(fault).filter(Boolean);
    return faults.length ? [on(r, faults.join(), `${faults.join('; ')}.`)] : [];
  });
  return issue(
    'odd-material',
    'fix',
    'receipts',
    'Materials that are not counted correctly',
    'The received quantity in Requirements is wrong for these items.',
    findings,
  );
}

/** Leaves are used in order, so a date that breaks the order between two agreeing neighbours is probably a typing slip. */
function dateOutOfOrder(byBook: Map<number, Receipt[]>): Issue[] {
  const findings = [...byBook.values()].flatMap(rows =>
    rows.slice(1, -1).flatMap((r, i) => {
      const [before, after] = [rows[i]!, rows[i + 2]!];
      if (![before, r, after].every(x => isISODate(x.date)) || before.date > after.date) return [];
      const off = r.date < before.date ? daysBetween(r.date, before.date) : daysBetween(after.date, r.date);
      if (off < 2) return [];
      const same = before.date === after.date;
      return [
        on(
          r,
          `${before.date}|${r.date}|${after.date}`,
          `Dated ${toDisplayDate(r.date)}, but No ${before.receiptNo} is ${toDisplayDate(before.date)} and No ${after.receiptNo} is ${toDisplayDate(after.date)}.`,
          {
            suggestion: same ? `Probably ${toDisplayDate(before.date)}.` : `Probably between ${toDisplayDate(before.date)} and ${toDisplayDate(after.date)}.`,
            patch: same ? { date: before.date } : undefined,
          },
        ),
      ];
    }),
  );
  return issue(
    'date-order',
    'check',
    'receipts',
    'Dates that break the order of the book',
    'The receipts just before and after agree with each other, so this date is the likely mistake.',
    findings,
  );
}

const SEASON_GAP_DAYS = 14;

/** Dates well before the day by which the season had clearly started. */
function beforeSeason(list: readonly Receipt[]): Issue[] {
  const dates = list
    .map(r => r.date)
    .filter(isISODate)
    .sort();
  if (dates.length < 40) return [];
  const start = dates[Math.floor(dates.length * 0.05)]!;
  const findings = list
    .filter(r => isISODate(r.date) && daysBetween(r.date, start) > SEASON_GAP_DAYS)
    .map(r => on(r, r.date, `Dated ${toDisplayDate(r.date)}, ${formatINR(r.amount)}.`));
  return issue(
    'before-season',
    'check',
    'receipts',
    'Dates long before the season',
    'Nearly all receipts are later. Early gifts are possible, but a wrong month or a payment from another purpose looks the same.',
    findings,
  );
}

function missingLeaves(byBook: Map<number, Receipt[]>): Issue[] {
  const findings = [...byBook].flatMap(([book, rows]) => {
    const used = new Set(rows.map(leafNo));
    const from = (book - 1) * RECEIPTS_PER_BOOK + 1;
    const last = Math.max(...used);
    const missing = Array.from({ length: last - from + 1 }, (_, i) => from + i).filter(n => !used.has(n));
    if (!missing.length) return [];
    return [
      {
        key: missing.join(),
        title: `Book ${book}: No ${missing.join(', ')}`,
        detail: `Later leaves, up to No ${last}, are entered.`,
        suggestion: `Look at ${missing.length > 1 ? 'these leaves' : 'this leaf'} in the paper book: enter the gift, or add a row marked "Cancelled".`,
      },
    ];
  });
  return issue('missing-leaf', 'check', 'receipts', 'Receipt numbers skipped', 'Money or goods may have been taken without being entered here.', findings);
}

function skippedBooks(byBook: Map<number, Receipt[]>): Issue[] {
  const last = Math.max(0, ...byBook.keys());
  const findings = RECEIPT_BOOKS.filter(b => b.bookNo < last && !byBook.has(b.bookNo)).map(b => ({
    key: String(b.bookNo),
    title: `Book ${b.bookNo} (${b.rangeLabel})`,
    detail: `Nothing entered, although Book ${last} is already in use.`,
    suggestion: 'Find out who has this book. It may hold receipts that were never entered.',
  }));
  return issue('skipped-book', 'check', 'receipts', 'Whole books with no entries', 'Later books are in use, so these may be out with a collector.', findings);
}

function doubleEntries(list: readonly Receipt[]): Issue[] {
  const what = (r: Receipt) => (r.amount > 0 ? formatINR(r.amount) : formatMaterials(r.materials));
  // Notes like "two entries totally 1000" already explain the pair.
  const explained = (g: Receipt[]) => g.some(r => /\b(both|entries)\b/i.test(r.reference));
  const findings = groupBy(list, r => (r.donorName && what(r) ? `${squash(r.donorName)}|${r.date}|${what(r)}` : ''))
    .filter(g => g.length > 1 && !explained(g))
    .flatMap(g =>
      g.map(r =>
        on(
          r,
          g.map(x => x.serialNo).join(),
          `${what(r)} on ${toDisplayDate(r.date)}, the same as No ${g
            .filter(x => x !== r)
            .map(x => x.receiptNo)
            .join(', ')}.`,
        ),
      ),
    );
  return issue(
    'double-entry',
    'check',
    'receipts',
    'Possible double entries',
    'Same donor name, same day and same gift. They may also be two people with one name.',
    findings,
  );
}

function sharedPayment(list: readonly Receipt[]): Issue[] {
  const findings = groupBy(list, r => /(?<!\d)\d{10,}(?!\d)/.exec(r.reference)?.[0] ?? '')
    .filter(g => g.length > 1)
    .map(g => {
      const ref = /\d{10,}/.exec(g[0]!.reference)![0];
      return {
        key: `${ref}|${g.map(r => `${r.serialNo}:${r.amount}`).join()}`,
        title: `No ${g.map(r => r.receiptNo).join(', ')}`,
        detail: `All carry payment reference ${ref}. Together they add up to ${formatINR(g.reduce((t, r) => t + r.amount, 0))}.`,
        suggestion: 'Check that the bank shows one payment of that total. If it is smaller, the collection is overstated.',
        serialNo: g[0]!.serialNo,
      };
    });
  return issue(
    'shared-payment',
    'check',
    'receipts',
    'One payment on several receipts',
    'Fine when one person paid for a group; otherwise a payment is counted more than once.',
    findings,
  );
}

const COMMON_USES = 5;

function careoffSpelling(list: readonly Receipt[]): Issue[] {
  const uses = new Map<string, number>();
  for (const r of list) if (r.careOf) uses.set(r.careOf, (uses.get(r.careOf) ?? 0) + 1);
  const known = new Set(CAREOFF_CATALOG.map(squash));
  const names = [...uses].sort((a, b) => b[1] - a[1]);
  const likely = new Map<string, string>();
  for (const [name, count] of names) {
    const key = squash(name);
    const match = names.find(([other, n]) => {
      if (other === name || n < count || likely.has(other)) return false;
      const to = squash(other);
      // Equal apart from punctuation: the more used spelling wins, then the first one seen.
      if (to === key) return n > count || names.findIndex(x => x[0] === other) < names.findIndex(x => x[0] === name);
      if (known.has(key) || !oneEditApart(key, to)) return false;
      // Short codes such as KSR and KSV differ by one letter on purpose, so ask for much stronger evidence.
      return key.length >= 5 ? n > count : key.length >= 3 && count === 1 && n >= COMMON_USES;
    });
    if (match) likely.set(name, match[0]);
  }
  const findings = list.flatMap(r => {
    const to = likely.get(r.careOf);
    return to
      ? [
          on(r, `${r.careOf}>${to}`, `Careoff is "${r.careOf}". "${to}" is on ${plural(uses.get(to)!, 'receipt')}.`, {
            suggestion: `Probably "${to}".`,
            patch: { careOf: to },
          }),
        ]
      : [];
  });
  return issue('careoff-spelling', 'check', 'receipts', 'Careoff names spelled two ways', 'The dashboard counts each spelling as a separate person.', findings);
}

const NEAR_LEAVES = 3;

function careoffBlank(list: readonly Receipt[], byBook: Map<number, Receipt[]>): Issue[] {
  const guess = (r: Receipt): string => {
    const rows = byBook.get(getBookNumber(r.receiptNo) ?? 0) ?? [];
    const at = rows.indexOf(r);
    const near = (x: Receipt | undefined) => (x && Math.abs(leafNo(x) - leafNo(r)) <= NEAR_LEAVES ? x.careOf : '');
    const before = near(rows.slice(0, Math.max(at, 0)).findLast(x => x.careOf));
    return before && before === near(rows.slice(at + 1).find(x => x.careOf)) ? before : '';
  };
  const blank = list.filter(r => !r.careOf);
  const total = blank.reduce((t, r) => t + r.amount, 0);
  const findings = blank
    .map(r => {
      const to = guess(r);
      return on(r, `blank>${to}`, `${toDisplayDate(r.date)}, ${r.amount > 0 ? formatINR(r.amount) : formatMaterials(r.materials) || 'no amount'}.`, {
        suggestion: to ? `Perhaps "${to}", as on the receipts just before and after.` : undefined,
        patch: to ? { careOf: to } : undefined,
      });
    })
    .sort((a, b) => Number(!!b.patch) - Number(!!a.patch));
  return issue(
    'careoff-blank',
    'watch',
    'receipts',
    'Receipts without a careoff',
    `${formatINR(total)} is shown as "Direct / Unassigned" on the dashboard. That is right for gifts given directly.`,
    findings,
  );
}

export function receiptIssues(all: readonly Receipt[], catalog: readonly CatalogItem[], today: string): Issue[] {
  const list = all.filter(r => !isCancelled(r));
  return [
    ...duplicateNumbers(all),
    ...badFields(list, today),
    ...openNotes(list),
    ...goodsNotItemised(list, catalog),
    ...nothingRecorded(list),
    ...wrongMode(list),
    ...oddMaterials(list, catalog),
    ...missingLeaves(books(all)),
    ...skippedBooks(books(all)),
    ...dateOutOfOrder(books(list)),
    ...beforeSeason(list),
    ...doubleEntries(list),
    ...sharedPayment(list),
    ...careoffSpelling(list),
    ...careoffBlank(list, books(list)),
  ];
}
