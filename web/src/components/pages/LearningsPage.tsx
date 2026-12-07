import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/common/EmptyState';
import { PageSkeleton } from '@/components/common/PageSkeleton';
import { errorMessage, hubSettingsApi, learningsApi, libraryApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { groupReflections, openReportCount, selectOpenReports } from '@/lib/learnings';
import type { CaptureEventType, FoldLearningsResult } from '@/types';
import { EVENT_TYPES } from './learnings/learnings-meta';
import { ContributionsCard } from './learnings/ContributionsCard';
import { FoldHistoryCard } from './learnings/FoldHistoryCard';
import { FoldPreviewDialog } from './learnings/FoldPreviewDialog';
import { SkillCollectionList } from './learnings/SkillCollectionList';
import { SkillReflectionCard } from './learnings/SkillReflectionCard';
import { useFoldLearnings } from './learnings/use-fold-learnings';
import { useProgressiveFoldPreview } from './learnings/use-progressive-fold-preview';
import { useResolveSkill } from './learnings/use-resolve-skill';

export function LearningsPage() {
  const queryClient = useQueryClient();
  const [eventType, setEventType] = useState<CaptureEventType>('note');
  const [skill, setSkill] = useState('');
  const [summary, setSummary] = useState('');
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);

  const fold = useFoldLearnings();
  const resolve = useResolveSkill();
  const progressive = useProgressiveFoldPreview();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<FoldLearningsResult | null>(null);
  const [previewScope, setPreviewScope] = useState<string | null>(null);
  const [doneSkills, setDoneSkills] = useState<ReadonlySet<string>>(new Set());

  // The module is opt-in: reads are skipped entirely while it is disabled.
  const hubSettings = useQuery({
    queryKey: queryKeys.hubSettings,
    queryFn: () => hubSettingsApi.get()
  });
  const learningsEnabled = hubSettings.data?.learningsEnabled ?? true;

  const reflection = useQuery({
    queryKey: queryKeys.learningsReflect,
    queryFn: () => learningsApi.getReflection(),
    enabled: learningsEnabled
  });

  const library = useQuery({
    queryKey: queryKeys.library,
    queryFn: () => libraryApi.getAll(),
    enabled: learningsEnabled
  });

  const timeline = useQuery({
    queryKey: queryKeys.learningsTimeline,
    queryFn: () => learningsApi.getTimeline(),
    enabled: learningsEnabled
  });

  const hubSkills = useMemo(
    () => new Set((library.data ?? []).filter((asset) => asset.kind === 'skills').map((asset) => asset.name)),
    [library.data]
  );

  const hubSkillNames = useMemo(() => [...hubSkills].sort((a, b) => a.localeCompare(b)), [hubSkills]);

  const openReportsBySkill = useMemo(() => {
    const events = timeline.data?.events ?? [];
    const map = new Map<string, ReturnType<typeof selectOpenReports>>();
    for (const entry of reflection.data?.skills ?? []) {
      map.set(entry.skill, selectOpenReports(events, entry));
    }
    return map;
  }, [timeline.data, reflection.data]);

  const grouped = useMemo(() => groupReflections(reflection.data?.skills ?? []), [reflection.data]);
  const openCount = grouped.open.length;

  const capture = useMutation({
    mutationFn: async () => {
      return learningsApi.capture({ type: eventType, skill: skill.trim(), summary: summary.trim() });
    },
    onSuccess: () => {
      setSkill('');
      setSummary('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.learningsReflect });
      void queryClient.invalidateQueries({ queryKey: queryKeys.learningsTimeline });
      toast.success('Event logged');
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Unable to log event'));
    }
  });

  const startPreview = (skill?: string) => {
    if (skill) {
      setPreviewScope(skill);
      fold.preview.mutate({ skill }, {
        onSuccess: (result) => {
          setPreview(result);
          setDoneSkills(new Set());
          setPreviewOpen(true);
        }
      });
      return;
    }
    // Bulk path: open instantly and stream one dry-run per skill so outcomes
    // land progressively instead of behind one long blocking request.
    const names = grouped.open.map((entry) => entry.skill);
    if (names.length === 0) {
      return;
    }
    const first = names.find((name) => name === selectedSkill);
    const ordered = first ? [first, ...names.filter((name) => name !== first)] : names;
    setPreviewScope(null);
    setPreview(null);
    setDoneSkills(new Set());
    progressive.start(ordered);
    setPreviewOpen(true);
  };

  const applySkill = (name: string) => {
    fold.apply.mutate({ skill: name }, { onSuccess: () => setDoneSkills((prev) => new Set(prev).add(name)) });
  };

  const applyAll = () => {
    fold.apply.mutate(previewScope ? { skill: previewScope } : {}, { onSuccess: () => setPreviewOpen(false) });
  };

  if (hubSettings.data && !learningsEnabled) {
    return (
      <EmptyState
        action={
          <Link className={buttonVariants({ variant: 'secondary', size: 'sm' })} to="/settings">
            Open Settings
          </Link>
        }
        description="The learnings module is turned off for this hub. Enable it under Settings to capture events and fold them into skills."
        title="Learnings is disabled"
      />
    );
  }

  if (reflection.isLoading) {
    return <PageSkeleton variant="dashboard" />;
  }

  if (reflection.isError) {
    return (
      <EmptyState
        action={
          <Button onClick={() => void reflection.refetch()} size="sm" variant="secondary">
            Retry
          </Button>
        }
        description="Learnings are temporarily unavailable."
        title="Unable to load learnings"
      />
    );
  }

  const report = reflection.data;
  const totalEvents = report?.totalEvents ?? 0;
  const canSubmit = Boolean(skill.trim()) && Boolean(summary.trim());

  return (
    <section className="mx-auto grid w-full max-w-5xl gap-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Learnings</h1>
          <p className="max-w-2xl text-sm leading-5 text-muted-foreground">
            Field reports your editors captured, grouped per skill. Review applies the findings back into
            the skill.
          </p>
        </div>
        {openCount > 0 ? (
          <Button onClick={() => startPreview()} size="sm">
            Review &amp; apply ({openCount})
          </Button>
        ) : null}
      </header>

      {totalEvents === 0 ? (
        <EmptyState
          description="No events captured yet. Log one below, or run chain capture --event <type> --skill <slug> --summary ‘<text>’ from a terminal."
          title="No learnings yet"
        />
      ) : (
        (() => {
          const skills = report!.skills;
          const active = skills.find((s) => s.skill === selectedSkill) ?? grouped.open[0] ?? skills[0];
          return (
            <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
              <SkillCollectionList
                open={grouped.open}
                quiet={grouped.quiet}
                hubSkills={hubSkills}
                activeSkill={active.skill}
                onSelect={setSelectedSkill}
              />
              <div className="animate-[fade-up_200ms_ease-out_both]" key={active.skill}>
                <SkillReflectionCard
                  skill={active}
                  inHub={hubSkills.has(active.skill)}
                  openReports={openReportsBySkill.get(active.skill) ?? []}
                  pendingCount={openReportCount(active)}
                  onDismiss={() => resolve.dismiss(active.skill)}
                  dismissing={resolve.isSkillPending(active.skill)}
                  onReview={() => startPreview(active.skill)}
                  reviewing={fold.preview.isPending && fold.preview.variables?.skill === active.skill}
                />
              </div>
            </div>
          );
        })()
      )}

      <Card>
        <CardHeader>
          <CardTitle>Log an event</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-[9rem_1fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSubmit) {
                return;
              }
              capture.mutate();
            }}
          >
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Event type</span>
              <Select
                aria-label="Event type"
                onChange={(event) => setEventType(event.target.value as CaptureEventType)}
                value={eventType}
              >
                {EVENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Skill</span>
              <Input
                aria-label="Skill"
                list="learnings-hub-skills"
                onChange={(event) => setSkill(event.target.value)}
                placeholder="Pick a skill or type a slug"
                value={skill}
              />
              <datalist id="learnings-hub-skills">
                {hubSkillNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <Button
              className="sm:row-span-1"
              disabled={!canSubmit}
              loading={capture.isPending}
              type="submit"
            >
              {capture.isPending ? 'Logging…' : 'Log event'}
            </Button>
            <label className="grid gap-1.5 sm:col-span-3">
              <span className="text-xs font-medium text-muted-foreground">What happened</span>
              <Textarea
                aria-label="What happened"
                onChange={(event) => setSummary(event.target.value)}
                placeholder="One line about what the skill should learn"
                value={summary}
              />
            </label>
          </form>
        </CardContent>
      </Card>

      <ContributionsCard />
      <FoldHistoryCard />

      <FoldPreviewDialog
        applying={fold.apply.isPending}
        applyingSkill={fold.apply.variables?.skill ?? null}
        doneSkills={doneSkills}
        onApplyAll={applyAll}
        onApplySkill={applySkill}
        onMarkAddressed={(name) => resolve.dismiss(name)}
        onOpenChange={(open) => {
          setPreviewOpen(open);
          if (!open) {
            progressive.cancel();
          }
        }}
        open={previewOpen}
        pendingSkills={preview ? [] : progressive.pendingSkills}
        results={preview?.results ?? progressive.results}
        running={!preview && progressive.running}
      />
    </section>
  );
}
