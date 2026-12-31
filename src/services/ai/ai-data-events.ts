export type AiDataDomain = 'tasks' | 'habits' | 'finance' | 'calendar';

type Listener = (domain: AiDataDomain) => void;

const listeners = new Set<Listener>();

export const aiDataEvents = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  emit(domain: AiDataDomain): void {
    listeners.forEach((fn) => {
      try {
        fn(domain);
      } catch {}
    });
  },
};
