import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { errorMessage, learningsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

/** Window in which a scheduled resolve can still be undone. */
const UNDO_WINDOW_MS = 6000;

/**
 * Delayed-commit resolve: clearing open reports is destructive and has no
 * server-side undo, so the mutation only fires after a short window in which
 * the toast's Undo can cancel it. Leaving the page before the window ends
 * simply means the reports were never cleared, the safe failure direction.
 */
export function useResolveSkill() {
  const queryClient = useQueryClient();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const mutation = useMutation({
    mutationFn: (skill: string) => learningsApi.resolveSkill({ skill }),
    onSuccess: (_data, name) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.learningsReflect });
      toast.success(`Reports cleared for ${name}`);
    },
    onError: (error, name) => {
      toast.error(errorMessage(error, `Unable to clear reports for ${name}`));
    }
  });

  const dismiss = (skill: string) => {
    if (timers.current.has(skill)) {
      return;
    }
    const timer = setTimeout(() => {
      timers.current.delete(skill);
      mutation.mutate(skill);
    }, UNDO_WINDOW_MS);
    timers.current.set(skill, timer);
    toast(`Clearing open reports for ${skill}`, {
      action: {
        label: 'Undo',
        onClick: () => {
          const pending = timers.current.get(skill);
          if (pending) {
            clearTimeout(pending);
            timers.current.delete(skill);
          }
        }
      },
      duration: UNDO_WINDOW_MS
    });
  };

  const isSkillPending = (skill: string) =>
    timers.current.has(skill) || (mutation.isPending && mutation.variables === skill);

  return { dismiss, isSkillPending };
}
