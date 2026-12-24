/**
 * Browser tests of the built page against an in-memory Google Sheet.
 * Run `npm run build` first. CHROME_PATH overrides the browser. An argument runs only the
 * scenarios whose name contains it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { MockSheet } from './mock-sheet.mjs';

const PAGE = readFileSync(new URL('../dist/index.html', import.meta.url));
const server = createServer((_, res) => res.setHeader('content-type', 'text/html').end(PAGE)).listen(0);
const URL_BASE = `http://localhost:${server.address().port}/receipts/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });

const CONFIG = { spreadsheetId: 'TEST', sheetName: 'Receipts', clientId: 'client', autoSync: true, publicReadOnly: false };
const TABS = {
  Receipts: [
    // Column order of the real sheet, which differs from the app's default.
    ['Serial No', 'Receipt No', 'Date', 'Donor Name', 'Careoff', 'Address', 'Reference', 'Phone No', 'Mode', 'Amount', 'Materials', 'Running Value'],
    [1, '101', '17-11-2026', 'Alpha', '', '', '', '', 'Cash', 100, '', 100],
    [2, '102', '18-11-2026', 'Bravo', '', '', '', '', 'Online', 200, '', 300],
  ],
  Requirements: [
    ['No', 'Tamil', 'Required 2026', '', '', 'Item (English)', 'Unit', 'Also called', 'Received', 'Current requirement', 'Status'],
    ['1', 'மஞ்சள் பொடி', '3', '', '', 'Turmeric Powder', 'kg', 'Manjal Podi', '0', '3', 'Needed'],
    ['6', 'துவரம் பருப்பு', '50', '', '', 'Toor Dal', 'kg', '', '0', '50', 'Needed'],
  ],
};

const wait = ms => new Promise(r => setTimeout(r, ms));

const CLICK_TIMEOUT = 8000;

async function until(what, check, timeout = 9000) {
  const end = Date.now() + timeout;
  let last;
  do {
    try {
      last = await check();
      if (last) return last;
    } catch (err) {
      last = err;
    }
    await wait(60);
  } while (Date.now() < end);
  throw new Error(`Timed out waiting for: ${what} (last: ${last})`);
}

/** One browser with its own storage. */
async function device(sheet, { signedIn = true, config = CONFIG, local = {}, viewport = { width: 1280, height: 900 } } = {}) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(URL_BASE)) return route.continue();
    return url.startsWith('https://sheets.googleapis.com/') ? sheet.route(route) : route.abort();
  });
  await ctx.addInitScript(
    ([cfg, signed, seed]) => {
      if (localStorage.getItem('e2e')) return;
      localStorage.setItem('e2e', '1');
      if (cfg) localStorage.setItem('sass_gs_oauth_config_v1', JSON.stringify(cfg));
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
      if (signed) sessionStorage.setItem('sass_gs_session_token_v1', JSON.stringify({ token: 'tok', expiresAt: Date.now() + 3.6e6 }));
    },
    [config, signedIn, local],
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(CLICK_TIMEOUT);
  page.errors = [];
  page.toasts = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && page.errors.push(m.text()));
  await page.exposeFunction('e2eToast', t => page.toasts.push(t));
  await page.addInitScript(() =>
    document.addEventListener('DOMContentLoaded', () =>
      new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => n.classList?.contains('toast') && window.e2eToast(n.textContent)))).observe(
        document.body,
        { childList: true, subtree: true },
      ),
    ),
  );
  await page.goto(URL_BASE);
  page.tab = t => page.locator(`.nav-tab[data-tab="${t}"]:visible`).click();
  page.stored = key => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
  page.outbox = async () => (await page.stored('sass_gs_outbox_v1')) ?? [];
  page.receiptNos = async () => (await page.stored('sass_receipts_2026_v1')).map(r => r.receiptNo);
  page.sawToast = re => until(`toast ${re}, got ${JSON.stringify(page.toasts)}`, () => page.toasts.some(t => re.test(t)));
  page.add = async (no, donor, amount) => {
    await page.fill('#receipt-no', no);
    await page.fill('#donor-name', donor);
    await page.fill('#amount', String(amount));
    await page.click('#submit-btn');
  };
  page.signIn = async () => {
    await page.evaluate(() => sessionStorage.setItem('sass_gs_session_token_v1', JSON.stringify({ token: 'tok', expiresAt: Date.now() + 3.6e6 })));
    await page.reload();
  };
  return page;
}

const receiptNos = sheet => sheet.rows('Receipts').map(r => String(r[1]));
const synced = page => until('first read', async () => (await page.receiptNos()).includes('102'));

const scenarios = {
  'save, edit and delete reach the sheet and a second device': async sheet => {
    const [a, b] = [await device(sheet), await device(sheet)];
    await Promise.all([synced(a), synced(b)]);
    await a.add('103', 'Charlie', 300);
    await a.sawToast(/Saved Receipt #3 & synced/);
    assert.deepEqual(sheet.rows('Receipts')[2].slice(0, 5), [3, '103', sheet.rows('Receipts')[2][2], 'Charlie', '']);
    await until('B shows it', async () => (await b.receiptNos()).includes('103'));

    await b.locator('#register-feed-container [title="Edit Receipt"]').first().click();
    assert.equal(await b.inputValue('#donor-name'), 'Charlie');
    await b.fill('#amount', '350');
    await b.click('#submit-btn');
    await until('edit written', () => sheet.rows('Receipts')[2][9] === 350);
    assert.equal(sheet.rows('Receipts').length, 3);

    await a.locator('#register-feed-container [title="Delete Receipt"]').first().click();
    await a.click('#confirm-delete-btn');
    await until('row deleted', () => sheet.rows('Receipts').length === 2);
    await until('B drops it', async () => !(await b.receiptNos()).includes('103'));
    return [a, b];
  },

  'receipt saved while signed out survives sign-in': async sheet => {
    const a = await device(sheet, {
      signedIn: false,
      local: { sass_receipts_2026_v1: [{ serialNo: 1, receiptNo: '101', date: '2026-11-17', donorName: 'Alpha', mode: 'Cash', amount: 100, materials: [] }] },
    });
    await until('sign-in alert', () => a.isVisible('#conn-alert.is-signin'));
    await a.add('777', 'Signed Out', 500);
    await a.sawToast(/on this device only/);
    assert.match(await a.textContent('#conn-alert-text'), /1 change is waiting/);
    await a.signIn();
    await until('written', () => receiptNos(sheet).includes('777'));
    await until('all there', async () => (await a.receiptNos()).join() === '101,102,777');
    assert.deepEqual(receiptNos(sheet), ['101', '102', '777']);
    return [a];
  },

  'unsent changes left by the original app are sent': async sheet => {
    const rec = {
      serialNo: 3,
      receiptNo: '555',
      date: '2026-12-01',
      donorName: 'From Old App',
      careOf: '',
      address: '',
      reference: '',
      phoneNo: '',
      mode: 'Cash',
      amount: 50,
      materials: [],
    };
    const pledge = {
      id: 'AL-OLD',
      date: '2026-12-01',
      donorName: 'Old Pledge',
      careOf: '',
      phoneNo: '',
      materials: [{ itemId: 6, name: 'Toor Dal', qty: 5, unit: 'kg' }],
      status: 'Pledged',
      receiptNo: '',
      receiptSerial: null,
      notes: '',
      updatedAt: '',
    };
    // Written the way the original page writes them: no attempts or lastError.
    const a = await device(sheet, {
      local: {
        sass_receipts_2026_v1: [rec],
        sass_gs_outbox_v1: [
          { type: 'upsert', serialNo: 3, record: rec, isNew: true, ts: 1 },
          { type: 'delete', serialNo: 2, ts: 2 },
        ],
        sass_allocations_2026_v1: [pledge],
        sass_gs_alloc_outbox_v1: [{ type: 'upsert', id: 'AL-OLD', record: pledge, ts: 1 }],
      },
    });
    await until('receipt changes sent', () => receiptNos(sheet).join() === '101,555');
    await until('allocation sent', () => sheet.tabs.Allocations && sheet.rows('Allocations')[0]?.[0] === 'AL-OLD');
    assert.equal((await a.outbox()).length, 0);
    return [a];
  },

  'lost answer to an append does not create a second row': async sheet => {
    const a = await device(sheet);
    await synced(a);
    sheet.mode = 'drop-append';
    await a.add('103', 'Once', 10);
    await a.sawToast(/NOT written/);
    assert.equal((await a.outbox()).length, 1);
    sheet.mode = 'ok';
    // The app retries by itself, and must find the row that did arrive.
    await until('queue empty', async () => (await a.outbox()).length === 0, 20000);
    assert.equal(sheet.log.filter(l => l.startsWith('append')).length, 1);
    assert.deepEqual(receiptNos(sheet), ['101', '102', '103']);
    return [a];
  },

  'two devices saving at the same time keep both receipts': async sheet => {
    const [a, b] = [await device(sheet), await device(sheet)];
    await Promise.all([synced(a), synced(b)]);
    await b.context().setOffline(true);
    await until('B offline', () => b.isVisible('#conn-alert'));
    await b.add('202', 'From B', 2);
    await a.add('201', 'From A', 1);
    await until('A written', () => receiptNos(sheet).includes('201'));
    await b.context().setOffline(false);
    await until('B written', () => receiptNos(sheet).includes('202'));
    const serials = sheet.rows('Receipts').map(r => Number(r[0]));
    assert.equal(new Set(serials).size, serials.length, `serials ${serials}`);
    await until('both see both', async () => [...(await a.receiptNos()), ...(await b.receiptNos())].filter(n => n === '201' || n === '202').length === 4);
    return [a, b];
  },

  'alert follows the connection': async sheet => {
    const a = await device(sheet, { viewport: { width: 390, height: 844 } });
    await synced(a);
    assert.equal(await a.locator('#conn-alert').count(), 0);
    const title = () => a.textContent('#conn-alert-title');
    await a.context().setOffline(true);
    await until('offline alert', async () => (await title()) === 'No internet connection');
    assert.match(await a.textContent('#header-sheets-label'), /^Offline/);
    const [bar, nav] = [await a.locator('#conn-alert').boundingBox(), await a.locator('.mobile-nav').boundingBox()];
    assert.ok(Math.abs(bar.y + bar.height - nav.y) <= 1, 'bar sits on the phone menu');
    await a.click('#conn-alert [aria-label="Hide this alert"]');
    assert.equal(await a.locator('#conn-alert').count(), 0);
    await a.context().setOffline(false);
    await a.sawToast(/Back online/);

    sheet.mode = '403';
    await until('unreachable alert', async () => (await title()) === 'Google Sheet connection lost', 15000);
    assert.match(await a.textContent('#conn-alert-text'), /Google said: The caller does not have permission/);
    await a.click('#conn-alert-action');
    await a.sawToast(/Still not connected/);
    sheet.mode = 'ok';
    await a.click('#conn-alert-action');
    await a.sawToast(/Connected to the Google Sheet again/);

    sheet.mode = '401';
    await until('expired alert', async () => (await title()) === 'Google sign-in expired', 12000);
    assert.equal(await a.textContent('#conn-alert-action'), 'Sign in');
    return [a];
  },

  'a half-typed receipt survives Google sign-in': async sheet => {
    const a = await device(sheet, { signedIn: false });
    await a.fill('#receipt-no', '888');
    await a.fill('#donor-name', 'Typing');
    let target;
    await a.context().route('https://accounts.google.com/**', route => {
      target = new URL(route.request().url());
      const back = `${target.searchParams.get('redirect_uri')}#access_token=new&expires_in=3599&state=sass_gs_oauth`;
      return route.fulfill({ status: 302, headers: { location: back } });
    });
    await a.click('#conn-alert-action');
    await until('back and connected', async () => /^Connected/.test(await a.textContent('#header-sheets-label')));
    assert.equal(target.searchParams.get('redirect_uri'), URL_BASE);
    assert.equal(await a.inputValue('#receipt-no'), '888');
    assert.equal(await a.inputValue('#donor-name'), 'Typing');
    assert.equal(await a.evaluate(() => location.hash), '');
    return [a];
  },

  'typing is not disturbed by the 5-second read': async sheet => {
    const a = await device(sheet);
    await synced(a);
    await a.fill('#donor-name', 'Half typed');
    sheet.tabs.Receipts.push([3, '150', '01-12-2026', 'Elsewhere', '', '', '', '', 'Cash', 5, '', 305]);
    await until('new row read', async () => (await a.receiptNos()).includes('150'));
    assert.equal(await a.inputValue('#donor-name'), 'Half typed');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'donor-name');
    return [a];
  },

  'checks before saving': async sheet => {
    const a = await device(sheet);
    await synced(a);
    await a.click('#submit-btn');
    assert.equal(await a.textContent('#donor-name-error'), 'Please enter donor name.');
    await a.fill('#donor-name', 'X');
    await a.click('#submit-btn');
    assert.equal(await a.textContent('#receipt-no-error'), 'Please enter receipt number.');
    await a.fill('#receipt-no', '0101');
    assert.match(await a.textContent('#receipt-no-error'), /already used by #1 Alpha/);
    await a.click('#submit-btn');
    await a.sawToast(/Not saved: Receipt No 101 already exists/);
    await a.fill('#receipt-no', '110');
    await a.fill('#phone-no', '12345');
    await a.keyboard.press('Control+Enter');
    assert.equal(await a.textContent('#phone-no-error'), 'Enter a valid 10-digit mobile number.');
    assert.equal(sheet.rows('Receipts').length, 2);

    // On a phone the save button is far below the field that needs attention.
    await a.setViewportSize({ width: 390, height: 844 });
    await a.locator('#submit-btn').scrollIntoViewIfNeeded();
    await a.fill('#phone-no', '');
    await a.fill('#donor-name', '');
    await a.click('#submit-btn');
    await until('scrolled to the field', () =>
      a
        .locator('#donor-name')
        .evaluate(el => document.activeElement === el && el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight),
    );
    return [a];
  },

  'allocation is saved, converted and linked': async sheet => {
    const a = await device(sheet);
    await synced(a);
    await a.tab('allocations');
    await a.fill('#alloc-donor', 'Promise');
    await a.fill('#alloc-item-search', 'toor');
    await a.keyboard.press('Enter');
    await until('qty prefilled', async () => (await a.inputValue('#alloc-qty')) === '50');
    await a.fill('#alloc-qty', '20');
    await a.click('#alloc-submit-btn'); // not "added" yet: it still counts
    await until('row written', () => sheet.tabs.Allocations && sheet.rows('Allocations').length === 1);
    assert.equal(sheet.rows('Allocations')[0][5], 'Toor Dal - 20 kg');
    await a.getByRole('button', { name: 'Convert to receipt' }).click();
    assert.equal(await a.textContent('#form-heading'), 'Receipt from allocation');
    await a.getByRole('button', { name: 'Remove Toor Dal' }).click();
    await a.click('#material-dropdown-trigger');
    await a.keyboard.type('toor');
    await a.keyboard.press('Enter');
    await a.fill('#material-qty-input', '15');
    await a.click('#add-material-btn');
    await a.fill('#receipt-no', '300');
    await a.click('#submit-btn');
    await until('converted', () => sheet.rows('Allocations')[0][6] === 'Converted');
    const row = sheet.rows('Allocations')[0];
    assert.equal(row[7], '300');
    assert.match(row[9], /Received less: Toor Dal 15\/20 kg/);
    assert.equal(sheet.rows('Receipts')[2][10], 'Toor Dal - 15 kg');
    return [a];
  },

  'book: one click filters, double-click opens its receipts': async sheet => {
    const a = await device(sheet);
    await synced(a);
    await a.tab('dashboard');
    const book = a.locator('#dashboard-bookwise-tbody tr').nth(2);
    await book.click();
    await until('filtered', () => a.isVisible('#dash-active-filter-badge'));
    await a.click('#dash-reset-filter-btn');
    await wait(500); // so the next click does not pair with the first one
    await book.dblclick();
    assert.match(await a.textContent('#all-rcpt-filter-book .ms-label'), /^Book 03/);
    assert.equal((await a.textContent('#all-rcpt-count-badge')).trim(), '2 of 2 receipts');
    await a.tab('dashboard');
    await wait(600);
    assert.equal(await a.locator('#dash-active-filter-badge').count(), 0, 'dashboard stays unfiltered');
    // A slower double-click, after the filter was already applied.
    await book.click();
    await wait(400);
    await book.click();
    await until('opened', () => a.isVisible('#view-all-receipts'));
    await a.tab('dashboard');
    await wait(400);
    assert.equal(await a.locator('#dash-active-filter-badge').count(), 0);
    return [a];
  },

  'long lists are paged': async sheet => {
    const count = 128;
    sheet.tabs.Receipts.splice(1);
    for (let i = 1; i <= count; i++)
      sheet.tabs.Receipts.push([
        i,
        String(i).padStart(3, '0'),
        `${String(1 + (i % 23)).padStart(2, '0')}-12-2026`,
        `Donor ${i}`,
        '',
        '',
        '',
        '',
        'Cash',
        100,
        i % 4 ? '' : 'Toor Dal - 1 kg',
        '',
      ]);
    // 25 was the old default, saved by a device before 10 became the default.
    const a = await device(sheet, { viewport: { width: 390, height: 844 }, local: { sass_list_page_sizes_v1: { 'all-receipts': 25 } } });
    await until('first read', async () => (await a.receiptNos()).length === count);
    const go = (id, to) => a.click(`#pager-${id} [data-page="${to}"]`);
    const text = (id, part) => a.textContent(`#pager-${id} .pg-${part}`);
    const rows = a.locator('#view-all-receipts tbody tr');
    const first = async () => (await rows.first().locator('td').first().textContent()).trim();

    await a.tab('all-receipts');
    assert.deepEqual([await rows.count(), await first(), await text('all-receipts', 'range')], [10, '128', '1–10 of 128']);
    await go('all-receipts', 'next');
    assert.deepEqual([await first(), await text('all-receipts', 'now')], ['118', 'Page 2 of 13']);
    await go('all-receipts', 'last');
    assert.deepEqual([await rows.count(), await text('all-receipts', 'range')], [8, '121–128 of 128']);
    assert.match(await a.textContent('#view-all-receipts tfoot'), /128 rows.*12,800/s);
    assert.equal(await a.evaluate(() => document.activeElement.dataset.page), 'prev', 'focus stays in the pager');
    const top = (await rows.first().boundingBox()).y;
    const header = await a.locator('.app-header').boundingBox();
    assert.ok(top >= header.y + header.height - 1 && top < 844, `first row in view, at ${top}`);

    // A sheet read keeps the page, or moves to the last one left.
    sheet.tabs.Receipts.push([129, '129', '24-12-2026', 'Donor 129', '', '', '', '', 'Cash', 100, '', '']);
    await until('new row read', async () => (await text('all-receipts', 'range')) === '121–129 of 129');
    sheet.tabs.Receipts.splice(101);
    await until('rows gone', async () => (await text('all-receipts', 'now')) === 'Page 10 of 10');

    await a.fill('#all-rcpt-search', 'donor 10');
    assert.deepEqual([await rows.count(), await a.locator('#pager-all-receipts').count()], [2, 0], 'a short list has no pager');
    await a.fill('#all-rcpt-search', '');
    assert.equal(await text('all-receipts', 'now'), 'Page 1 of 10', 'clearing the search does not return to the old page');
    await go('all-receipts', 'next');
    await a.selectOption('#pager-all-receipts select', '15');
    assert.equal(await text('all-receipts', 'range'), '1–15 of 100');
    await a.reload();
    await a.tab('all-receipts');
    assert.equal(await rows.count(), 15, 'rows per page is remembered');

    // The same book opens on its first page each time.
    for (let i = 0; i < 2; i++) {
      await a.tab('dashboard');
      await a.locator('#dashboard-bookwise-tbody tr').first().dblclick();
      assert.equal(await text('all-receipts', 'range'), '1–15 of 50');
      await go('all-receipts', 'last');
    }

    await a.tab('dashboard');
    assert.equal(await a.locator('#dashboard-daily-list > div').count(), 5);
    await go('dash-daily', 'last');
    assert.equal(await a.locator('#dashboard-daily-list > div').count(), 3);
    await a.check('#dash-show-empty-books');
    await go('dash-books', 'last');
    assert.match(await a.locator('#dashboard-bookwise-tbody tr').first().textContent(), /^Book 11/);
    const wide = await a.evaluate(() =>
      [...document.querySelectorAll('.pg')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth).map(e => e.id),
    );
    assert.deepEqual(wide, [], 'pagers fit a phone');
    await a.tab('allocations');
    await a.click('[data-cov-mode="all"]');
    assert.equal(await a.locator('#alloc-coverage-body tr').count(), 2);
    return [a];
  },

  'lists show all their rows without a scrollbar of their own': async sheet => {
    for (let n = 3; n <= 60; n++) {
      sheet.tabs.Receipts.push([n, String(n).padStart(3, '0'), '24-12-2026', `Donor ${n}`, '', '', '', '', 'Cash', 100, '', '']);
    }
    const a = await device(sheet);
    await a.setViewportSize({ width: 1440, height: 900 });
    await until('rows read', () => a.evaluate(() => JSON.parse(localStorage.getItem('sass_receipts_2026_v1') ?? '[]').length >= 60));
    const inner = () =>
      a.evaluate(() =>
        [...document.querySelectorAll('main *')]
          .filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))
          .map(e => e.id || e.className),
      );
    await a.getByRole('button', { name: 'Last 15' }).click();
    assert.deepEqual(await inner(), [], 'recent receipts, feed');
    await a.click('#view-toggle-table');
    assert.deepEqual(await inner(), [], 'recent receipts, ledger');
    for (const tab of ['all-receipts', 'dashboard', 'requirements', 'allocations', 'hub']) {
      await a.tab(tab);
      if (tab === 'dashboard') await a.check('#dash-show-all-careoffs');
      if (tab === 'allocations') await a.click('[data-cov-mode="all"]');
      assert.deepEqual(await inner(), [], tab);
    }
    return [a];
  },

  'hub finds problems, fills in a fix and links an allocation': async sheet => {
    sheet.tabs.Requirements.push(['', 'கருணை கிழங்கு', '20']);
    const row = (serial, no, date, donor, careof, note, mode, amount, materials) =>
      sheet.tabs.Receipts.push([serial, no, date, donor, careof, '', note, '', mode, amount, materials, '']);
    row(3, '103', '25-11-2026', 'Charlie', '', '', 'Cash', 100, '');
    row(4, '104', '18-11-2026', 'Delta', '', '3 kg toor dal', 'Annadhanam', 0, '');
    row(5, '106', '19-11-2026', 'Echo Stores', '', '', 'Annadhanam', 0, 'Toor Dal - 20 kg');
    sheet.tabs.Allocations = [
      ['Allocation ID', 'Date', 'Donor', 'Care Of', 'Phone', 'Materials', 'Status', 'Receipt No', 'Receipt Serial', 'Notes', 'Updated At'],
      ['AL-1', '18-11-2026', 'Echo', '', '', 'Toor Dal - 25 kg', 'Pledged', '', '', '', ''],
    ];
    sheet.ids.Allocations = 9;
    const a = await device(sheet, { viewport: { width: 390, height: 844 } });
    await until('rows read', async () => (await a.receiptNos()).includes('106'));
    await a.tab('hub');
    const card = id => a.locator(`[data-issue="${id}"]`);
    await until('allocations read', () => card('alloc-arrived').isVisible());
    assert.match(await card('req-skipped').textContent(), /Row 4 of the Requirements tab has no item number and no English name/);
    assert.match(await card('missing-leaf').textContent(), /Book 3: No 105/);
    assert.match(await card('date-order').textContent(), /No 103.*Probably 18-11-2026/);
    const wide = await a.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(wide, false, 'fits a phone');

    await card('goods-missing').getByRole('button', { name: 'Review fix' }).click();
    assert.equal(await a.inputValue('#receipt-no'), '104');
    assert.equal(sheet.rows('Receipts')[3][10], '', 'nothing is written before Save');
    await a.click('#submit-btn');
    await until('fix written', () => sheet.rows('Receipts')[3][10] === 'Toor Dal - 3 kg');
    await a.tab('hub');
    await until('solved', async () => (await card('goods-missing').count()) === 0);

    await card('alloc-arrived').getByRole('button', { name: 'Link to Receipt No 106' }).click();
    assert.equal(sheet.rows('Allocations')[0][6], 'Pledged', 'asks first');
    await card('alloc-arrived').getByRole('button', { name: /^Yes/ }).click();
    await until('linked', () => sheet.rows('Allocations')[0][6] === 'Converted');
    assert.equal(sheet.rows('Allocations')[0][7], '106');
    assert.match(sheet.rows('Allocations')[0][9], /Received less: Toor Dal 20\/25 kg/);
    assert.equal(sheet.rows('Receipts').length, 5, 'no new receipt');

    await card('date-order').getByRole('button', { name: 'Not a problem' }).click();
    assert.equal(await card('date-order').count(), 0);
    await a.reload();
    await a.tab('hub');
    assert.equal(await card('date-order').count(), 0, 'remembered');
    await a.click('#hub-hidden-toggle');
    await card('date-order').getByRole('button', { name: 'Show again' }).click();
    assert.equal(await card('date-order').getByRole('button', { name: 'Review fix' }).count(), 1);
    return [a];
  },

  'filters, PDF reports, receipt image and backup': async sheet => {
    const a = await device(sheet);
    await synced(a);
    const download = async click => {
      const [d] = await Promise.all([a.waitForEvent('download'), click()]);
      return { name: d.suggestedFilename(), data: readFileSync(await d.path()) };
    };
    const backup = await download(() => a.getByRole('button', { name: 'Backup' }).first().click());
    assert.equal(JSON.parse(backup.data).receipts.length, 2);

    await a.tab('all-receipts');
    await a.click('#all-rcpt-filter-mode .ms-btn');
    await a.locator('.ms-opt', { hasText: 'Online' }).click();
    assert.equal((await a.textContent('#all-rcpt-count-badge')).trim(), '1 of 2 receipts');
    await a.keyboard.press('Escape');
    await a.click('#all-rcpt-reset-btn');
    assert.equal((await a.textContent('#all-rcpt-count-badge')).trim(), '2 of 2 receipts');

    await a.locator('[title="Send WhatsApp Receipt"]').first().click();
    await until('receipt image', () => a.locator('#wa-modal-receipt-img').evaluate(img => img.naturalWidth > 300));
    assert.match(await a.inputValue('#wa-modal-message'), /Receipt No: \*102\*/);
    await a.keyboard.press('Escape');
    assert.equal(await a.locator('#whatsapp-modal').count(), 0);

    await a.tab('dashboard');
    const report = await download(() => a.click('#dash-pdf-btn'));
    assert.match(report.name, /^Receipts_2026_Dashboard_Report_.*\.pdf$/);
    assert.equal(report.data.subarray(0, 5).toString(), '%PDF-');
    await a.tab('allocations');
    const list = await download(() => a.click('#alloc-pdf-btn'));
    assert.equal(list.data.subarray(0, 5).toString(), '%PDF-');
    return [a];
  },
};

const only = process.argv[2];
const names = Object.keys(scenarios).filter(n => !only || n.includes(only));
const results = await Promise.all(
  names.map(async name => {
    const sheet = new MockSheet(TABS);
    try {
      const pages = await scenarios[name](sheet);
      const errors = pages.flatMap(p => p.errors);
      assert.deepEqual(errors, [], 'page errors');
      return { name };
    } catch (err) {
      return { name, err };
    }
  }),
);
for (const { name, err } of results) console.log(err ? `FAIL  ${name}\n      ${err.stack.split('\n').slice(0, 6).join('\n      ')}` : `ok    ${name}`);
await browser.close();
server.close();
process.exitCode = results.some(r => r.err) ? 1 : 0;
