import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutAnimation } from 'react-native';

const DEBOUNCE_MS = 1500;

/**
 * Keeps newly checked-off tasks visible in-place while the user is actively
 * checking items off, then smoothly animates all of them out together once
 * checking stops for 1.5 seconds (debounced).
 */
export function useSessionCompleted() {
  const [retainedIds, setRetainedIds] = useState<Set<string>>(() => new Set());
  const checkedIdsRef = useRef<Set<string>>(new Set());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const scheduleFlush = useCallback(() => {
    clearDebounce();
    if (checkedIdsRef.current.size === 0) return;

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      checkedIdsRef.current.clear();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setRetainedIds((prev) => (prev.size === 0 ? prev : new Set()));
    }, DEBOUNCE_MS);
  }, [clearDebounce]);

  const handleToggle = useCallback(
    (
      id: string,
      currentlyCompleted: boolean,
      toggleComplete: (taskId: string) => Promise<void>,
      options?: { retainWhen?: 'complete' | 'uncomplete' }
    ) => {
      const retainWhen = options?.retainWhen ?? 'complete';
      const shouldRetain =
        retainWhen === 'complete' ? !currentlyCompleted : currentlyCompleted;

      if (shouldRetain) {
        checkedIdsRef.current.add(id);
        setRetainedIds((prev) => {
          if (prev.has(id)) return prev;
          const next = new Set(prev);
          next.add(id);
          return next;
        });
        scheduleFlush();
        void toggleComplete(id);
      } else {
        checkedIdsRef.current.delete(id);
        scheduleFlush();
        // Keep the task retained until toggleComplete finishes flipping state
        // so it never momentarily unmounts and jumps the list during async alert rescheduling.
        void toggleComplete(id).finally(() => {
          if (checkedIdsRef.current.has(id)) return;
          setRetainedIds((prev) => {
            if (!prev.has(id)) return prev;
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        });
      }
    },
    [scheduleFlush]
  );

  const clearRetained = useCallback(() => {
    clearDebounce();
    checkedIdsRef.current.clear();
    setRetainedIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [clearDebounce]);

  useEffect(() => {
    return () => {
      clearDebounce();
    };
  }, [clearDebounce]);

  return { retainedIds, handleToggle, clearRetained };
}
