import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <Card className={cn('mx-auto w-full max-w-3xl p-4', className)}>
      <div className="grid gap-2">
        <div className="grid gap-1">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="text-sm leading-5 text-muted-foreground">{description}</p>
        </div>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </Card>
  );
}
