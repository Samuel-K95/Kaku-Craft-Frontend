export type ToastVariant = 'success' | 'error' | 'info';

export type ToastInput = {
  title?: string;
  description?: string;
  variant?: ToastVariant;
  /** ms; defaults by variant */
  duration?: number;
};

export type ToastRecord = Required<Pick<ToastInput, 'variant'>> & {
  id: string;
  title: string;
  description?: string;
  duration: number;
  createdAt: number;
};

type Listener = (toasts: ToastRecord[]) => void;

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 3800,
  info: 4200,
  error: 6200,
};

const DEFAULT_TITLE: Record<ToastVariant, string> = {
  success: 'Done',
  info: 'Heads up',
  error: 'Something went wrong',
};

let toasts: ToastRecord[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = toasts.slice();
  listeners.forEach((l) => l(snapshot));
}

function scheduleDismiss(id: string, duration: number) {
  const existing = timers.get(id);
  if (existing) clearTimeout(existing);
  if (duration <= 0) return;
  timers.set(
    id,
    setTimeout(() => {
      dismissToast(id);
    }, duration)
  );
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener(toasts.slice());
  return () => listeners.delete(listener);
}

export function getToasts(): ToastRecord[] {
  return toasts.slice();
}

export function dismissToast(id: string) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  const next = toasts.filter((t) => t.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

export function clearToasts() {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  toasts = [];
  emit();
}

function pushToast(input: ToastInput): string {
  const variant = input.variant ?? 'info';
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const duration = input.duration ?? DEFAULT_DURATION[variant];
  const record: ToastRecord = {
    id,
    variant,
    title: input.title?.trim() || DEFAULT_TITLE[variant],
    description: input.description?.trim() || undefined,
    duration,
    createdAt: Date.now(),
  };
  // Cap stack so the corner never floods.
  toasts = [record, ...toasts].slice(0, 4);
  emit();
  scheduleDismiss(id, duration);
  return id;
}

export const toast = {
  show: pushToast,
  success: (description: string, title?: string) =>
    pushToast({ variant: 'success', description, title }),
  error: (description: string, title?: string) =>
    pushToast({ variant: 'error', description, title }),
  info: (description: string, title?: string) =>
    pushToast({ variant: 'info', description, title }),
  dismiss: dismissToast,
  clear: clearToasts,
};
