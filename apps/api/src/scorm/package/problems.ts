/** Why a package was refused. Each code names one rule, so a test can break each rule once. */
export type PackageProblemCode =
  | 'too_large'
  | 'not_a_zip'
  | 'too_many_files'
  | 'too_large_unpacked'
  | 'file_too_large'
  | 'zip_bomb'
  | 'unsafe_path'
  | 'duplicate_path'
  | 'unsafe_file_type'
  | 'unsupported_entry'
  | 'no_manifest'
  | 'manifest_too_large'
  | 'manifest_invalid'
  | 'scorm_version_unsupported'
  | 'multi_sco_unsupported'
  | 'multi_au_unsupported'
  | 'no_sco'
  | 'launch_file_missing';

export interface PackageProblem {
  code: PackageProblemCode;
  /** Where in the package, when the rule is about one file or one part of the manifest. */
  path?: string;
  message: string;
}

/** A package the server will not take. Nothing of it is kept. */
export class PackageRefused extends Error {
  readonly problems: readonly PackageProblem[];

  constructor(problems: PackageProblem | readonly PackageProblem[], cause?: unknown) {
    const list = Array.isArray(problems) ? problems : [problems as PackageProblem];
    super(list[0]?.message ?? 'The package was refused', { cause });
    this.name = 'PackageRefused';
    this.problems = list;
  }

  get code(): PackageProblemCode {
    return this.problems[0].code;
  }
}

export const refuse = (code: PackageProblemCode, message: string, path?: string): never => {
  throw new PackageRefused({ code, message, ...(path === undefined ? {} : { path }) });
};
