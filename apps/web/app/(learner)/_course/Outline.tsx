'use client';

import { CheckIcon, ChevronDownIcon } from '@open-lms/maker-ui';
import { useEffect, useId, useRef, useState, type JSX, type RefObject } from 'react';
import type { MyItem, MyModule, MyOutline } from '../../_api/my-outline';
import { durationText, ITEM_KIND_LABEL } from '../_courses/course-row';
import { itemPath } from '../_ui/routes';
import { doneIn, itemsOf } from './outline-model';
import { Badge, Head, Items, ModuleTitle, Now, Panel, Row, Words } from './Outline.styles';

const STATE: Readonly<Record<MyItem['state'], string | null>> = {
  not_started: null,
  in_progress: 'In progress',
  completed: 'Done',
};
const ICON = 16;

interface OutlineRowProps {
  item: MyItem;
  number: number;
  courseId: string;
  isCurrent: boolean;
}

function OutlineRow({ item, number, courseId, isCurrent }: OutlineRowProps): JSX.Element {
  const done = item.state === 'completed';
  const facts = [ITEM_KIND_LABEL[item.kind], durationText(item.durationSeconds), STATE[item.state]];
  return (
    <li>
      <Row href={itemPath(courseId, item.id)} aria-current={isCurrent ? 'true' : undefined}>
        <Badge data-done={done} aria-hidden="true">
          {done ? <CheckIcon size={ICON} /> : number}
        </Badge>
        <Words>
          <b>{item.title}</b> <small>{facts.filter(Boolean).join(' · ')}</small>
        </Words>
        {isCurrent ? <Now>Now</Now> : null}
      </Row>
    </li>
  );
}

interface OutlineModuleProps {
  module: MyModule;
  /** The number of its first item, counted over the whole course. */
  first: number;
  courseId: string;
  currentId: string;
  /** The only module there is: nothing to close. */
  alone: boolean;
}

interface ModuleHeadProps {
  module: MyModule;
  open: boolean;
  /** The id of the list it opens. */
  list: string;
  onToggle: () => void;
}

function ModuleHead({ module, open, list, onToggle }: ModuleHeadProps): JSX.Element {
  return (
    <button type="button" aria-expanded={open} aria-controls={list} onClick={onToggle}>
      <span>
        {module.title}{' '}
        <small>
          {doneIn(module.items)} of {module.items.length} done
        </small>
      </span>
      <ChevronDownIcon />
    </button>
  );
}

function OutlineModule(props: OutlineModuleProps): JSX.Element {
  const { module, first, courseId, currentId, alone } = props;
  const list = useId();
  const [open, setOpen] = useState(module.items.some(({ id }) => id === currentId));
  return (
    <section>
      <ModuleTitle>
        {alone ? (
          <span>{module.title}</span>
        ) : (
          <ModuleHead {...{ module, open, list }} onToggle={() => setOpen(!open)} />
        )}
      </ModuleTitle>
      <Items id={list} hidden={!open && !alone}>
        {module.items.map((item, index) => (
          <OutlineRow
            key={item.id}
            item={item}
            number={first + index}
            courseId={courseId}
            isCurrent={item.id === currentId}
          />
        ))}
      </Items>
    </section>
  );
}

/** Where the list scrolls by itself, it starts where the open item shows. The page stays put. */
function useCurrentInView(panel: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const list = panel.current;
    const row = list?.querySelector<HTMLElement>('[aria-current]');
    if (!list || !row) {
      return;
    }
    const above = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (above + row.offsetHeight > list.clientHeight) {
      list.scrollTop = above - (list.clientHeight - row.offsetHeight) / 2;
    }
  }, [panel]);
}

interface OutlineProps {
  outline: MyOutline;
  currentId: string;
}

/** What the course is made of, with the state of each item. Any item opens at any time. */
export function Outline({ outline, currentId }: OutlineProps): JSX.Element {
  const panel = useRef<HTMLElement>(null);
  const title = useId();
  useCurrentInView(panel);
  const items = itemsOf(outline);
  const modules = outline.modules.filter((module) => module.items.length > 0);
  return (
    <Panel ref={panel} aria-labelledby={title}>
      <Head>
        <h2 id={title}>In this course</h2>
        <p>
          {doneIn(items)} of {items.length} done
        </p>
      </Head>
      {modules.map((module) => (
        <OutlineModule
          key={module.id}
          module={module}
          first={items.findIndex(({ id }) => id === module.items[0]?.id) + 1}
          courseId={outline.courseId}
          currentId={currentId}
          alone={modules.length === 1}
        />
      ))}
    </Panel>
  );
}
