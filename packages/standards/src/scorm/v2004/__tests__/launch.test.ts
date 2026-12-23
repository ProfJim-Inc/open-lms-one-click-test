import { describe, expect, it } from 'vitest';
import { scorm2004ItemLaunchSettings } from '../launch.js';
import { readScorm2004Manifest } from '../manifest/read.js';
import { createScorm2004Api } from '../runtime/api.js';

const MANIFEST = `<manifest identifier="course"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss">
  <metadata><schema>ADL SCORM</schema><schemaversion>2004 4th Edition</schemaversion></metadata>
  <organizations default="org"><organization identifier="org"><title>Course</title>
    <item identifier="plain" identifierref="res"><title>Plain</title></item>
    <item identifier="full" identifierref="res"><title>Full</title>
      <adlcp:timeLimitAction>exit,message</adlcp:timeLimitAction>
      <adlcp:dataFromLMS>theme=light</adlcp:dataFromLMS>
      <adlcp:completionThreshold completedByMeasure="true" minProgressMeasure="0.9"/>
      <imsss:sequencing>
        <imsss:limitConditions attemptAbsoluteDurationLimit="PT45M"/>
        <imsss:objectives>
          <imsss:primaryObjective objectiveID="main" satisfiedByMeasure="true">
            <imsss:minNormalizedMeasure>0.8</imsss:minNormalizedMeasure>
          </imsss:primaryObjective>
          <imsss:objective objectiveID="second"/>
        </imsss:objectives>
      </imsss:sequencing>
    </item>
    <item identifier="unmeasured" identifierref="res"><title>Unmeasured</title>
      <adlcp:completionThreshold completedByMeasure="false" minProgressMeasure="0.4"/>
      <imsss:sequencing>
        <imsss:objectives>
          <imsss:primaryObjective objectiveID="main">
            <imsss:minNormalizedMeasure>0.6</imsss:minNormalizedMeasure>
          </imsss:primaryObjective>
        </imsss:objectives>
      </imsss:sequencing>
    </item>
  </organization></organizations>
  <resources><resource identifier="res" adlcp:scormType="sco" href="index.html"/></resources>
</manifest>`;

function items(): ReturnType<typeof scorm2004ItemLaunchSettings>[] {
  const result = readScorm2004Manifest(MANIFEST);
  if (!result.ok) {
    throw new Error(JSON.stringify(result.problems));
  }
  return (result.manifest.organizations[0]?.items ?? []).map(scorm2004ItemLaunchSettings);
}

describe('scorm2004ItemLaunchSettings', () => {
  it('gives nothing for an item that declares nothing', () => {
    expect(items()[0]).toEqual({
      completionThreshold: null,
      scaledPassingScore: null,
      maxTimeAllowed: null,
      timeLimitAction: null,
      launchData: null,
      objectiveIds: [],
    });
  });

  it('carries what the manifest declares for the item', () => {
    expect(items()[1]).toEqual({
      completionThreshold: 0.9,
      scaledPassingScore: 0.8,
      maxTimeAllowed: 'PT45M',
      timeLimitAction: 'exit,message',
      launchData: 'theme=light',
      objectiveIds: ['main', 'second'],
    });
  });

  it('gives no threshold and no passing score that the manifest writes and does not turn on', () => {
    expect(items()[2]).toMatchObject({
      completionThreshold: null,
      scaledPassingScore: null,
      objectiveIds: ['main'],
    });
  });

  it('gives settings the run-time accepts and serves to the SCO', () => {
    const lms = createScorm2004Api({
      settings: { learnerId: 'learner-1', learnerName: 'Sam Sample', ...items()[1] },
    });
    lms.Initialize('');
    expect(lms.GetValue('cmi.completion_threshold')).toBe('0.9');
    expect(lms.GetValue('cmi.scaled_passing_score')).toBe('0.8');
    expect(lms.GetValue('cmi.max_time_allowed')).toBe('PT45M');
    expect(lms.GetValue('cmi.time_limit_action')).toBe('exit,message');
    expect(lms.GetValue('cmi.launch_data')).toBe('theme=light');
    expect(lms.GetValue('cmi.objectives.1.id')).toBe('second');
  });
});
