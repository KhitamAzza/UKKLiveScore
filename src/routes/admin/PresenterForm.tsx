import { useState, type FormEvent } from 'react';
import { addPresenter } from '../../lib/presenters';
import type { PresenterType } from '../../lib/types';

export function PresenterForm({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState<PresenterType>('single');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [membersInput, setMembersInput] = useState('');
  const [title, setTitle] = useState('');
  const [presentationLink, setPresentationLink] = useState('');
  const [productLinks, setProductLinks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Name is required');
      return;
    }

    const members =
      type === 'group'
        ? membersInput.split(',').map((m) => m.trim()).filter(Boolean)
        : [];
    if (type === 'group' && members.length === 0) {
      setError('Add at least one member');
      return;
    }

    setBusy(true);
    try {
      await addPresenter({
        name: trimmedName,
        type,
        members,
        class: className.trim(),
        title: title.trim(),
        presentationLink: presentationLink.trim(),
        productLinks: productLinks.trim(),
      });
      setName('');
      setClassName('');
      setMembersInput('');
      setTitle('');
      setPresentationLink('');
      setProductLinks('');
      setType('single');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setType('single')}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${
            type === 'single'
              ? 'bg-primary text-white'
              : 'bg-surface-2 text-muted hover:text-ink'
          }`}
        >
          Single
        </button>
        <button
          type="button"
          onClick={() => setType('group')}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${
            type === 'group'
              ? 'bg-primary text-white'
              : 'bg-surface-2 text-muted hover:text-ink'
          }`}
        >
          Group
        </button>
      </div>

      <div>
        <label className="mb-1 block text-sm text-muted">
          {type === 'group' ? 'Group name' : 'Student name'}
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={type === 'group' ? 'Kelompok 3' : 'Ayu Lestari'}
          className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
        />
      </div>

      {type === 'group' && (
        <div>
          <label className="mb-1 block text-sm text-muted">
            Members (comma separated)
          </label>
          <input
            value={membersInput}
            onChange={(e) => setMembersInput(e.target.value)}
            placeholder="Ayu, Budi, Citra"
            className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
          />
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm text-muted">Class</label>
        <input
          value={className}
          onChange={(e) => setClassName(e.target.value)}
          placeholder="TI-3A"
          className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm text-muted">
          Presentation title (optional)
        </label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Sistem Informasi Perpustakaan"
          className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm text-muted">
          Presentation link (optional)
        </label>
        <textarea
          value={presentationLink}
          onChange={(e) => setPresentationLink(e.target.value)}
          rows={2}
          placeholder="Canva / Google Slides / Drive / YouTube / image URLs (one per line)"
          className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm text-muted">
          Final product links (optional)
        </label>
        <textarea
          value={productLinks}
          onChange={(e) => setProductLinks(e.target.value)}
          rows={2}
          placeholder="One URL per line or comma separated"
          className="w-full rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-ink/50"
        />
      </div>

      {error && (
        <p className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50"
        >
          {busy ? 'Adding…' : 'Add presenter'}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-line-strong px-4 py-2 text-sm text-muted hover:text-ink"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}