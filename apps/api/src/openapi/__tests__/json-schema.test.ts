import { describe, expect, it } from 'vitest';
import { z, type ZodType } from 'zod';
import { newBook, toJsonSchema, type Book } from '../json-schema.js';

const OUT = { io: 'output', name: 'Clash' } as const;

function convert(shape: ZodType, io: 'input' | 'output' = 'output', name = 'Thing') {
  const book = newBook();
  return { schema: toJsonSchema(shape, { io, name }, book), book };
}

const property = (shape: ZodType, io: 'input' | 'output' = 'output') => {
  const { schema, book } = convert(z.object({ value: shape }), io);
  const properties = schema.properties as Record<string, unknown>;
  return { value: properties.value, required: schema.required, book };
};

describe('a shape with a JSON Schema form', () => {
  it('has no dialect line, because the document names the dialect once', () => {
    expect(convert(z.object({ a: z.string() })).schema).toEqual({
      type: 'object',
      properties: { a: { type: 'string' } },
      required: ['a'],
      additionalProperties: false,
    });
  });

  it('says an id is a string in the UUID layout', () => {
    expect(property(z.guid()).value).toMatchObject({ type: 'string', format: 'uuid' });
  });

  // The learner shapes in packages/contracts use these, and a route will soon take them.
  it.each([
    ['an id', z.uuid(), 'uuid'],
    ['an address on the web', z.url(), 'uri'],
    ['a date and time written as text', z.iso.datetime(), 'date-time'],
  ] as const)('says %s is a string of its format, in and out', (_case, shape, format) => {
    for (const io of ['input', 'output'] as const) {
      const { value, book } = property(shape, io);
      expect(value).toMatchObject({ type: 'string', format });
      expect(book.problems).toEqual([]);
    }
  });

  it('lists the values of an enum', () => {
    expect(property(z.enum(['invited', 'active'])).value).toEqual({
      type: 'string',
      enum: ['invited', 'active'],
    });
  });

  it('leaves an optional field out of the required list', () => {
    expect(property(z.string().optional()).required).toBeUndefined();
  });

  it('lets a nullable field be null', () => {
    expect(property(z.string().nullable()).value).toEqual({ type: ['string', 'null'] });
  });

  it('does not ask for a field that has a default when reading input', () => {
    const { value, required } = property(z.number().default(20), 'input');
    expect(value).toEqual({ type: 'number', default: 20 });
    expect(required).toBeUndefined();
  });

  it('promises a field that has a default when answering', () => {
    expect(property(z.number().default(20), 'output').required).toEqual(['value']);
  });

  it('says a coerced query value is the type it becomes', () => {
    const { value } = property(z.coerce.number().int().max(100), 'input');
    expect(value).toMatchObject({ type: 'integer', maximum: 100 });
  });

  it('describes what is sent, not what a transform turns it into', () => {
    const { value, book } = property(
      z.string().transform((text) => text.length),
      'input',
    );
    expect(value).toEqual({ type: 'string' });
    expect(book.problems).toEqual([]);
  });

  it('keeps the base type of a refined field', () => {
    const { value, book } = property(z.string().refine((text) => text.length > 2));
    expect(value).toEqual({ type: 'string' });
    expect(book.problems).toEqual([]);
  });
});

describe('a date', () => {
  it.each([
    ['answered', z.date(), 'output'],
    ['read from input', z.coerce.date(), 'input'],
  ] as const)('%s is a string holding a date and time', (_case, shape, io) => {
    const { value, book } = property(shape, io);
    expect(value).toEqual({ type: 'string', format: 'date-time' });
    expect(book.problems).toEqual([]);
  });
});

describe('a shape with no JSON Schema form', () => {
  it.each([
    ['a bigint', z.bigint(), 'BigInt'],
    ['a map', z.map(z.string(), z.number()), 'Map'],
    ['a set', z.set(z.string()), 'Set'],
    ['a custom check', z.custom<string>(() => true), 'Custom'],
    ['a transform on an answer', z.string().transform((text) => text.length), 'Transforms'],
  ])('%s is described as any value and reported, not thrown', (_case, shape, word) => {
    const { value, book } = property(shape);

    expect(value).toEqual({});
    expect(book.problems).toHaveLength(1);
    expect(book.problems[0].where).toBe('Thing.properties.value');
    expect(book.problems[0].problem).toContain(word);
  });
});

describe('a shape that refers to another', () => {
  const Unit = z.object({
    name: z.string(),
    get children() {
      return z.array(Unit);
    },
  });

  it('that nests itself becomes a named shape the document holds once', () => {
    const { schema, book } = convert(Unit, 'output', 'UnitTree');

    expect(schema).toEqual({ $ref: '#/components/schemas/UnitTree' });
    expect(book.components.UnitTree).toMatchObject({
      type: 'object',
      properties: { children: { type: 'array', items: { $ref: '#/components/schemas/UnitTree' } } },
    });
  });

  it('that names its parts moves them into the document under those names', () => {
    const Person = z.object({ name: z.string() }).meta({ id: 'SamplePerson' });

    const { schema, book } = convert(z.object({ lead: Person, deputy: Person }));

    expect(schema.properties).toEqual({
      lead: { $ref: '#/components/schemas/SamplePerson' },
      deputy: { $ref: '#/components/schemas/SamplePerson' },
    });
    expect(book.components.SamplePerson).toMatchObject({ type: 'object', required: ['name'] });
    expect(schema).not.toHaveProperty('$defs');
  });

  it.each(['Sample/Person', 'Sample~Person', 'Sample Person'])(
    'takes the id %s, under a name OpenAPI allows',
    (id) => {
      const { schema, book } = convert(
        z.object({ lead: z.object({ a: z.string() }).meta({ id }) }),
      );

      expect(schema.properties).toEqual({ lead: { $ref: '#/components/schemas/Sample_Person' } });
      expect(Object.keys(book.components)).toEqual(['Sample_Person']);
    },
  );

  it.each([{ examples: [{ $ref: '#' }] }, { example: { $ref: '#' } }])(
    'is told from an example that only looks like one: %o',
    (shown) => {
      const { schema, book } = convert(z.object({ $ref: z.string() }).meta(shown));

      expect(schema).toMatchObject({ type: 'object', ...shown });
      expect(Object.keys(book.components)).toEqual([]);
    },
  );

  it('is held under an id that is also a name every object has', () => {
    const { schema, book } = convert(
      z.object({ part: z.object({ a: z.string() }).meta({ id: '__proto__' }) }),
    );

    expect(schema.properties).toEqual({ part: { $ref: '#/components/schemas/__proto__' } });
    expect(Object.keys(book.components)).toEqual(['__proto__']);
  });

  it('gets a name OpenAPI allows when its id starts like one of the names Zod makes', () => {
    const Part = z.object({ a: z.string() }).meta({ id: '__schema/Person' });

    expect(Object.keys(convert(z.object({ part: Part })).book.components)).toEqual([
      'ThingPart_Person',
    ]);
  });

  it('is followed through a field named like a keyword', () => {
    const Part = z.object({ a: z.string() }).meta({ id: 'SamplePart' });

    const { schema } = convert(z.object({ default: Part, examples: Part, enum: Part }));

    const held = { $ref: '#/components/schemas/SamplePart' };
    expect(schema.properties).toEqual({ default: held, examples: held, enum: held });
  });

  const twice = (first: ZodType, second: ZodType, io: 'input' | 'output'): Book => {
    const book = newBook();
    toJsonSchema(z.object({ a: first }), { io: 'output', name: 'First' }, book);
    toJsonSchema(z.object({ a: second }), { io, name: 'Second' }, book);
    return book;
  };

  it('keeps one copy of a named part that two routes use', () => {
    const Tag = z.object({ label: z.string() }).meta({ id: 'SampleTag' });

    expect(Object.keys(twice(Tag, Tag, 'output').components)).toEqual(['SampleTag']);
  });

  it('keeps both when one name holds two shapes, and names the second by its direction', () => {
    const Note = z.object({ text: z.string().default('') }).meta({ id: 'SampleNote' });

    const book = twice(Note, Note, 'input');

    expect(Object.keys(book.components)).toEqual(['SampleNote', 'SampleNoteInput']);
    expect(book.components.SampleNote.required).toEqual(['text']);
    expect(book.components.SampleNoteInput.required).toBeUndefined();
  });

  it('numbers a third shape under the same name', () => {
    const book = newBook();
    const held = (fields: Record<string, ZodType>) =>
      toJsonSchema(z.object({ a: z.object(fields).meta({ id: 'SampleClash' }) }), OUT, book);

    const refs = ['a', 'b', 'c', 'd'].map(
      (field) => (held({ [field]: z.string() }).properties as Record<string, unknown>).a,
    );

    expect(refs).toEqual([
      { $ref: '#/components/schemas/SampleClash' },
      { $ref: '#/components/schemas/SampleClashOutput' },
      { $ref: '#/components/schemas/SampleClash_2' },
      { $ref: '#/components/schemas/SampleClash_3' },
    ]);
    expect(Object.keys(book.components.SampleClash_3.properties as object)).toEqual(['d']);
  });

  // The list reads the same both ways; only the part it points at differs.
  it('keeps a named list apart from itself when what it lists differs by direction', () => {
    const Item = z.object({ n: z.number().default(1) }).meta({ id: 'SampleItem' });
    const List = z.array(Item).meta({ id: 'SampleList' });

    const { components } = twice(List, List, 'input');

    expect(Object.keys(components).sort()).toEqual([
      'SampleItem',
      'SampleItemInput',
      'SampleList',
      'SampleListInput',
    ]);
    expect(components.SampleList.items).toEqual({ $ref: '#/components/schemas/SampleItem' });
    expect(components.SampleListInput.items).toEqual({
      $ref: '#/components/schemas/SampleItemInput',
    });
    expect(components.SampleItem.required).toEqual(['n']);
    expect(components.SampleItemInput.required).toBeUndefined();
  });

  // The named part points back at the shape that holds it, which each use names after itself.
  it('is not written again by a later use, so it still points where it first did', () => {
    const Leaf = z
      .object({
        get back() {
          return Tree;
        },
      })
      .meta({ id: 'SampleLeaf' });
    const Tree = z.object({ leaf: Leaf });
    const book = newBook();

    toJsonSchema(Tree, { io: 'output', name: 'First' }, book);
    toJsonSchema(Tree, { io: 'output', name: 'Second' }, book);

    expect(Object.keys(book.components).sort()).toEqual(['First', 'SampleLeaf', 'Second']);
    expect(book.components.SampleLeaf.properties).toEqual({
      back: { $ref: '#/components/schemas/First' },
    });
    expect(book.components.Second).toEqual(book.components.First);
  });

  it('reports two different shapes under one name in one shape, which Zod refuses', () => {
    const One = z.object({ a: z.string() }).meta({ id: 'SampleTwice' });
    const Other = z.object({ b: z.string() }).meta({ id: 'SampleTwice' });

    const { schema, book } = convert(z.object({ one: One, other: Other }));

    expect(schema).toEqual({});
    expect(book.problems).toEqual([
      { where: 'Thing', problem: expect.stringMatching(/^the shape cannot be described: /) },
    ]);
  });
});

describe('a default', () => {
  const shown = (shape: ZodType) =>
    (property(shape, 'input').value as { default?: unknown }).default;

  it.each([
    ['a number', z.coerce.number().default(50), 50],
    ['true or false', z.boolean().default(false), false],
    ['nothing', z.string().nullable().default(null), null],
    ['one of the listed values', z.enum(['name', 'added']).default('name'), 'name'],
    ['an empty list', z.array(z.string()).default([]), []],
  ])('is shown when it is %s', (_what, shape, value) => {
    expect(shown(shape)).toEqual(value);
  });

  it.each([
    ['free text, which could be configuration', z.string().default('ops@example.test')],
    ['made when asked, such as an id', z.string().default(() => crypto.randomUUID())],
    ['made when asked, such as the time', z.coerce.date().default(() => new Date())],
    ['a filled list', z.array(z.string()).default(['ops@example.test'])],
  ])('is left out when it is %s', (_what, shape) => {
    const { value, required } = property(shape, 'input');

    expect(value).not.toHaveProperty('default');
    expect(required).toBeUndefined();
  });
});

describe('a shape read from text, in a path or a query', () => {
  const problemsOf = (shape: ZodType, text = true) => {
    const book = newBook();
    toJsonSchema(z.object({ value: shape }), { io: 'input', name: 'Thing', text }, book);
    return book.problems.map(({ problem }) => problem);
  };
  const NUMBER = 'z.number() never matches text; use z.coerce.number()';
  const LIST =
    'one value arrives as text, not as a list; take z.union([z.string(), z.array(z.string())])';

  it.each([
    ['a number that is not coerced', z.number(), [NUMBER]],
    ['a whole number that is not coerced', z.int().optional(), [NUMBER]],
    ['a number offered beside text', z.union([z.literal('all'), z.number()]), [NUMBER]],
    ['true or false', z.boolean(), ['z.boolean() never matches text; use z.stringbool()']],
    ['a list, which one value does not make', z.array(z.string()).optional(), [LIST]],
    [
      'an object',
      z.object({ a: z.string() }),
      ['a path or query value is text or a list of text, never an object'],
    ],
  ])('reports %s', (_what, shape, problems) => {
    expect(problemsOf(shape)).toEqual(problems);
  });

  it.each([
    ['a coerced number', z.coerce.number().int()],
    ['text read as true or false', z.stringbool()],
    ['one value or a list of them', z.union([z.string(), z.array(z.string())])],
    [
      'a list the shape makes from the text itself',
      z.preprocess((v) => [v].flat(), z.array(z.string())),
    ],
    ['a number the shape makes from the text itself', z.preprocess(Number, z.number())],
  ])('takes %s', (_what, shape) => {
    expect(problemsOf(shape)).toEqual([]);
  });

  it('excuses only the part that reads the text itself, not a field whose name starts alike', () => {
    const book = newBook();
    const shape = z.object({ a: z.preprocess(Number, z.number()), 'a.b': z.number() });
    toJsonSchema(shape, { io: 'input', name: 'Thing', text: true }, book);

    expect(book.problems).toEqual([{ where: 'Thing.properties.a.b', problem: NUMBER }]);
  });

  it('says where the part is', () => {
    const book = newBook();
    toJsonSchema(z.object({ page: z.number() }), { io: 'input', name: 'Thing', text: true }, book);

    expect(book.problems[0].where).toBe('Thing.properties.page');
  });

  it('does not apply to a JSON body, which carries numbers and lists as they are', () => {
    expect(problemsOf(z.number(), false)).toEqual([]);
    expect(problemsOf(z.array(z.string()), false)).toEqual([]);
  });
});
