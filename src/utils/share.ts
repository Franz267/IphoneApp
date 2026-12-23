import { ExerciseDefinition, WorkoutRoutine } from '../types';

// Una scheda si passa all'amico come link: dentro c'è la scheda e gli
// esercizi che usa, così lui la ritrova uguale anche se non li ha in libreria.

export interface SharedRoutinePayload {
  v: 1;
  routine: WorkoutRoutine;
  exercises: ExerciseDefinition[];
}

const HASH_KEY = 'scheda=';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function buildRoutineShareLink(routine: WorkoutRoutine, library: ExerciseDefinition[]): string {
  const ids = new Set(routine.exercises.map((e) => e.exerciseId));
  const payload: SharedRoutinePayload = {
    v: 1,
    routine,
    // Gli appunti sugli esercizi sono personali: non partono con la scheda
    exercises: library.filter((e) => ids.has(e.id)).map(({ note: _note, ...e }) => e)
  };
  const base = window.location.origin + window.location.pathname;
  return `${base}#${HASH_KEY}${toBase64Url(JSON.stringify(payload))}`;
}

// Accetta il link intero o solo il codice dopo "scheda="
export function parseRoutineShare(text: string): SharedRoutinePayload | null {
  try {
    const idx = text.indexOf(HASH_KEY);
    const code = (idx >= 0 ? text.slice(idx + HASH_KEY.length) : text).trim().split(/[\s&]/)[0];
    if (!code) return null;
    const data = JSON.parse(fromBase64Url(code)) as SharedRoutinePayload;
    if (!data || data.v !== 1 || !data.routine || !Array.isArray(data.routine.exercises)) return null;
    return { v: 1, routine: data.routine, exercises: Array.isArray(data.exercises) ? data.exercises : [] };
  } catch {
    return null;
  }
}

export function readRoutineFromLocationHash(): SharedRoutinePayload | null {
  const hash = window.location.hash;
  if (!hash.includes(HASH_KEY)) return null;
  return parseRoutineShare(hash);
}

export function clearLocationHash(): void {
  history.replaceState(null, '', window.location.pathname + window.location.search);
}

// Condivisione con il pannello del telefono (WhatsApp, Telegram...),
// altrimenti copia negli appunti.
export async function shareLink(title: string, text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// Il backup come file: su telefono si apre il pannello di condivisione
// (salvalo su Drive, mandalo su WhatsApp...), altrimenti si scarica.
// Risponde false se chi usa il telefono ha chiuso il pannello senza salvare.
export async function shareOrDownloadFile(fileName: string, content: string, mime = 'application/json'): Promise<boolean> {
  const blob = new Blob([content], { type: mime });
  try {
    const file = new File([blob], fileName, { type: mime });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare && nav.canShare({ files: [file] }) && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      await nav.share({ files: [file], title: fileName });
      return true;
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return false;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
