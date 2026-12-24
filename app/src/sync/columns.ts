/** Which sheet column holds each field. The sheet's header row decides; this is the fallback order. */
export const DEFAULT_COLUMNS = {
  serialNo: 0,
  receiptNo: 1,
  date: 2,
  donorName: 3,
  careOf: 4,
  address: 5,
  reference: 6,
  phoneNo: 7,
  mode: 8,
  amount: 9,
  materials: 10,
  runningValue: 11,
};

export type ColumnMap = typeof DEFAULT_COLUMNS;

// Order matters: the first rule that matches a header wins.
const RULES: readonly [keyof ColumnMap, (h: string) => boolean][] = [
  ['serialNo', h => h.includes('serial') || h === 's.no' || h === 'sno' || h === '#'],
  ['receiptNo', h => h.includes('receipt') || h === 'rcpt' || h.includes('rcpt no')],
  ['date', h => h.includes('date')],
  ['donorName', h => h.includes('donor') || h === 'name'],
  ['careOf', h => h.includes('care') || h.includes('c/o')],
  ['address', h => h.includes('address') || h.includes('place') || h.includes('city')],
  ['reference', h => h.includes('ref') || h.includes('remark') || h.includes('upi')],
  ['phoneNo', h => h.includes('phone') || h.includes('mobile') || h.includes('contact')],
  ['mode', h => h === 'mode' || h.includes('payment')],
  ['amount', h => h.includes('amount') || h === 'amt'],
  ['materials', h => h.includes('material') || h.includes('item')],
  ['runningValue', h => h.includes('running') || h.includes('balance') || h === 'bal'],
];

export function detectColumns(header: readonly unknown[], base: ColumnMap = DEFAULT_COLUMNS): ColumnMap {
  const map = { ...base };
  header.forEach((raw, idx) => {
    const h = String(raw || '')
      .trim()
      .toLowerCase();
    const rule = h && RULES.find(([, matches]) => matches(h));
    if (rule) map[rule[0]] = idx;
  });
  return map;
}
