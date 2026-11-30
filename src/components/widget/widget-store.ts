import { useSyncExternalStore } from "react";

/** A verse selection pinned to the widget. Text comes from the server-rendered (database) verses. */
export interface PinnedSelection {
  translation: string;
  translationName: string;
  osis: string;
  chapter: number;
  start: number;
  end: number;
  label: string;
  verses: Array<{ number: number; text: string }>;
}

export type AskMode = "explain" | "understand";

interface WidgetState {
  open: boolean;
  pin: PinnedSelection | null;
  /** An Explain / Help me understand request the widget has not started yet. */
  request: { id: number; mode: AskMode; pin: PinnedSelection } | null;
  /** A saved thread to reopen (signed-in history). */
  openThreadId: string | null;
}

const initial: WidgetState = { open: false, pin: null, request: null, openThreadId: null };
let state: WidgetState = initial;
let seq = 0;
const listeners = new Set<() => void>();

function set(next: Partial<WidgetState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

export const widgetStore = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  open: () => set({ open: true }),
  close: () => set({ open: false }),
  toggle: () => set({ open: !state.open }),
  /** Opens (or focuses) the widget, pins the selection, and queues a streamed reply. */
  ask(mode: AskMode, pin: PinnedSelection) {
    set({ open: true, pin, request: { id: ++seq, mode, pin } });
  },
  consumeRequest(id: number) {
    if (state.request?.id === id) set({ request: null });
  },
  setPin: (pin: PinnedSelection | null) => set({ pin }),
  clearPin: () => set({ pin: null }),
  openThread(id: string) {
    set({ open: true, openThreadId: id });
  },
  consumeOpenThread: () => set({ openThreadId: null }),
};

export function useWidgetState(): WidgetState {
  return useSyncExternalStore(widgetStore.subscribe, widgetStore.get, () => initial);
}
