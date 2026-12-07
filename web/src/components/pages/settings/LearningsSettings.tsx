import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Checkbox } from '@/components/ui/checkbox';
import { hubSettingsApi, errorMessage } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { HubSettings } from '@/types';

/** Learnings module switch: capture, resolve and fold writes, plus sidebar entry. */
export function LearningsSettings({ settings }: { settings: HubSettings }) {
  const queryClient = useQueryClient();

  const toggle = useMutation({
    mutationFn: async (learningsEnabled: boolean) => hubSettingsApi.update({ learningsEnabled }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.hubSettings, data);
      toast.success(data.learningsEnabled ? 'Learnings enabled' : 'Learnings disabled');
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Unable to update learnings setting'));
    }
  });

  return (
    <section className="grid gap-4 overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-card sm:p-6">
      <div className="grid gap-1">
        <h3 className="text-sm font-medium text-foreground">Learnings</h3>
        <p className="text-sm text-muted-foreground">
          Captured events let agents and AI apply runs update your skills automatically. Turn
          this off to keep every change manual: capture, review and apply are blocked, and
          Learnings disappears from the sidebar.
        </p>
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-3 text-sm text-foreground">
        <Checkbox
          checked={settings.learningsEnabled}
          disabled={toggle.isPending}
          onCheckedChange={(checked) => toggle.mutate(Boolean(checked))}
        />
        Enable learnings
      </label>
    </section>
  );
}
