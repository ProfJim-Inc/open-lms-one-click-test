import { AUDIT_ACTIONS, AUDIT_LIMITS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { ACTION_GROUPS, actionLabel, GROUP_KEYS, GROUP_LABELS } from '../actions';

describe('what the log calls each change', () => {
  it.each(AUDIT_ACTIONS)('has plain words for %s', (action) => {
    expect(actionLabel(action)).toMatch(/^[A-Z](?:[a-z -]|SCORM|cmi5|MCP|AI)+$/);
  });

  it('spells out the name of an action this build does not know', () => {
    expect(actionLabel('certificate.issued')).toBe('Certificate issued');
  });

  it('lets the log be filtered by what was done to courses', () => {
    expect([...ACTION_GROUPS.courses].sort()).toEqual([
      'course.cmi5_package_added',
      'course.created',
      'course.deleted',
      'course.modules_changed',
      'course.published',
      'course.scorm_package_added',
      'course.unpublished',
      'course.updated',
      'course.video_attached',
      'course.video_detached',
      'library_item.archived',
      'library_item.created',
      'library_item.restored',
      'library_item.updated',
      'video_upload.cancelled',
      'video_upload.refused',
      'video_upload.started',
    ]);
  });

  it('puts people enrolled by hand and enrollment rules in one filter', () => {
    expect([...ACTION_GROUPS.enrolment].sort()).toEqual([
      'enrolment.added',
      'enrolment.removed',
      'enrolment_rule.created',
      'enrolment_rule.deleted',
    ]);
    expect(GROUP_LABELS.enrolment).toBe('Enrollment');
  });

  it('lets the log be filtered by MCP settings changes', () => {
    expect(ACTION_GROUPS.mcp).toContain('mcp.settings_updated');
    expect(GROUP_LABELS.mcp).toBe('MCP');
  });

  it('lets the log be filtered by what was done to learning paths', () => {
    expect(ACTION_GROUPS.paths).toHaveLength(7);
    expect(ACTION_GROUPS.paths.every((action) => action.startsWith('learning_path.'))).toBe(true);
  });

  it('lets the log be filtered by what AI may read and whose AI is used', () => {
    expect(actionLabel('context_policy.updated')).toBe('Changed what a coach or roleplay may read');
    expect(ACTION_GROUPS.ai).toEqual([
      'context_policy.updated',
      'ai_provider.saved',
      'ai_provider.removed',
      'ai_provider.chosen',
    ]);
    expect(GROUP_LABELS.ai).toBe('AI and data');
  });

  it('lists setup under Organisation', () => {
    expect(actionLabel('organisation.setup_completed')).toBe('Completed organisation setup');
    expect(GROUP_LABELS.organisation).toBe('Organisation');
    expect(ACTION_GROUPS.organisation).toContain('organisation.setup_completed');
  });

  it('puts every action in exactly one group, small enough to ask for', () => {
    const grouped = GROUP_KEYS.flatMap((key) => [...ACTION_GROUPS[key]]);
    expect([...grouped].sort()).toEqual([...AUDIT_ACTIONS].sort());
    expect(Object.keys(GROUP_LABELS)).toEqual([...GROUP_KEYS]);
    GROUP_KEYS.forEach((key) =>
      expect(ACTION_GROUPS[key].length).toBeLessThanOrEqual(AUDIT_LIMITS.actions),
    );
  });
});
