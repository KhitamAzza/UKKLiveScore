import type { PresenterType } from './types';

export interface ImportedPresenter {
  name: string;
  type: PresenterType;
  members: string[];
  class: string;
  title?: string;
  duplicate?: boolean;
}

const HEADER_ALIASES: Record<string, string[]> = {
  name: [
    'name', 'presenter', 'presentername', 'group', 'groupname',
    'kelompok', 'nama', 'namapresenter', 'namakelompok',
  ],
  member: [
    'member', 'members', 'student', 'students', 'anggota',
    'anggotakelompok', 'namaanggota', 'studentname', 'membername',
  ],
  class: ['class', 'classname', 'kelas'],
  title: ['title', 'presentationtitle', 'topic', 'judul', 'judulpresentasi', 'topik'],
  type: ['type', 'tipe', 'jenis'],
};

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

const ALIAS_LOOKUP = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
  for (const a of aliases) ALIAS_LOOKUP.set(normalizeHeader(a), canonical);
}

interface RawRow {
  name: string;
  memberRaw: string;
  classVal: string;
  titleVal: string;
  explicitType: string;
}

export async function parsePresenterFile(file: File): Promise<ImportedPresenter[]> {
  const XLSX = await import('xlsx');
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('File has no sheets');

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (rows.length < 2) {
    throw new Error('File needs a header row and at least one data row');
  }

  const headers = (rows[0] as unknown[]).map((h) => String(h ?? ''));
  const canonical = headers.map((h) => ALIAS_LOOKUP.get(normalizeHeader(h)) ?? null);

  if (!canonical.includes('name') && !canonical.includes('member')) {
    throw new Error('No "name" column found. Download the template for the expected format.');
  }

  const get = (row: unknown[], field: string): string => {
    const idx = canonical.indexOf(field);
    return idx >= 0 ? String(row[idx] ?? '').trim() : '';
  };

  const rawRows: RawRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] as unknown[];
    if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;

    rawRows.push({
      name: get(row, 'name'),
      memberRaw: get(row, 'member'),
      classVal: get(row, 'class'),
      titleVal: get(row, 'title'),
      explicitType: get(row, 'type').toLowerCase(),
    });
  }

  // Group rows by name (case-insensitive)
  const groups = new Map<string, { name: string; rows: RawRow[] }>();

  for (const r of rawRows) {
    let groupName = r.name;
    if (!groupName && r.memberRaw) {
      const first = r.memberRaw.split(/[,;|\n]+/)[0]?.trim();
      if (first) groupName = first;
    }
    if (!groupName) continue;

    const key = groupName.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: groupName, rows: [] });
    groups.get(key)!.rows.push(r);
  }

  const items: ImportedPresenter[] = [];

  for (const { name, rows: groupRows } of groups.values()) {
    const members: string[] = [];
    let classVal = '';
    let titleVal = '';
    let explicitType = '';

    for (const r of groupRows) {
      if (!classVal && r.classVal) classVal = r.classVal;
      if (!titleVal && r.titleVal) titleVal = r.titleVal;
      if (!explicitType && r.explicitType) explicitType = r.explicitType;

      if (r.memberRaw) {
        const parts = r.memberRaw.split(/[,;|\n]+/).map((s) => s.trim()).filter(Boolean);
        // If the name came from member column (single student row), don't duplicate as a member
        if (!r.name && parts.length === 1 && parts[0].toLowerCase() === name.toLowerCase()) {
          continue;
        }
        for (const p of parts) {
          if (!members.some((m) => m.toLowerCase() === p.toLowerCase())) {
            members.push(p);
          }
        }
      }
    }

    let type: PresenterType;
    if (explicitType === 'group') type = 'group';
    else if (explicitType === 'single') type = 'single';
    else if (members.length > 1) type = 'group';
    else if (members.length === 1 && members[0].toLowerCase() !== name.toLowerCase()) type = 'group';
    else type = 'single';

    if (type === 'single') {
      items.push({ name, type: 'single', members: [], class: classVal, title: titleVal || undefined });
    } else {
      items.push({ name, type: 'group', members, class: classVal, title: titleVal || undefined });
    }
  }

  return items;
}

export async function downloadPresenterTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const data = [
    ['name', 'members', 'class', 'title', 'type'],
    ['Riki Ardiansyah', '', 'XII DKV 2', 'Presentasi Individu', ''],
    ['Kelompok 1', 'Ayu, Budi, Citra', 'XII DKV 2', 'Sistem Informasi Perpustakaan', ''],
    ['Kelompok 2', 'Dewi', 'XII DKV 2', 'Aplikasi Kasir', ''],
    ['Kelompok 2', 'Fajar', 'XII DKV 2', 'Aplikasi Kasir', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Presenters');
  XLSX.writeFile(wb, 'presenter-import-template.xlsx');
}