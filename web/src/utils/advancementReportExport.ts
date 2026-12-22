import type { AnnualProgress, CareerEntry, Goal } from '../types';
import { formatEntryHours } from './advancementUtils';

const ANNUAL_REPORT_PRINT_STYLES = `
  @page { margin: 0.6in; size: letter; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    color: #141413;
    background: #ffffff;
    margin: 0;
    padding: 24px 32px;
    font-size: 10pt;
    line-height: 1.45;
  }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #f5f4ef;
    border: 1px solid #d4d2c9;
    padding: 10px 14px;
    border-radius: 6px;
    margin-bottom: 20px;
  }
  .toolbar button {
    background: #141413;
    color: #ffffff;
    border: none;
    padding: 8px 16px;
    border-radius: 4px;
    font-weight: 700;
    cursor: pointer;
  }
  header {
    border-bottom: 2px solid #141413;
    padding-bottom: 12px;
    margin-bottom: 18px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 12px;
  }
  h1 { font-size: 19pt; margin: 0 0 2px; letter-spacing: -0.02em; }
  .eyebrow { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #c40010; }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 20px;
  }
  .kpi {
    border: 1px solid #d4d2c9;
    background: #faf9f5;
    padding: 10px 12px;
    border-radius: 5px;
  }
  .kpi-label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.05em; color: #575651; font-weight: 700; }
  .kpi-val { font-size: 15pt; font-weight: 800; margin-top: 3px; }
  h2 {
    font-size: 10.5pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #d4d2c9;
    padding-bottom: 4px;
    margin: 18px 0 10px;
  }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e6e4dc; vertical-align: top; }
  th { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #575651; background: #f5f4ef; }
  .num { text-align: right; white-space: nowrap; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.8pt; }
  .note { font-size: 8.5pt; color: #575651; margin-top: 2px; }
  @media print {
    body { padding: 0; }
    .toolbar { display: none !important; }
  }
`;

function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildTable(
  doc: Document,
  headers: Array<{ label: string; className?: string }>,
  rows: HTMLTableRowElement[]
): HTMLTableElement {
  const table = createEl(doc, 'table');
  const thead = createEl(doc, 'thead');
  const headRow = createEl(doc, 'tr');
  for (const h of headers) {
    headRow.append(createEl(doc, 'th', h.className, h.label));
  }
  thead.append(headRow);
  const tbody = createEl(doc, 'tbody');
  for (const r of rows) {
    tbody.append(r);
  }
  table.append(thead, tbody);
  return table;
}

export interface MonthlyBucket {
  monthIndex: number;
  label: string;
  hours: number;
  entries: number;
}

export interface CategoryBreakdownItem {
  name: string;
  categoryId: number | null;
  hours: number;
  entries: number;
  sharePercent: number;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeMonthlyBreakdown(entries: CareerEntry[], year: number): MonthlyBucket[] {
  const buckets: MonthlyBucket[] = MONTH_LABELS.map((label, idx) => ({
    monthIndex: idx,
    label,
    hours: 0,
    entries: 0,
  }));

  const prefix = `${year}-`;
  for (const entry of entries) {
    if (!entry.startDate || !entry.startDate.startsWith(prefix)) continue;
    const monthPart = Number(entry.startDate.slice(5, 7));
    if (!Number.isInteger(monthPart) || monthPart < 1 || monthPart > 12) continue;
    const bucket = buckets[monthPart - 1];
    bucket.hours = Math.round((bucket.hours + (Number(entry.hours) || 0)) * 100) / 100;
    bucket.entries += 1;
  }

  return buckets;
}

export function computeCategoryBreakdown(entries: CareerEntry[], year: number): CategoryBreakdownItem[] {
  const prefix = `${year}-`;
  const map = new Map<string, { categoryId: number | null; hours: number; entries: number }>();
  let totalHours = 0;

  for (const entry of entries) {
    if (!entry.startDate || !entry.startDate.startsWith(prefix)) continue;
    const name = (entry.category || 'Uncategorized').trim() || 'Uncategorized';
    const hrs = Number(entry.hours) || 0;
    totalHours += hrs;
    const prev = map.get(name) ?? { categoryId: entry.categoryId ?? null, hours: 0, entries: 0 };
    map.set(name, {
      categoryId: prev.categoryId ?? entry.categoryId ?? null,
      hours: Math.round((prev.hours + hrs) * 100) / 100,
      entries: prev.entries + 1,
    });
  }

  return Array.from(map.entries())
    .map(([name, stat]) => ({
      name,
      categoryId: stat.categoryId,
      hours: stat.hours,
      entries: stat.entries,
      sharePercent: totalHours > 0 ? Math.round((stat.hours / totalHours) * 100) : 0,
    }))
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
}

export function computeWeeklyPaceInsight(
  progress: AnnualProgress,
  now: Date = new Date()
): { remainingHours: number; weeksLeft: number; hoursPerWeekNeeded: number; statusSummary: string } {
  const remainingHours = Math.max(
    0,
    Math.round((progress.annualGoalHours - progress.completedHours) * 100) / 100
  );

  const currentYear = now.getFullYear();
  if (remainingHours <= 0) {
    const surplus = Math.round((progress.completedHours - progress.annualGoalHours) * 100) / 100;
    return {
      remainingHours: 0,
      weeksLeft: 0,
      hoursPerWeekNeeded: 0,
      statusSummary:
        surplus > 0
          ? `Annual target exceeded by +${formatEntryHours(surplus)} hrs`
          : 'Annual target achieved',
    };
  }

  if (progress.year < currentYear) {
    return {
      remainingHours,
      weeksLeft: 0,
      hoursPerWeekNeeded: 0,
      statusSummary: `Finished ${formatEntryHours(remainingHours)} hrs shy of ${progress.year} target`,
    };
  }

  const endOfYear = new Date(progress.year, 11, 31, 23, 59, 59);
  const startRef = progress.year > currentYear ? new Date(progress.year, 0, 1) : now;
  const msLeft = Math.max(0, endOfYear.getTime() - startRef.getTime());
  const weeksLeft = Math.max(1, Math.ceil(msLeft / (7 * 24 * 60 * 60 * 1000)));
  const hoursPerWeekNeeded = Math.round((remainingHours / weeksLeft) * 10) / 10;

  return {
    remainingHours,
    weeksLeft,
    hoursPerWeekNeeded,
    statusSummary: `~${hoursPerWeekNeeded} hrs/wk across ${weeksLeft} wk${weeksLeft === 1 ? '' : 's'} to reach goal`,
  };
}

export function exportPrintableAnnualSummary(options: {
  profileName: string;
  selectedYear: number;
  progress: AnnualProgress;
  entries: CareerEntry[];
  goals: Goal[];
}): boolean {
  const { profileName, selectedYear, progress, entries, goals } = options;
  const yearEntries = entries
    .filter((e) => e.startDate?.startsWith(`${selectedYear}-`))
    .sort((a, b) => b.endDate.localeCompare(a.endDate));
  const categories = computeCategoryBreakdown(entries, selectedYear);

  const win = window.open('', '_blank', 'width=940,height=1050');
  if (!win) {
    return false;
  }
  win.opener = null;

  const doc = win.document;
  doc.documentElement.lang = 'en';

  const reportTitle = `${profileName || ''} — ${selectedYear} Career Development Report`;
  const metaCharset = doc.createElement('meta');
  metaCharset.setAttribute('charset', 'UTF-8');
  const titleEl = createEl(doc, 'title', undefined, reportTitle);
  const styleEl = createEl(doc, 'style', undefined, ANNUAL_REPORT_PRINT_STYLES);
  doc.head.replaceChildren(metaCharset, titleEl, styleEl);
  doc.title = reportTitle;

  const fragment = doc.createDocumentFragment();

  const toolbar = createEl(doc, 'div', 'toolbar');
  const toolbarSpan = createEl(doc, 'span');
  toolbarSpan.append(
    createEl(doc, 'strong', undefined, `FY ${selectedYear} Annual Career Development Report`),
    doc.createTextNode(' • Choose "Save as PDF" to export')
  );
  const printBtn = createEl(doc, 'button', undefined, 'Print / Save as PDF');
  printBtn.id = 'print-annual-report-btn';
  printBtn.type = 'button';
  printBtn.addEventListener('click', () => win.print());
  toolbar.append(toolbarSpan, printBtn);
  fragment.append(toolbar);

  const header = createEl(doc, 'header');
  const headerLeft = createEl(doc, 'div');
  headerLeft.append(
    createEl(doc, 'div', 'eyebrow', 'Career Architecture Platform • Annual Review Dossier'),
    createEl(doc, 'h1', undefined, profileName || '')
  );
  header.append(
    headerLeft,
    createEl(doc, 'div', 'mono', `FY ${selectedYear} • ${progress.quarterLabel || ''}`)
  );
  fragment.append(header);

  const kpiGrid = createEl(doc, 'div', 'kpi-grid');
  const kpis: Array<[string, string]> = [
    ['Completed Hours', `${formatEntryHours(progress.completedHours)} hrs`],
    ['Annual Target', `${formatEntryHours(progress.annualGoalHours)} hrs`],
    ['Completion', `${progress.percentComplete}%`],
    ['Pace Status', progress.isOnTrack ? 'On Track' : 'Behind Pace'],
  ];
  for (const [label, value] of kpis) {
    const card = createEl(doc, 'div', 'kpi');
    card.append(
      createEl(doc, 'div', 'kpi-label', label),
      createEl(doc, 'div', 'kpi-val', value)
    );
    kpiGrid.append(card);
  }
  fragment.append(kpiGrid);

  fragment.append(createEl(doc, 'h2', undefined, 'Category Distribution'));
  const categoryRows: HTMLTableRowElement[] =
    categories.length > 0
      ? categories.map((cat) => {
          const tr = createEl(doc, 'tr');
          tr.append(
            createEl(doc, 'td', undefined, cat.name),
            createEl(doc, 'td', 'num', String(cat.entries)),
            createEl(doc, 'td', 'num', `${formatEntryHours(cat.hours)} hrs`),
            createEl(doc, 'td', 'num', `${cat.sharePercent}%`)
          );
          return tr;
        })
      : [
          (() => {
            const tr = createEl(doc, 'tr');
            const td = createEl(doc, 'td', undefined, 'No categorized entries logged for this year.');
            td.colSpan = 4;
            tr.append(td);
            return tr;
          })(),
        ];
  fragment.append(
    buildTable(
      doc,
      [
        { label: 'Category' },
        { label: 'Entries', className: 'num' },
        { label: 'Hours', className: 'num' },
        { label: 'Share', className: 'num' },
      ],
      categoryRows
    )
  );

  fragment.append(createEl(doc, 'h2', undefined, 'Strategic Goals Alignment'));
  const goalRows: HTMLTableRowElement[] =
    goals.length > 0
      ? goals.map((g) => {
          const tr = createEl(doc, 'tr');
          const titleCell = createEl(doc, 'td');
          titleCell.append(createEl(doc, 'strong', undefined, g.title || ''));
          tr.append(
            titleCell,
            createEl(doc, 'td', undefined, g.category || ''),
            createEl(doc, 'td', 'mono', g.targetDate || ''),
            createEl(doc, 'td', 'num mono', `${g.progress}%`)
          );
          return tr;
        })
      : [
          (() => {
            const tr = createEl(doc, 'tr');
            const td = createEl(doc, 'td', undefined, 'No strategic goals configured.');
            td.colSpan = 4;
            tr.append(td);
            return tr;
          })(),
        ];
  fragment.append(
    buildTable(
      doc,
      [
        { label: 'Goal' },
        { label: 'Track' },
        { label: 'Target' },
        { label: 'Progress', className: 'num' },
      ],
      goalRows
    )
  );

  fragment.append(createEl(doc, 'h2', undefined, `Logged Development Ledger (${yearEntries.length})`));
  const entryRows: HTMLTableRowElement[] =
    yearEntries.length > 0
      ? yearEntries.map((e) => {
          const tr = createEl(doc, 'tr');
          const dateLabel = e.startDate === e.endDate ? e.startDate : `${e.startDate} → ${e.endDate}`;
          const activityCell = createEl(doc, 'td');
          activityCell.append(createEl(doc, 'strong', undefined, e.title || ''));
          if (e.description) {
            activityCell.append(createEl(doc, 'div', 'note', e.description));
          }
          tr.append(
            createEl(doc, 'td', 'mono', dateLabel || ''),
            activityCell,
            createEl(doc, 'td', undefined, e.category || 'General'),
            createEl(doc, 'td', undefined, e.goalTitle || '—'),
            createEl(doc, 'td', 'num mono', formatEntryHours(e.hours))
          );
          return tr;
        })
      : [
          (() => {
            const tr = createEl(doc, 'tr');
            const td = createEl(doc, 'td', undefined, 'No entries recorded for this period.');
            td.colSpan = 5;
            tr.append(td);
            return tr;
          })(),
        ];
  fragment.append(
    buildTable(
      doc,
      [
        { label: 'Date' },
        { label: 'Activity' },
        { label: 'Category' },
        { label: 'Linked Goal' },
        { label: 'Hours', className: 'num' },
      ],
      entryRows
    )
  );

  doc.body.replaceChildren(fragment);

  setTimeout(() => {
    try {
      win.print();
    } catch {
      // Ignore if print dialog was dismissed
    }
  }, 250);

  return true;
}
