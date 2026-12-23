import {
  MyItem as ApiMyItem,
  MyModule as ApiMyModule,
  MyOutline as ApiMyOutline,
} from '@open-lms/contracts';
import { z } from 'zod';
import { isKnownKind } from './my-course';

// As for a course: one item of a type this build does not know must not cost people the others.
const NewerItem = ApiMyItem.extend({
  kind: z
    .string()
    .refine((kind) => !isKnownKind(kind))
    .transform(() => 'other' as const),
  completion: z.unknown().transform(() => null),
});

/** One item of a course made of modules, as its learner sees it. */
export const MyItem = z.union([ApiMyItem, NewerItem]);
export type MyItem = z.infer<typeof MyItem>;

export const MyModule = ApiMyModule.extend({ items: z.array(MyItem) });
export type MyModule = z.infer<typeof MyModule>;

export const MyOutline = ApiMyOutline.extend({ modules: z.array(MyModule) });
export type MyOutline = z.infer<typeof MyOutline>;
