import type { MakerExampleSet } from '../../../examples/types';
import type { SelectOption } from '../shared/option.types';
import { SearchSelect } from './SearchSelect';

const field = { maxWidth: 320 } as const;

const SCHOOLS: readonly SelectOption[] = [
  'Cedar Ridge Elementary',
  'Harbor View Middle',
  'Lakeside High',
  'Maple Grove Elementary',
  'North Valley Middle',
  'Oak Hill High',
  'Pine Crest Academy',
  'Riverside Elementary',
  'Summit Charter',
  'Westbrook High',
  'Willow Creek Middle',
  'Evergreen Online',
].map((label, index) => ({
  value: `school-${index}`,
  label,
  description: index % 3 === 0 ? 'District 4' : undefined,
  disabled: label === 'Summit Charter',
}));

export const searchSelectExamples: MakerExampleSet = {
  group: 'Selects',
  component: 'SearchSelect',
  examples: [
    {
      title: 'Placeholder',
      render: () => (
        <div style={field}>
          <SearchSelect
            label="School"
            options={SCHOOLS}
            placeholder="Choose a school"
            searchLabel="Search schools"
          />
        </div>
      ),
    },
    {
      title: 'Chosen, with hint',
      render: () => (
        <div style={field}>
          <SearchSelect
            label="School"
            options={SCHOOLS}
            defaultValue="school-5"
            hint="Learners see this school's name"
            searchLabel="Search schools"
          />
        </div>
      ),
    },
    {
      title: 'Error',
      render: () => (
        <div style={field}>
          <SearchSelect label="School" options={SCHOOLS} error="Choose a school" />
        </div>
      ),
    },
    {
      title: 'Read-only and disabled',
      render: () => (
        <div style={{ ...field, display: 'grid', gap: 12 }}>
          <SearchSelect
            label="School (read-only)"
            options={SCHOOLS}
            defaultValue="school-1"
            readOnly
          />
          <SearchSelect
            label="School (disabled)"
            options={SCHOOLS}
            defaultValue="school-1"
            disabled
          />
        </div>
      ),
    },
  ],
};
