import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SkillUpdateDialog, type SkillUpdateItem } from './SkillUpdateMenu';

const sampleItems: SkillUpdateItem[] = [
  { name: 'agent-browser', currentSha: '1cc1952abc', latestSha: '1fde6b9def' },
  { name: 'better-accessibility', currentSha: 'a72290d111', latestSha: '672ae44222' },
  { name: 'code-review', currentSha: '5863806333', latestSha: 'abeeaf9444' },
  { name: 'cro-methodology', currentSha: 'd8d5d75555', latestSha: 'c526558666' },
  { name: 'debugging-and-error-recovery', currentSha: '301b02b777', latestSha: '8c99fa3888' }
];

describe('SkillUpdateDialog', () => {
  it('renders a tooltip trigger button when there are no updates', () => {
    const onUpdateSkills = vi.fn();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={[]}
        onUpdateSkill={vi.fn()}
        onUpdateSkills={onUpdateSkills}
      />
    );

    const button = screen.getByRole('button', { name: 'Update skills' });
    expect(button).toBeInTheDocument();
  });

  it('renders update button with count and opens modal on click', async () => {
    const user = userEvent.setup();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={sampleItems}
        onUpdateSkill={vi.fn()}
        onUpdateSkills={vi.fn()}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Update (5)' });
    expect(trigger).toBeInTheDocument();

    await user.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Available skill updates')).toBeInTheDocument();
    expect(screen.getByText('5 skills have updates available from upstream.')).toBeInTheDocument();
    expect(screen.getByText('agent-browser')).toBeInTheDocument();
    expect(screen.getByText('1cc1952 → 1fde6b9')).toBeInTheDocument();
  });

  it('filters skills using the search input', async () => {
    const user = userEvent.setup();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={sampleItems}
        onUpdateSkill={vi.fn()}
        onUpdateSkills={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Update (5)' }));

    const searchInput = screen.getByPlaceholderText('Search updates…');
    await user.type(searchInput, 'accessibility');

    expect(screen.getByText('better-accessibility')).toBeInTheDocument();
    expect(screen.queryByText('agent-browser')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 5')).toBeInTheDocument();
  });

  it('calls onUpdateSkill and closes modal when clicking individual update', async () => {
    const user = userEvent.setup();
    const onUpdateSkill = vi.fn();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={sampleItems}
        onUpdateSkill={onUpdateSkill}
        onUpdateSkills={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Update (5)' }));

    const updateButtons = screen.getAllByRole('button', { name: 'Update' });
    await user.click(updateButtons[0]);

    expect(onUpdateSkill).toHaveBeenCalledWith('agent-browser');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onUpdateSkills and closes modal when clicking Update all', async () => {
    const user = userEvent.setup();
    const onUpdateSkills = vi.fn();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={sampleItems}
        onUpdateSkill={vi.fn()}
        onUpdateSkills={onUpdateSkills}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Update (5)' }));

    const updateAllButton = screen.getByRole('button', { name: 'Update all (5)' });
    await user.click(updateAllButton);

    expect(onUpdateSkills).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes modal when clicking Cancel', async () => {
    const user = userEvent.setup();
    render(
      <SkillUpdateDialog
        isCompact={false}
        isUpdatingSkills={false}
        items={sampleItems}
        onUpdateSkill={vi.fn()}
        onUpdateSkills={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Update (5)' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
