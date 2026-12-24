/** In-memory stand-in for the parts of the Google Sheets API v4 that the app uses. */
const colIndex = letters => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function parseRange(raw) {
  const [, tab, area] = /^'?(.*?)'?!(.*)$/.exec(decodeURIComponent(raw));
  const [, c1, r1, c2, r2] = /^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(area);
  return { tab: tab.replace(/''/g, "'"), c1: colIndex(c1), r1: Number(r1) || 1, c2: colIndex(c2 ?? c1), r2: Number(r2) || null };
}

function shown(value) {
  if (typeof value !== 'string') return value ?? '';
  if (value.startsWith("'")) return value.slice(1);
  const date = /^=DATE\((\d+),(\d+),(\d+)\)/.exec(value);
  if (date) return `${date[3].padStart(2, '0')}-${date[2].padStart(2, '0')}-${date[1]}`;
  return value.startsWith('=') ? '0' : value;
}

const isBlank = row => !(row ?? []).some(c => c !== '' && c != null);

export class MockSheet {
  constructor(tabs) {
    this.tabs = structuredClone(tabs);
    this.ids = Object.fromEntries(Object.keys(tabs).map((t, i) => [t, i]));
    /** ok | down | 401 | 403 | 500-writes | drop-append (stores the row, loses the answer) */
    this.mode = 'ok';
    this.log = [];
  }

  /** Displayed values of a tab, without the header. */
  rows(tab) {
    return (this.tabs[tab] ?? [])
      .slice(1)
      .filter(r => !isBlank(r))
      .map(r => r.map(shown));
  }

  lastRow(tab) {
    const grid = this.tabs[tab];
    let n = grid.length;
    while (n > 0 && isBlank(grid[n - 1])) n--;
    return n;
  }

  /** Playwright route handler. */
  route = async route => {
    const req = route.request();
    const appending = req.url().includes(':append');
    const fail = (status, message) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error: { message } }) });
    if (this.mode === 'down') return route.abort('internetdisconnected');
    if (this.mode === '401') return fail(401, 'Request had invalid authentication credentials.');
    if (this.mode === '403') return fail(403, 'The caller does not have permission');
    if (this.mode === '500-writes' && req.method() !== 'GET') return fail(500, 'Internal error encountered.');
    try {
      const out = this.handle(req.method(), new URL(req.url()), req.postDataJSON());
      if (this.mode === 'drop-append' && appending) return route.abort('connectionreset');
      await new Promise(r => setTimeout(r, 15));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
    } catch (err) {
      await fail(400, err.message);
    }
  };

  handle(method, url, body) {
    const path = url.pathname.replace(/^\/v4\/spreadsheets\/[^/:]+/, '');
    if (method === 'GET' && path === '') return { sheets: Object.keys(this.tabs).map(t => ({ properties: { sheetId: this.ids[t], title: t } })) };
    if (path === ':batchUpdate') return { replies: body.requests.map(r => this.update(r)) };

    const [, range, append] = /^\/values\/(.+?)(:append)?$/.exec(path);
    const { tab, c1, r1, c2, r2 } = parseRange(range);
    const grid = this.tabs[tab];
    if (!grid) throw new Error(`Unable to parse range: ${tab}`);

    if (method === 'GET') {
      const rows = [];
      for (let r = r1; r <= (r2 ?? this.lastRow(tab)); r++) rows.push((grid[r - 1] ?? []).slice(c1, c2 + 1).map(v => String(shown(v))));
      while (rows.length && isBlank(rows.at(-1))) rows.pop();
      return { values: url.searchParams.get('majorDimension') === 'COLUMNS' ? [rows.map(r => r[0] ?? '')] : rows };
    }
    if (append) {
      const at = this.lastRow(tab) + 1;
      body.values.forEach((row, i) => (grid[at - 1 + i] = [...row]));
      this.log.push(`append ${tab} ${at}`);
      return { updates: { updatedRange: `${tab}!A${at}:L${at}` } };
    }
    body.values.forEach((row, i) => {
      const line = (grid[r1 - 1 + i] ??= []);
      row.forEach((v, j) => (line[c1 + j] = v));
    });
    this.log.push(`put ${tab} ${r1}`);
    return {};
  }

  update(request) {
    if (request.addSheet) {
      const { title } = request.addSheet.properties;
      if (this.tabs[title]) throw new Error(`A sheet with the name "${title}" already exists.`);
      this.tabs[title] = [];
      this.ids[title] = Object.keys(this.ids).length;
      return { addSheet: { properties: { sheetId: this.ids[title], title } } };
    }
    if (request.deleteDimension) {
      const { sheetId, startIndex, endIndex } = request.deleteDimension.range;
      const tab = Object.keys(this.ids).find(t => this.ids[t] === sheetId);
      this.tabs[tab].splice(startIndex, endIndex - startIndex);
      this.log.push(`delete ${tab} ${startIndex + 1}`);
    }
    return {};
  }
}
