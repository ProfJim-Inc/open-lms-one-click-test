// Uploading a package and opening its lesson share the start of their addresses in the mock API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPackagesPath } from '../../mock-api/package-uploads.ts';

const ID = '00000000-0000-4000-8000-000000000001';

test('the upload code takes its own addresses', () => {
  const own = [
    '/__packages/control',
    '/__packages/log',
    `/courses/${ID}/scorm-package`,
    `/courses/${ID}/cmi5-package`,
  ];
  assert.deepEqual(own.filter(isPackagesPath), own);
});

test('the address of a lesson never reaches the upload code', () => {
  const lesson = ['scorm', 'cmi5', 'save'].map((what) => `/__packages/${ID}/${what}`);
  assert.deepEqual(lesson.filter(isPackagesPath), []);
});
