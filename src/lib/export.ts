import type { Result, RosterEntry } from './types';

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function exportResultsToCSV(
  eventName: string,
  results: Record<string, Result>,
  roster: Record<string, RosterEntry>
): void {
  // Collect union of all criteria labels across every result
  const criteriaLabels = new Set<string>();
  for (const r of Object.values(results)) {
    for (const c of Object.values(r.criteriaAverages ?? {})) {
      criteriaLabels.add(c.label);
    }
  }
  const criteriaCols = Array.from(criteriaLabels).sort();

  // Sort rows by average desc — rank order
  const entries = Object.entries(results)
    .map(([pid, r]) => ({
      pid,
      result: r,
      order: roster[pid]?.order ?? 999,
    }))
    .sort((a, b) => b.result.average - a.result.average);

  const headers = [
    'Rank',
    'Presentation #',
    'Name',
    'Class',
    'Average',
    'Examiners',
    ...criteriaCols,
    'Revealed At',
  ];

  const rows = entries.map((e, i) => {
    const r = e.result;
    const byLabel = new Map(
      Object.values(r.criteriaAverages ?? {}).map((c) => [c.label, c])
    );
    const criteriaCells = criteriaCols.map((label) => {
      const found = byLabel.get(label);
      return found ? `${found.average.toFixed(1)} / ${found.max}` : '';
    });
    return [
      i + 1,
      e.order,
      r.name,
      r.class,
      r.average.toFixed(1),
      `${r.submittedCount} of ${r.activeExaminerCount}`,
      ...criteriaCells,
      formatDate(r.revealedAt),
    ];
  });

  const csvContent = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  const safeName = eventName
    .replace(/[^\w\-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'event';
  const today = new Date().toISOString().slice(0, 10);

  a.href = url;
  a.download = `scores-${safeName}-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}