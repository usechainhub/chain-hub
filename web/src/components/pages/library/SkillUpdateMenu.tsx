import { useState, useMemo } from 'react';
import { RefreshCw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface SkillUpdateItem {
  name: string;
  currentSha?: string | null;
  latestSha?: string | null;
}

function shortSha(sha: string | null | undefined): string {
  return sha ? sha.slice(0, 7) : '…';
}

export function SkillUpdateDialog({
  items,
  isCompact,
  isUpdatingSkills,
  onUpdateSkill,
  onUpdateSkills
}: {
  items: SkillUpdateItem[];
  isCompact: boolean;
  isUpdatingSkills: boolean;
  onUpdateSkill: (name: string) => void;
  onUpdateSkills: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const count = items.length;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchFilter('');
    }
  };

  const filteredItems = useMemo(() => {
    const query = searchFilter.trim().toLowerCase();
    if (!query) {
      return items;
    }
    return items.filter((item) => item.name.toLowerCase().includes(query));
  }, [items, searchFilter]);

  if (count === 0) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={isUpdatingSkills ? 'Updating skills' : 'Update skills'}
              disabled={isUpdatingSkills}
              onClick={onUpdateSkills}
              size="icon-sm"
              variant="secondary"
            >
              <RefreshCw className={cn('size-4', isUpdatingSkills && 'animate-spin')} />
            </Button>
          }
        />
        <TooltipContent>{isUpdatingSkills ? 'Updating…' : 'Update skills'}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <>
      {isCompact ? (
        <Button
          aria-label={isUpdatingSkills ? 'Updating skills' : `Update ${count} skills`}
          disabled={isUpdatingSkills}
          onClick={() => handleOpenChange(true)}
          size="sm"
          variant="secondary"
        >
          <RefreshCw className={cn('size-4', isUpdatingSkills && 'animate-spin')} />
          <span className="tabular-nums">{count}</span>
        </Button>
      ) : (
        <Button
          disabled={isUpdatingSkills}
          onClick={() => handleOpenChange(true)}
          size="sm"
          variant="secondary"
        >
          <RefreshCw className={cn('size-4', isUpdatingSkills && 'animate-spin')} />
          {isUpdatingSkills ? 'Updating…' : `Update (${count})`}
        </Button>
      )}

      <Dialog onOpenChange={handleOpenChange} open={open}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Available skill updates</DialogTitle>
            <DialogDescription>
              {count} {count === 1 ? 'skill has an update' : 'skills have updates'} available from upstream.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            {count > 4 ? (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search updates…"
                  value={searchFilter}
                />
              </div>
            ) : null}

            <ul className="grid max-h-[50vh] gap-1.5 overflow-y-auto pr-1">
              {filteredItems.length === 0 ? (
                <li className="py-8 text-center text-sm text-muted-foreground">
                  No updates match &ldquo;{searchFilter}&rdquo;
                </li>
              ) : (
                filteredItems.map((item) => (
                  <li
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-3 transition-colors hover:bg-muted/40"
                    key={item.name}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {shortSha(item.currentSha)} → {shortSha(item.latestSha)}
                      </p>
                    </div>
                    <Button
                      disabled={isUpdatingSkills}
                      onClick={() => {
                        onUpdateSkill(item.name);
                        handleOpenChange(false);
                      }}
                      size="sm"
                      variant="secondary"
                    >
                      Update
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </DialogBody>
          <DialogFooter className="flex items-center justify-between gap-2 border-t border-border pt-4 sm:pt-4">
            <span className="text-xs text-muted-foreground">
              {searchFilter && filteredItems.length !== count
                ? `Showing ${filteredItems.length} of ${count}`
                : `${count} available`}
            </span>
            <div className="flex items-center gap-2">
              <Button onClick={() => handleOpenChange(false)} variant="outline">
                Cancel
              </Button>
              <Button
                disabled={isUpdatingSkills || count === 0}
                onClick={() => {
                  onUpdateSkills();
                  handleOpenChange(false);
                }}
              >
                <RefreshCw className={cn('size-4', isUpdatingSkills && 'animate-spin')} />
                Update all ({count})
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const SkillUpdateMenu = SkillUpdateDialog;
