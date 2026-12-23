import {
  type IncomingModule,
  type ItemValues,
  type StoredItem,
  type StoredModule,
} from './values.js';

export interface PlacedModule {
  id: string;
  title: string;
  position: number;
}

export interface PlacedItem extends ItemValues {
  id: string;
  moduleId: string;
  position: number;
  libraryItemId?: string;
}

interface Changes<Row> {
  added: Row[];
  /** Kept under its id, with something new: what it holds, its place, or its module. */
  changed: Row[];
  removed: string[];
}

/** What to write so the stored modules become the ones sent. Rows that stay as they are are left out. */
export interface ModulePlan {
  modules: Changes<PlacedModule>;
  items: Changes<PlacedItem>;
}

/** Ids that were sent but are not this course's, or were sent twice. */
export interface UnknownIds {
  unknown: string[];
}

export interface ModuleCounts {
  modulesAdded: number;
  modulesChanged: number;
  modulesRemoved: number;
  itemsAdded: number;
  itemsChanged: number;
  itemsRemoved: number;
}

interface Sent<Row> {
  row: Row;
  /** The author sent its id: it must be one the course has. */
  kept: boolean;
}

type NewId = () => string;

const MODULE_FIELDS = ['title', 'position'] as const;
const ITEM_FIELDS = [
  'moduleId',
  'position',
  'kind',
  'title',
  'description',
  'contentUrl',
  'completionRule',
  'completionPercent',
  'durationSeconds',
  'launchTargetId',
] as const;

const itemValues = ({ id: _id, ...values }: StoredItem | (ItemValues & { id?: string })) => values;

function placedNow(stored: readonly StoredModule[]) {
  const modules = new Map<string, PlacedModule>();
  const items = new Map<string, PlacedItem>();
  stored.forEach(({ id, title, items: held }, position) => {
    modules.set(id, { id, title, position });
    held.forEach((item, place) => {
      items.set(item.id, { ...itemValues(item), id: item.id, moduleId: id, position: place });
    });
  });
  return { modules, items };
}

function placedAs(incoming: readonly IncomingModule[], newId: NewId) {
  const modules: Sent<PlacedModule>[] = [];
  const items: Sent<PlacedItem>[] = [];
  incoming.forEach((module, position) => {
    const moduleId = module.id ?? newId();
    modules.push({
      row: { id: moduleId, title: module.title, position },
      kept: module.id !== undefined,
    });
    module.items.forEach((item, place) => {
      const row = { ...itemValues(item), id: item.id ?? newId(), moduleId, position: place };
      items.push({ row, kept: item.id !== undefined });
    });
  });
  return { modules, items };
}

function unknownIn<Row extends { id: string }>(sent: Sent<Row>[], known: Map<string, Row>) {
  const seen = new Set<string>();
  const unknown = new Set<string>();
  for (const { row } of sent.filter((each) => each.kept)) {
    if (!known.has(row.id) || seen.has(row.id)) {
      unknown.add(row.id);
    }
    seen.add(row.id);
  }
  return [...unknown];
}

function changesOf<Row extends { id: string }>(
  before: Map<string, Row>,
  after: Sent<Row>[],
  fields: readonly (keyof Row)[],
): Changes<Row> {
  const differs = (row: Row): boolean => {
    const was = before.get(row.id) as Row;
    return fields.some((field) => was[field] !== row[field]);
  };
  const staying = new Set(after.filter((each) => each.kept).map((each) => each.row.id));
  return {
    added: after.filter((each) => !each.kept).map((each) => each.row),
    changed: after.filter((each) => each.kept && differs(each.row)).map((each) => each.row),
    removed: [...before.keys()].filter((id) => !staying.has(id)),
  };
}

/** Compares the modules sent with the ones stored. Order follows the list that was sent. */
export function planModules(
  stored: readonly StoredModule[],
  incoming: readonly IncomingModule[],
  newId: NewId = () => crypto.randomUUID(),
): ModulePlan | UnknownIds {
  const before = placedNow(stored);
  const after = placedAs(incoming, newId);
  const unknown = [
    ...unknownIn(after.modules, before.modules),
    ...unknownIn(after.items, before.items),
  ];
  if (unknown.length > 0) {
    return { unknown };
  }
  return {
    modules: changesOf(before.modules, after.modules, MODULE_FIELDS),
    items: changesOf(before.items, after.items, ITEM_FIELDS),
  };
}

export const countsOf = ({ modules, items }: ModulePlan): ModuleCounts => ({
  modulesAdded: modules.added.length,
  modulesChanged: modules.changed.length,
  modulesRemoved: modules.removed.length,
  itemsAdded: items.added.length,
  itemsChanged: items.changed.length,
  itemsRemoved: items.removed.length,
});

export const isUnchanged = (plan: ModulePlan): boolean =>
  Object.values(countsOf(plan)).every((count) => count === 0);
