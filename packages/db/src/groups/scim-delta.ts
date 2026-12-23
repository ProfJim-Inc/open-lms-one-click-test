export interface ScimMemberEdit {
  op: 'add' | 'replace' | 'remove';
  ids: string[];
}

// A later removal cannot skip the checks on an earlier addition. Include cancelled additions
// in both batches, but audit only net changes and leave existing membership timestamps alone.
export function memberDelta(current: string[], edits: ScimMemberEdit[]) {
  const before = new Set(current);
  const after = new Set(current);
  const requested = new Set<string>();
  for (const edit of edits) {
    if (edit.op === 'replace') {
      after.clear();
    }
    for (const value of edit.ids) {
      const id = value.toLowerCase();
      if (edit.op === 'remove') {
        after.delete(id);
      } else {
        after.add(id);
        requested.add(id);
      }
    }
  }
  const add = [...requested].filter((id) => !before.has(id));
  const remove = [...current, ...add].filter((id) => !after.has(id));
  return {
    add,
    remove,
    added: add.filter((id) => after.has(id)).length,
    removed: remove.filter((id) => before.has(id)).length,
  };
}
