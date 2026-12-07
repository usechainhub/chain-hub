import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import { toast } from 'sonner';

import { ensureExplicitDescription, listAssetCompatIssues } from '@chain-hub/contracts';
import { libraryApi } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type {
  AssetDetail,
  AssetKind,
  AuditAssetResult,
  ClassifyAssetResult,
  SkillFileEntry,
  SkillLockEntry
} from '@/types';
import { AssetDetailActions } from './AssetDetailActions';
import { AssetInfoStack } from './AssetInfoStack';
import { AssetFileTabs } from './AssetFileTabs';
import { AssetSidecarEditor } from './AssetSidecarEditor';
import { AssetRenameTitle } from './AssetRenameTitle';
import { contentForClipboard, KIND_META } from './asset-helpers';

const MarkdownSourceEditor = React.lazy(async () => {
  const module = await import('@/components/common/MarkdownSourceEditor');
  return { default: module.MarkdownSourceEditor };
});

interface AssetDetailPanelProps {
  selected: { kind: AssetKind; name: string };
  securityScan?: AssetDetail['securityScan'] | null;
  isRescanning: boolean;
  onRescan: () => void;
  author: string | null | undefined;
  provenance: SkillLockEntry | null | undefined;
  isUpstreamSkill: boolean;
  upstreamBrowseUrl: string | null;
  editorContent: string;
  onEditorChange: (value: string) => void;
  onBack: () => void;
  /** True when this panel was deep-linked from Learnings, so it offers a way back. */
  fromLearnings?: boolean;
  onSave: () => void;
  isSaving: boolean;
  onRename: (nextName: string) => void;
  isRenaming: boolean;
  onFork: () => void;
  isForking: boolean;
  onUpdateFromSource: () => void;
  isUpdating: boolean;
  updateAvailable: boolean;
  onRequestDelete: () => void;
  isDeleting: boolean;
  onFixDescriptionWithAi: () => void;
  isFixingDescriptionWithAi: boolean;
  onForkAndFixHeading: () => void;
  isForkingAndFixingHeading: boolean;
  onForkAndFixWithAi: () => void;
  isForkingAndFixingWithAi: boolean;
  kindAssessment: ClassifyAssetResult | null;
  onReassessKind: () => void;
  isReassessing: boolean;
  onConvertKind: (toKind: AssetKind) => void;
  isConverting: boolean;
  assetAudit: AuditAssetResult | null;
  onAuditAsset: () => void;
  isAuditing: boolean;
  onImproveAsset: () => void;
  isImproving: boolean;
  skillFiles: SkillFileEntry[];
  onPreviewFile?: (path: string) => void;
  activeFile?: string;
  onSelectFile?: (path: string) => void;
  onOpenFileManager?: () => void;
  onRetryCheck?: () => void;
  isRetryingCheck?: boolean;
  onRelink?: () => void;
  onUnlink?: () => void;
  isUnlinking?: boolean;
}

export function AssetDetailPanel({
  selected,
  securityScan,
  isRescanning,
  onRescan,
  author,
  provenance,
  isUpstreamSkill,
  upstreamBrowseUrl,
  editorContent,
  onEditorChange,
  onBack,
  fromLearnings,
  onSave,
  isSaving,
  onRename,
  isRenaming,
  onFork,
  isForking,
  onUpdateFromSource,
  isUpdating,
  updateAvailable,
  onRequestDelete,
  isDeleting,
  onFixDescriptionWithAi,
  isFixingDescriptionWithAi,
  onForkAndFixHeading,
  isForkingAndFixingHeading,
  onForkAndFixWithAi,
  isForkingAndFixingWithAi,
  kindAssessment,
  onReassessKind,
  isReassessing,
  onConvertKind,
  isConverting,
  assetAudit,
  onAuditAsset,
  isAuditing,
  onImproveAsset,
  isImproving,
  skillFiles,
  onPreviewFile: _onPreviewFile,
  activeFile: propActiveFile,
  onSelectFile: propOnSelectFile,
  onOpenFileManager,
  onRetryCheck,
  isRetryingCheck = false,
  onRelink,
  onUnlink,
  isUnlinking = false
}: AssetDetailPanelProps) {
  const [copied, setCopied] = useState(false);
  const [isRenamingUi, setIsRenamingUi] = useState(false);
  const [renameValue, setRenameValue] = useState(selected.name);
  const [activeTab, setActiveTab] = useState<'SKILL.md' | string>(propActiveFile ?? 'SKILL.md');
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [isFilesMenuOpen, setIsFilesMenuOpen] = useState(false);
  const [fileSearch, setFileSearch] = useState('');
  const filesMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (propActiveFile) {
      setActiveTab(propActiveFile);
      if (propActiveFile !== 'SKILL.md') {
        setOpenTabs((prev) => (prev.includes(propActiveFile) ? prev : [...prev, propActiveFile]));
      }
    }
  }, [propActiveFile]);

  const nonDirectoryFiles = useMemo(
    () => skillFiles.filter((file) => !file.isDirectory),
    [skillFiles]
  );

  const filteredFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    if (!q) return nonDirectoryFiles;
    return nonDirectoryFiles.filter((file) => file.path.toLowerCase().includes(q));
  }, [nonDirectoryFiles, fileSearch]);

  const isSidecarActive = selected.kind === 'skills' && activeTab !== 'SKILL.md';
  const sidecarQuery = useQuery({
    queryKey: ['library', 'skill-file', selected.name, activeTab],
    queryFn: () => libraryApi.getSkillFile(selected.name, activeTab),
    enabled: isSidecarActive
  });

  const isPrompt = selected.kind === 'prompts';
  const canRename = !isUpstreamSkill;
  const compatIssues = useMemo(
    () => listAssetCompatIssues(selected.kind, editorContent),
    [selected.kind, editorContent]
  );
  const blockingCompatIssue = compatIssues.find((issue) => issue.severity === 'error') ?? null;
  const canSave = !isUpstreamSkill && !isSaving && !blockingCompatIssue;

  useEffect(() => {
    setRenameValue(selected.name);
    setIsRenamingUi(false);
    setActiveTab('SKILL.md');
    setOpenTabs([]);
    setIsFilesMenuOpen(false);
    setFileSearch('');
  }, [selected.kind, selected.name]);

  useEffect(() => {
    if (!isFilesMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (filesMenuRef.current && !filesMenuRef.current.contains(event.target as Node)) {
        setIsFilesMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isFilesMenuOpen]);

  function handleOpenFile(filePath: string) {
    if (!openTabs.includes(filePath)) {
      setOpenTabs((prev) => [...prev, filePath]);
    }
    setActiveTab(filePath);
    propOnSelectFile?.(filePath);
    setIsFilesMenuOpen(false);
    setFileSearch('');
  }

  function handleCloseTab(filePath: string, event: React.MouseEvent) {
    event.stopPropagation();
    const nextTabs = openTabs.filter((p) => p !== filePath);
    setOpenTabs(nextTabs);
    if (activeTab === filePath) {
      setActiveTab('SKILL.md');
      propOnSelectFile?.('SKILL.md');
    }
  }

  function handleFixDescription() {
    const next = ensureExplicitDescription(editorContent, selected.name);
    onEditorChange(next);
    toast.success('Added description from heading — save to apply');
  }

  function handleSave() {
    if (blockingCompatIssue) {
      toast.error(blockingCompatIssue.message);
      return;
    }
    onSave();
  }

  async function handleCopy() {
    const text = isSidecarActive
      ? sidecarQuery.data?.content ?? ''
      : contentForClipboard(editorContent, selected.kind).trim();

    if (!text) {
      toast.error(isPrompt ? 'Nothing to copy yet' : 'Content is empty');
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(
        isSidecarActive ? `Copied ${activeTab}` : isPrompt ? 'Prompt copied' : 'Content copied'
      );
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  function submitRename() {
    const next = renameValue.trim();
    if (!next || next === selected.name) {
      setIsRenamingUi(false);
      setRenameValue(selected.name);
      return;
    }
    onRename(next);
  }

  const recommendedLabel = kindAssessment
    ? (KIND_META[kindAssessment.recommendedKind]?.label ?? kindAssessment.recommendedKind)
    : null;
  const canConvert =
    !isUpstreamSkill &&
    kindAssessment !== null &&
    !kindAssessment.matchesCurrent;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        onBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  return (
    <Card
      className={cn(
        'fixed inset-0 z-40 flex min-w-0 flex-col overflow-hidden rounded-none border-0 bg-card',
        'animate-[fade-up_200ms_ease-out_both]',
        'xl:static xl:z-auto xl:rounded-xl xl:border xl:border-border xl:bg-card'
      )}
    >
      <CardHeader>
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Button
            className="-ml-1.5 shrink-0 gap-1 px-2 text-muted-foreground hover:text-foreground"
            onClick={onBack}
            size="sm"
            title="Back to the full asset list (Esc)"
            type="button"
            variant="ghost"
          >
            <ArrowLeft className="size-4" />
            <span className="hidden xl:inline">Back to assets</span>
            <span className="sr-only xl:hidden">Back to assets</span>
          </Button>
          <div className="grid min-w-0 flex-1 gap-1">
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
              <button
                className="shrink-0 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={onBack}
                type="button"
              >
                Assets
              </button>
              <span aria-hidden className="shrink-0">/</span>
              <Link
                className="shrink-0 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                to={`/library?kind=${selected.kind}`}
              >
                {KIND_META[selected.kind]?.plural ?? selected.kind}
              </Link>
              <span aria-hidden className="shrink-0">/</span>
              <span className="truncate text-foreground/80" title={selected.name}>
                {selected.name}
              </span>
            </nav>
            <AssetRenameTitle
              canRename={canRename}
              isRenaming={isRenaming}
              isRenamingUi={isRenamingUi}
              name={selected.name}
              onCancelRename={() => {
                setIsRenamingUi(false);
                setRenameValue(selected.name);
              }}
              onRenameValueChange={setRenameValue}
              onStartRename={() => {
                setRenameValue(selected.name);
                setIsRenamingUi(true);
              }}
              onSubmitRename={submitRename}
              renameValue={renameValue}
            />
            <p className="text-xs text-muted-foreground">
              {isUpstreamSkill ? `Viewing upstream ${selected.kind}` : `Editing ${selected.kind}`}
              {isRenaming ? ' · Renaming…' : null}
            </p>
            {author ? <p className="text-xs text-muted-foreground">Author · {author}</p> : null}
            {fromLearnings ? (
              <Link
                className="flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                to="/learnings"
              >
                <ArrowLeft aria-hidden className="size-3" />
                Back to Learnings
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="accent">{selected.kind}</Badge>
          <Button
            className="hidden xl:inline-flex"
            onClick={onBack}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <X className="size-4" />
            <span className="sr-only">Close details panel</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid flex-1 grid-rows-[minmax(0,auto)_1fr_auto] gap-4 overflow-hidden">
        <AssetInfoStack
          assetAudit={assetAudit}
          blockingCompatIssue={blockingCompatIssue}
          canConvert={canConvert}
          hasEditorContent={Boolean(editorContent.trim())}
          isAuditing={isAuditing}
          isConverting={isConverting}
          isFixingDescriptionWithAi={isFixingDescriptionWithAi}
          isForkingAndFixingHeading={isForkingAndFixingHeading}
          isForkingAndFixingWithAi={isForkingAndFixingWithAi}
          isImproving={isImproving}
          isRetryingCheck={isRetryingCheck}
          isUnlinking={isUnlinking}
          isUpstreamSkill={isUpstreamSkill}
          kindAssessment={kindAssessment}
          nonDirectoryFiles={nonDirectoryFiles}
          onConvertKind={onConvertKind}
          onFixDescriptionWithAi={onFixDescriptionWithAi}
          onFixFromHeading={handleFixDescription}
          onForkAndFixHeading={onForkAndFixHeading}
          onForkAndFixWithAi={onForkAndFixWithAi}
          onImproveAsset={onImproveAsset}
          onOpenFileManager={onOpenFileManager}
          onRelink={onRelink}
          onRetryCheck={onRetryCheck}
          isRescanning={isRescanning}
          onRescan={onRescan}
          onToggleFilesMenu={() => setIsFilesMenuOpen((prev) => !prev)}
          onUnlink={onUnlink}
          provenance={provenance}
          securityScan={securityScan}
          recommendedLabel={recommendedLabel}
          selected={selected}
          updateAvailable={updateAvailable}
          upstreamBrowseUrl={upstreamBrowseUrl}
        />
        <div className="flex min-h-0 flex-col">
          {selected.kind === 'skills' && nonDirectoryFiles.length > 0 ? (
            <AssetFileTabs
              activeTab={activeTab}
              fileSearch={fileSearch}
              filesMenuRef={filesMenuRef}
              filteredFiles={filteredFiles}
              isFilesMenuOpen={isFilesMenuOpen}
              nonDirectoryFiles={nonDirectoryFiles}
              onCloseTab={handleCloseTab}
              onFileSearchChange={setFileSearch}
              onOpenFile={handleOpenFile}
              onSelectTab={setActiveTab}
              onToggleFilesMenu={() => setIsFilesMenuOpen((prev) => !prev)}
              openTabs={openTabs}
            />
          ) : null}

          <div className="min-h-0 flex-1">
            {isSidecarActive ? (
              <AssetSidecarEditor
                activeTab={activeTab}
                data={sidecarQuery.data}
                isError={sidecarQuery.isError}
                isLoading={sidecarQuery.isLoading}
                onBack={() => setActiveTab('SKILL.md')}
              />
            ) : (
              <Suspense fallback={<Skeleton className="h-full min-h-50 w-full rounded-xl" />}>
                <MarkdownSourceEditor
                  aria-label={
                    isUpstreamSkill ? `View ${selected.kind} ${selected.name}` : `Edit ${selected.kind} ${selected.name}`
                  }
                  onChange={onEditorChange}
                  onSave={() => {
                    if (canSave) {
                      handleSave();
                    }
                  }}
                  readOnly={isUpstreamSkill}
                  value={editorContent}
                />
              </Suspense>
            )}
          </div>
        </div>
        <AssetDetailActions
          canSave={canSave}
          copied={copied}
          hasContent={Boolean(editorContent.trim())}
          isAuditing={isAuditing}
          isDeleting={isDeleting}
          isForking={isForking}
          isPrompt={isPrompt}
          isReassessing={isReassessing}
          isSaving={isSaving}
          isSidecarActive={isSidecarActive}
          isUpdating={isUpdating}
          isUpstreamSkill={isUpstreamSkill}
          kind={selected.kind}
          onAuditAsset={onAuditAsset}
          onBackToMain={() => setActiveTab('SKILL.md')}
          onCopy={() => {
            void handleCopy();
          }}
          onFork={onFork}
          onReassessKind={onReassessKind}
          onRequestDelete={onRequestDelete}
          onSave={handleSave}
          onUpdateFromSource={onUpdateFromSource}
          updateAvailable={updateAvailable}
          upstreamBrowseUrl={upstreamBrowseUrl}
        />
      </CardContent>
    </Card>
  );
}
