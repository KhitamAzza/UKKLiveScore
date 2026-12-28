// Put your own files in public/sounds/ as bar.mp3, rise.mp3, low.mp3, okay.mp3,
// good.mp3, best.mp3, timer.mp3. A missing file uses the built-in placeholder.
type Name = 'bar' | 'rise' | 'low' | 'okay' | 'good' | 'best' | 'timer';

const NAMES: Name[] = ['bar', 'rise', 'low', 'okay', 'good', 'best', 'timer'];
// Placeholder notes in Hz
const NOTES: Record<Exclude<Name, 'bar' | 'rise'>, number[]> = {
  low: [392, 440],
  okay: [392, 494, 587],
  good: [523, 659, 784, 1047],
  best: [523, 659, 784, 1047, 784, 1047, 1319, 1568],
  timer: [880, 880, 880],
};

let ctx: AudioContext | null = null;
const files: Partial<Record<Name, AudioBuffer>> = {};
const playing = new Set<AudioScheduledSourceNode>();

async function load(audio: AudioContext) {
  for (const name of NAMES) {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/sounds/${name}.mp3`);
      files[name] = await audio.decodeAudioData(await res.arrayBuffer());
    } catch {
      // no custom file: keep the placeholder
    }
  }
}

// Browsers only allow sound after a click or key press on the page
function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    load(ctx);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

function start(node: AudioScheduledSourceNode, at: number, end?: number) {
  playing.add(node);
  node.onended = () => playing.delete(node);
  node.start(at);
  if (end) node.stop(end);
}

export function stopSounds() {
  playing.forEach((n) => n.stop());
  playing.clear();
}

/** For "bar" and "rise", ms is the bar animation time and score sets how high it climbs. */
export function playSound(name: Name, ms = 0, score = 0) {
  const audio = ctx;
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  const gain = audio.createGain();
  gain.connect(audio.destination);

  const buffer = files[name];
  if (buffer) {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    let end: number | undefined;
    if (name === 'bar' || name === 'rise') {
      // Short fade so it doesn't click when the bar stops
      end = now + ms / 1000;
      gain.gain.setValueAtTime(1, end - 0.15);
      gain.gain.linearRampToValueAtTime(0, end);
    }
    start(source, now, end);
    return;
  }

  if (name === 'bar' || name === 'rise') {
    const end = now + ms / 1000;
    const osc = audio.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    // Fast first, then slower, like the bar
    osc.frequency.setTargetAtTime(220 + score * 6, now, ms / 4000);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.setValueAtTime(0.15, end - 0.1);
    gain.gain.linearRampToValueAtTime(0, end);
    osc.connect(gain);
    start(osc, now, end);
    return;
  }

  NOTES[name].forEach((freq, i) => {
    const at = now + i * (name === 'timer' ? 0.4 : 0.14);
    const last = i === NOTES[name].length - 1;
    const length = last && name !== 'timer' ? 0.8 : 0.22;
    const osc = audio.createOscillator();
    const note = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    note.gain.setValueAtTime(0.25, at);
    note.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(note).connect(gain);
    start(osc, at, at + length);
  });
}