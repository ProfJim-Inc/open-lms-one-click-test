import { z } from 'zod';
import { Content } from '../../../../_api/course-shape';
import type { Edit } from './edit';
import { forgetKept, keep, readKept } from './kept';

const Text = z.string();
const Id = Text.nullable();

const Item = z.object({
  key: Text,
  id: Id,
  title: Text,
  description: Text.nullable(),
  content: Content,
  started: z.boolean(),
  libraryItemId: Text.optional(),
});
const Module = z.object({ key: Text, id: Id, title: Text, items: z.array(Item) });
const Home = z.object({ key: Text, title: Text });
const Index = z.int().min(0);

const Change = z.discriminatedUnion('do', [
  z.object({ do: z.literal('add_module'), module: Module }),
  z.object({ do: z.literal('rename_module'), key: Text, title: Text }),
  z.object({ do: z.literal('move_module'), key: Text, index: Index }),
  z.object({ do: z.literal('remove_module'), key: Text, holding: z.array(Item) }),
  z.object({ do: z.literal('add_item'), home: Home, item: Item }),
  z.object({ do: z.literal('change_item'), home: Home, item: Item }),
  z.object({
    do: z.literal('move_item'),
    key: Text,
    place: z.object({ moduleKey: Text, index: Index }),
  }),
  z.object({ do: z.literal('remove_item'), item: Item }),
]);

const Draft = z.array(Module);

/** The changing of a course's modules, as this tab keeps it. */
export const KeptEdit = z.object({
  base: Draft,
  revision: Index,
  draft: Draft,
  log: z.array(Change),
  sent: z.array(z.object({ draft: Draft, since: z.array(Change) })),
}) satisfies z.ZodType<Edit>;

const Shape = z.object({ owner: Text, courseId: Text, edit: KeptEdit });

/** One course at a time: changing another one starts afresh. The number changes with the shape. */
const KEY = 'open-lms.course-content.v1';

export const keepEdit = (owner: string, courseId: string, edit: Edit): void =>
  keep(KEY, { owner, courseId, edit } as z.infer<typeof Shape>);

export const forgetEdit = (): void => forgetKept(KEY);

/** What this person changed in this course and did not save, or null. */
export function readKeptEdit(owner: string, courseId: string): Edit | null {
  const kept = readKept(KEY, Shape, owner);
  return kept?.courseId === courseId ? kept.edit : null;
}
