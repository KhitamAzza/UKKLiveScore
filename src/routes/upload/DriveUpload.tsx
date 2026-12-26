import { useEffect, useState } from 'react';

const SCRIPT_URL = import.meta.env.VITE_DRIVE_UPLOAD_URL as string;
const CHUNK = 5 * 1024 * 1024;

async function call(body: object) {
  if (!SCRIPT_URL) throw new Error('VITE_DRIVE_UPLOAD_URL is missing');
  const res = await fetch(SCRIPT_URL, { method: 'POST', body: JSON.stringify(body) });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    console.error('Script response:', res.status, res.url, text);
    throw new Error(`Script did not return data (status ${res.status})`);
  }
  if (data.error) throw new Error(data.error);
  return data;
}

function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(blob);
  });
}

async function uploadFile(file: File, name: string, onProgress: (p: number) => void) {
  const { session } = await call({ action: 'start', name, type: file.type, size: file.size });
  for (let start = 0; start < file.size; start += CHUNK) {
    const data = await toBase64(file.slice(start, start + CHUNK));
    const body = { action: 'chunk', session, data, start, total: file.size, type: file.type };
    // One retry for a weak connection
    const result = await call(body).catch(() => call(body));
    onProgress(Math.min(100, Math.round(((start + CHUNK) / file.size) * 100)));
    if (result.done) return result.url as string;
  }
  throw new Error('Upload did not finish');
}

export function DriveUpload({
  owner,
  onUploaded,
  onBusy,
}: {
  owner: string;
  onUploaded: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function handle(selected: File[]) {
    // Videos are skipped: students share them as YouTube links
    const files = selected.filter((f) => f.type.startsWith('image/'));
    const skipped = selected.length - files.length;
    const note = skipped ? ' Videos were skipped: upload them to YouTube and paste the link.' : '';
    if (files.length === 0) return setStatus(note.trim());
    if (files.length > 10) return setStatus('Choose up to 10 files at a time.');
    setBusy(true);
    onBusy(true);
    try {
      // Copy every photo into memory first: some phones revoke access
      // to a picked file after a moment
      setStatus('Reading photos…');
      const copies: File[] = [];
      for (const f of files) {
        try {
          copies.push(new File([await f.arrayBuffer()], f.name, { type: f.type }));
        } catch (e) {
          const reason = e instanceof Error ? e.name : 'unknown';
          throw new Error(
            `Cannot open "${f.name}" (${reason}). Save it to your phone first, then choose it from the Files app.`
          );
        }
      }
      for (let i = 0; i < copies.length; i++) {
        const file = copies[i];
        const label = `Uploading ${i + 1} of ${files.length}`;
        setStatus(`${label}… 0%`);
        const url = await uploadFile(file, `${owner} - ${file.name}`, (p) =>
          setStatus(`${label}… ${p}%`)
        );
        onUploaded(url);
      }
      setStatus(`Uploaded ✓ Now press Save links.${note}`);
    } catch (err) {
      setStatus(`Upload failed: ${err instanceof Error ? err.message : 'try again'}`);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="mb-3">
      <label
        className={`block cursor-pointer rounded-lg bg-primary py-2 text-center text-sm font-medium text-white ${
          busy ? 'pointer-events-none opacity-50' : ''
        }`}
      >
        Upload photos
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={async (e) => {
            const input = e.target;
            // Reset only after the files have been read
            await handle(Array.from(input.files ?? []));
            input.value = '';
          }}
        />
      </label>
      <p className="mt-1 text-xs text-muted">
        {status || 'Hanya Foto dan desain, jika video upload di Youtube dan paste linknya dibawah.'}
        {busy && ' Jangan tutup halaman ini.'}
      </p>
    </div>
  );
}