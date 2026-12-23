/// <reference types="next" />
/// <reference types="next/image-types/global" />

// Read in place of next-env.d.ts, which tsconfig.json leaves out. Next writes that file, and beside
// a pages folder it types usePathname and its like as null for pages outside app/. There are none:
// pages/ holds one API handler.
