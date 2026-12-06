'use client';

import * as React from 'react';
import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from './dialog.js';

export interface CommandItemEntry {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ReadonlyArray<CommandItemEntry>;
}

export function CommandPalette({ open, onOpenChange, items }: CommandPaletteProps) {
  const groups = React.useMemo(() => {
    const map = new Map<string, CommandItemEntry[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 max-w-lg">
        <DialogTitle className="sr-only">Workspace command menu</DialogTitle>
        <Command className="flex flex-col bg-[var(--bg-surface)] text-[var(--text-primary)]">
          <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-4">
            <Search className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            <Command.Input
              placeholder="Search workspace actions"
              className="h-11 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
          <Command.List className="max-h-72 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-[var(--text-muted)]">
              No matching command
            </Command.Empty>
            {groups.map(([groupName, entries]) => (
              <Command.Group
                key={groupName}
                heading={groupName}
                className="px-1 py-1.5 text-xs font-medium text-[var(--text-muted)]"
              >
                {entries.map((entry) => (
                  <Command.Item
                    key={entry.id}
                    value={`${entry.group} ${entry.label}`}
                    onSelect={() => {
                      entry.onSelect();
                      onOpenChange(false);
                    }}
                    className="mt-0.5 flex cursor-pointer items-center justify-between rounded-[8px] px-3 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
                  >
                    <span>{entry.label}</span>
                    {entry.shortcut && (
                      <kbd className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                        {entry.shortcut}
                      </kbd>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
