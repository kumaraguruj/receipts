# Receipts 2026 (React)

React 19 + TypeScript, Tailwind 3, zustand, Vite. There is no backend: data lives in the browser's
localStorage and in a Google Sheet, which each device reads every 5 seconds.

```sh
npm ci
npm run dev        # local server
npm test           # unit tests
npm run build      # type check, then dist/index.html
npm run e2e        # browser tests of dist/index.html against an in-memory Google Sheet (needs Chrome, or CHROME_PATH)
```

## Releasing

GitHub Pages serves `index.html` from the root of `main`. The build is one self-contained file, so a
release is `npm run build && cp dist/index.html ../index.html`, committed to `main`. Keep that path:
saved data belongs to the site's origin, and Google sign-in returns to this exact address.

## Layout

| Path                | Holds                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `src/domain`        | Pure rules: receipts, books, requirements, allocations, dashboard totals                     |
| `src/domain/issues` | The Predictive Hub's checks on the records, and the corrections they suggest                 |
| `src/state`         | The store, and what is saved in localStorage                                                 |
| `src/sync`          | Google sign-in, reading and writing the sheet, the queue of unsent changes, connection state |
| `src/actions`       | What buttons do: save, delete, convert, back up, send on WhatsApp                            |
| `src/features`      | One folder per tab, plus `shell` (header, menu, alerts)                                      |
| `src/print`         | Receipt image, PDF reports, printed slips                                                    |

## Rules worth knowing

- localStorage keys and formats are those of the original single-file app, so either version can take over from the other.
- Every change is saved on the device and queued before anything is sent. A queue entry goes away only after the sheet confirms it.
- Rows are found by Serial No, never by position. If two devices pick the same serial, the unsent receipt moves to the next free one.
- Before an append is retried, the sheet is checked for the row, in case only the answer was lost.
- The Predictive Hub only reads. A suggested correction opens in the receipt form and is saved by the person; linking an allocation asks twice.
- A finding's key must change when the data behind it does, so that "Not a problem" (kept per device) never hides a new problem.
