import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { Table } from '../Table';
import type { TableColumn } from '../Table.types';

// A pinned first column stays opaque on a hovered row, so the columns scrolled under it never show
// through the hover tint.

interface Row {
  id: string;
  name: string;
  folder: string;
}

const COLUMNS: TableColumn<Row>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name, pinned: true },
  { key: 'folder', header: 'Folder', cell: (r) => r.folder },
];

/** The injected CSS rules whose selector mentions every part. */
function rulesFor(...parts: string[]): string[] {
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
    .filter((text) => parts.every((part) => text.includes(part)));
}

describe('Table pinned column', () => {
  it('lays the hover tint over a solid fill on the pinned cell', () => {
    renderMaker(
      <Table
        caption="Prompts"
        columns={COLUMNS}
        rows={[{ id: 'a', name: 'Lumen', folder: 'Onboarding' }]}
        getRowId={(r) => r.id}
        onRowClick={() => undefined}
      />,
    );
    const rules = rulesFor(':hover', 'data-pinned');
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.join('\n')).toMatch(/linear-gradient\([^;]+\),\s*#[0-9A-Fa-f]{6}/);
  });
});
