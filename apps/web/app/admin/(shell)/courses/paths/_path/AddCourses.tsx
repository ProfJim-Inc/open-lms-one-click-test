'use client';

import { MAX_PATH_COURSES, MAX_SEARCH_LENGTH, type PathCourse } from '@open-lms/contracts';
import { Button, Checkbox, Dialog, Notice, PlusIcon, SearchField } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { ENROL_COPY } from '../../_enrol/enrol-copy';
import * as S from '../../_enrol/styles';
import { coursesText } from '../_copy/paths';
import { PATH_COPY } from './path-copy';
import { useFoundCourses, type FoundCourses } from './useFoundCourses';

const COPY = {
  intro: 'Choose as many as you like. They go to the end of the path in the order you choose them.',
  search: 'Search courses by title',
  list: 'Courses to choose from',
  has: 'In this path already',
  draft: 'Draft. Learners do not see it until it is published.',
  none: 'No courses match. Try another title.',
  loading: 'Finding courses',
  more: 'Show more courses',
  failed: 'Courses could not be shown. Your choices are kept.',
  full: `A path can hold up to ${MAX_PATH_COURSES} courses.`,
} as const;

const chosenText = (count: number): string =>
  count === 0 ? 'Nothing chosen yet' : `${coursesText(count)} chosen`;
const addLabel = (count: number): string => (count === 0 ? 'Add' : `Add ${coursesText(count)}`);

function about(course: PathCourse, isIn: boolean): string | undefined {
  if (isIn) {
    return COPY.has;
  }
  return course.published ? undefined : COPY.draft;
}

interface ChoosingProps {
  found: FoundCourses;
  has: readonly string[];
  chosen: readonly string[];
  onChoose: (id: string, on: boolean) => void;
}

const isFull = ({ has, chosen }: ChoosingProps): boolean =>
  has.length + chosen.length >= MAX_PATH_COURSES;

function Choices(props: ChoosingProps): JSX.Element {
  const { found, has, chosen, onChoose } = props;
  return (
    <S.People aria-label={COPY.list} aria-busy={found.loading || undefined}>
      {found.courses.map((course) => {
        const isIn = has.includes(course.id);
        const isChosen = chosen.includes(course.id);
        return (
          <li key={course.id}>
            <Checkbox
              row
              label={course.title}
              description={about(course, isIn)}
              checked={isIn || isChosen}
              disabled={isIn || (isFull(props) && !isChosen)}
              onChange={(on) => onChoose(course.id, on)}
            />
          </li>
        );
      })}
    </S.People>
  );
}

function Found(props: ChoosingProps): JSX.Element {
  const { found } = props;
  if (found.failed) {
    const again = (
      <Button size="sm" variant="secondary" onClick={found.retry}>
        {ENROL_COPY.retry}
      </Button>
    );
    return (
      <Notice tone="warning" role="alert" action={again}>
        {COPY.failed}
      </Notice>
    );
  }
  return !found.loading && found.courses.length === 0 ? (
    <S.Text role="status">{COPY.none}</S.Text>
  ) : (
    <Choices {...props} />
  );
}

function Choosing(props: ChoosingProps): JSX.Element {
  const { found, chosen } = props;
  return (
    <S.Stack>
      <SearchField
        aria-label={COPY.search}
        placeholder={COPY.search}
        size="md"
        maxLength={MAX_SEARCH_LENGTH}
        debounceMs={350}
        onChange={found.search}
      />
      <S.Text role="status">{found.loading ? COPY.loading : chosenText(chosen.length)}</S.Text>
      {isFull(props) ? <Notice tone="info">{COPY.full}</Notice> : null}
      <Found {...props} />
      {found.next === null ? null : (
        <Button variant="secondary" loading={found.loading} onClick={found.more}>
          {COPY.more}
        </Button>
      )}
    </S.Stack>
  );
}

export interface AddCoursesProps {
  /** The courses the path has. */
  has: readonly string[];
  /** Settles once that is saved or refused, which is said beside the list. */
  onAdd: (courseIds: string[]) => Promise<void>;
}

interface AddCoursesButtonProps extends AddCoursesProps {
  /** Primary while adding courses is the next thing to do. */
  variant?: 'primary' | 'secondary';
}

function AddDialog({ has, onAdd, onClose }: AddCoursesProps & { onClose: () => void }) {
  const found = useFoundCourses();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [saving, setSaving] = useState(false);
  const add = async (): Promise<void> => {
    setSaving(true);
    await onAdd([...chosen]);
    onClose();
  };
  const choose = (id: string, on: boolean) =>
    setChosen((now) => (on ? [...now, id] : now.filter((other) => other !== id)));
  return (
    <Dialog
      open
      size="lg"
      dividers
      title={PATH_COPY.add}
      description={COPY.intro}
      busy={saving}
      onClose={onClose}
      actions={
        <>
          <Button variant="tertiary" disabled={saving} onClick={onClose}>
            {ENROL_COPY.cancel}
          </Button>
          <Button loading={saving} disabled={chosen.length === 0} onClick={() => void add()}>
            {addLabel(chosen.length)}
          </Button>
        </>
      }
    >
      <Choosing found={found} has={has} chosen={chosen} onChoose={choose} />
    </Dialog>
  );
}

/** The way to add courses to a path: a button and the dialog it opens, fresh every time. */
export function AddCourses({
  variant = 'secondary',
  ...props
}: AddCoursesButtonProps): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} startIcon={<PlusIcon />} onClick={() => setOpen(true)}>
        {PATH_COPY.add}
      </Button>
      {open ? <AddDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
