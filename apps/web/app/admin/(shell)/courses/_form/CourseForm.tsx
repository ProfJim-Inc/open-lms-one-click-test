'use client';

import { Breadcrumbs, Button, Notice, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink, ShellLink } from '../../../_ui/parts';
import { changeCourseAction } from '../_actions/actions';
import { CONFLICTS, failureText } from '../_copy/reasons';
import { coursePath } from '../_course/model';
import { LeaveUnsaved } from '../_leave/LeaveQuestion';
import { COURSES_PATH } from '../_list/list-state';
import { rulesToSave, type FormRules, type FormValues } from './course-form';
import { CourseFields } from './CourseFields';
import * as S from './styles';
import { SUBMIT_ID, useCourseForm } from './useCourseForm';

export interface CourseFormProps {
  course: { id: string; title: string };
  rules: FormRules;
  initial: FormValues;
  categories?: readonly string[];
}

function FormHeader({ course }: Pick<CourseFormProps, 'course'>): JSX.Element {
  const trail = [
    { label: 'Courses', href: COURSES_PATH },
    { label: course.title, href: coursePath(course.id) },
    { label: 'Change' },
  ];
  return (
    <PageHeader
      title={`Change ${course.title}`}
      description="Changes reach learners the next time they open the course. Progress is kept."
      breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
    />
  );
}

// Always in the page, so a screen reader hears the text when it arrives.
export function Problem({ text }: { text: string | null }): JSX.Element {
  return <div role="alert">{text ? <Notice tone="warning">{text}</Notice> : null}</div>;
}

/** The form that changes a course. */
export function CourseForm({ course, rules, initial, categories }: CourseFormProps): JSX.Element {
  const form = useCourseForm({
    initial,
    rules,
    save: (values) =>
      changeCourseAction(course.id, { values, rules: rulesToSave(rules, initial, values) }),
  });
  return (
    <S.Page>
      <FormHeader course={course} />
      <S.FormCard>
        <S.Form
          noValidate
          aria-label={`Change ${course.title}`}
          onSubmit={(event) => {
            event.preventDefault();
            void form.submit();
          }}
        >
          <CourseFields
            values={form.values}
            errors={form.errors}
            set={form.set}
            disabled={form.busy}
            categories={categories}
            rules={rules}
          />
          <Problem text={form.problem ? failureText(form.problem, CONFLICTS.change) : null} />
          <S.Buttons>
            <ActionLink href={coursePath(course.id)}>Cancel</ActionLink>
            <Button id={SUBMIT_ID} type="submit" size="lg" loading={form.busy}>
              Save changes
            </Button>
          </S.Buttons>
        </S.Form>
      </S.FormCard>
      {form.isUnsaved ? <LeaveUnsaved isSaving={form.busy} leave={form.leave} /> : null}
    </S.Page>
  );
}
