import { scorm } from '@open-lms/standards';
import { type PackageManifest } from './import.js';
import { type PackageLimits } from './limits.js';
import { fileOfHref, refuseManifest } from './manifest-text.js';
import { refuse } from './problems.js';

const MANIFEST = 'imsmanifest.xml';

/** What the SCO's manifest item gives every session. */
export type LaunchSettings =
  | {
      scormVersion: '1.2';
      masteryScore: number | null;
      maxTimeAllowed: string | null;
      timeLimitAction: scorm.TimeLimitAction | null;
      launchData: string | null;
    }
  | ({ scormVersion: '2004' } & scorm.Scorm2004ItemLaunch);

/** What a launch needs from the manifest: the one SCO, and the settings its item gives. */
export interface PackageLaunch {
  title: string;
  itemIdentifier: string;
  /** The SCO's file, as stored: decoded and normalised. */
  launchFile: string;
  /** The launch address inside the package, as the manifest gives it, with its parameters. */
  launchHref: string;
  settings: LaunchSettings;
  warnings: string[];
}

type Problem = scorm.ManifestProblem | scorm.Scorm2004ManifestProblem;

const OTHER_VERSION = 'unsupported-schema-version';

function refusedManifest(problems: readonly Problem[], maxLength: number): never {
  const errors = problems.filter((problem) => problem.severity === 'error');
  if (errors.some((problem) => problem.code === OTHER_VERSION)) {
    refuse('scorm_version_unsupported', 'Only SCORM 1.2 and SCORM 2004 packages are supported');
  }
  return refuseManifest(errors, MANIFEST, maxLength);
}

interface Organizations<T> {
  defaultOrganizationId: string;
  organizations: T[];
}

const presented = <T extends { identifier: string }>(manifest: Organizations<T>): T =>
  manifest.organizations.find((org) => org.identifier === manifest.defaultOrganizationId) ??
  manifest.organizations[0];

interface Item {
  identifier: string;
  title: string;
  scormType: scorm.ScormType | null;
  launchHref: string | null;
}

/** The one SCO this server launches. */
function onlySco<T extends Item>(items: readonly T[]): T & { launchHref: string } {
  const scos = items.filter((item) => item.scormType === 'sco');
  if (scos.length > 1) {
    refuse('multi_sco_unsupported', 'The package has more than one SCO; only one is supported');
  }
  const [item] = scos;
  if (!item?.launchHref) {
    return refuse('no_sco', 'The package has no SCO, so nothing would record progress');
  }
  return { ...item, launchHref: item.launchHref };
}

function launchOf(
  item: Item & { launchHref: string },
  organization: { title: string },
  settings: LaunchSettings,
  warnings: readonly Problem[],
): PackageLaunch {
  return {
    title: item.title || organization.title,
    itemIdentifier: item.identifier,
    launchFile: fileOfHref(item.launchHref),
    launchHref: item.launchHref,
    settings,
    warnings: [...new Set(warnings.map((warning) => warning.code))],
  };
}

function readAs2004(xml: string, maxLength: number): PackageLaunch {
  const result = scorm.readScorm2004Manifest(xml, { maxLength });
  if (!result.ok) {
    return refusedManifest(result.problems, maxLength);
  }
  const organization = presented(result.manifest);
  const item = onlySco(scorm.launchableItems(organization));
  const settings = { scormVersion: '2004' as const, ...scorm.scorm2004ItemLaunchSettings(item) };
  return launchOf(item, organization, settings, result.warnings);
}

/** Reads the manifest, of either SCORM version, and picks the one SCO this server launches. */
function readPackageManifest(xml: string, limits: PackageLimits): PackageLaunch {
  const maxLength = limits.maxManifestLength;
  const result = scorm.readScorm12Manifest(xml, { maxLength });
  if (!result.ok) {
    return result.problems.some((problem) => problem.code === OTHER_VERSION)
      ? readAs2004(xml, maxLength)
      : refusedManifest(result.problems, maxLength);
  }
  const organization = presented(result.manifest);
  const item = onlySco(scorm.launchableItems(organization));
  const { masteryScore, maxTimeAllowed, timeLimitAction, dataFromLms: launchData } = item;
  const settings = { masteryScore, maxTimeAllowed, timeLimitAction, launchData };
  return launchOf(item, organization, { scormVersion: '1.2', ...settings }, result.warnings);
}

export const SCORM_MANIFEST: PackageManifest<PackageLaunch> = {
  name: MANIFEST,
  read: readPackageManifest,
};
