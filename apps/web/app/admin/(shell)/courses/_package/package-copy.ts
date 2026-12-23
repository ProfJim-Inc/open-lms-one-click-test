import { readableSize } from '../_upload/amounts';
import type { AddedPackage } from './send';

export const PACKAGE_COPY = {
  upload: 'Upload a package',
  replace: 'Replace the package',
  lead: 'Choose the zip your course tool made. It is kept on this LMS.',
  replaceLead:
    'People in the middle of the course finish on the package they started with. Everyone else gets the new one.',
  itemAdd: 'Choose the zip your course tool made. It gets the name it has inside.',
  itemLead: (item: string): string =>
    `“${item}” keeps its name and its place. People in the middle of it finish on the package they started with. Everyone else gets the new one.`,
  overLink: 'This replaces the link the course opens now.',
  overVideo: 'This replaces the video the course plays now.',
  overOther: 'This replaces what the course opens now.',
  published: 'This course is published, so learners get the new package as soon as it is added.',
  file: 'Package file',
  hint: 'A zip for SCORM 1.2, SCORM 2004 or cmi5, up to 512 MB, with one lesson in it.',
  drop: 'Drag a zip here',
  choose: 'Choose a file',
  notZip: (fileName: string): string =>
    `${fileName} is not a zip. Choose the zip your course tool made.`,
  looking: 'Looking inside the file',
  saving: 'Saving your changes first',
  stayHere: 'Keep this page open until it is done. If you leave, you start again.',
  cancel: 'Cancel upload',
  cancelled: 'Upload cancelled.',
  next: 'Ready for another item.',
  leaving: {
    sending: {
      title: 'Leave while the package is being sent?',
      message: 'Sending stops when you leave, and nothing is kept. The course stays as it is.',
    },
    checking: {
      title: 'Leave before the check is done?',
      message:
        'The package may still be added to the course, but you will not see whether it was, or why not.',
    },
  },
  leave: 'Leave',
  closing: {
    sending: {
      title: 'Stop sending the package?',
      message: 'Nothing of it is kept. What you changed before is saved.',
    },
    checking: {
      title: 'Close before the check is done?',
      message: 'The package may still be added, but you will not see whether it was, or why not.',
    },
  },
  close: 'Close anyway',
  stay: 'Stay here',
  checkingTitle: 'Checking the package',
  checkingBody: 'Everything is sent. The LMS now unpacks it and checks that it can be played.',
  doneTitle: 'The package is in the course',
  toCourse: 'Go to the course',
  refused: (fileName: string): string => `${fileName} was not added`,
  worthKnowing: 'Worth knowing',
  rules:
    'This package has rules about order and scoring that this LMS does not apply. Learners can open it and finish it.',
  technical: 'Technical details',
  technicalLead: 'Notes for whoever made the package:',
} as const;

const count = (files: number): string => (files === 1 ? '1 file' : `${files} files`);

/** "SCORM 2004, 12 files, 3 MB unpacked". */
export function aboutPackage(added: AddedPackage): string {
  const standard = 'scormVersion' in added ? `SCORM ${added.scormVersion}` : 'cmi5';
  return `${standard}, ${count(added.fileCount)}, ${readableSize(added.totalBytes)} unpacked`;
}

export const versionText = (version: number): string =>
  `Version ${version} of the package. People in the middle of an earlier one finish on that.`;
