import { dashboardFormulasTSV } from '../../domain/dashboard';
import { copyText } from '../../lib/browser';
import { getState } from '../../state/store';

export function copyFormulas(): void {
  const tab = getState().config.sheetName || 'Receipts';
  void copyText(dashboardFormulasTSV(tab), 'Google Sheets Dashboard formulas copied! Paste in Dashboard!A1');
}
