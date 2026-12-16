type Flow = {
  readonly environment: string;
  readonly server: string;
  readonly id: string;
  readonly url: string;
  readonly result: string | null;
};

// The environment can be temporarily removed while Android backgrounds the app.
// Keep the one active browser flow in process memory, never in navigation state or storage.
export function createMobileReturnStore(stop: (id: string) => void) {
  let current: Flow | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: Flow | null) => {
    current = next;
    for (const notify of listeners) notify();
  };
  const cancel = (id: string) => {
    if (!current || current.id !== id) return;
    clearTimeout(timer);
    stop(id);
    publish(null);
  };
  return {
    read: () => current,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    cancel,
    start(flow: Omit<Flow, "result">, result: Promise<string | null>) {
      if (current) cancel(current.id);
      publish({ ...flow, result: null });
      timer = setTimeout(() => cancel(flow.id), 10 * 60_000);
      void result.catch(() => null).then((url) => {
        if (current?.id !== flow.id) return;
        if (url) publish({ ...current, result: url });
        else cancel(flow.id);
      });
    },
  };
}
