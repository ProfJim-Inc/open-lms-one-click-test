/** @type {import('next').NextConfig} */
export default {
  output: 'standalone',
  // `next dev` prints what a server action is given, and one of them is given an API key.
  logging: { serverFunctions: false },
  transpilePackages: ['@open-lms/ui', '@open-lms/maker-ui'],
  // Links from before this page moved to the course it is about.
  redirects: async () => [
    {
      source: '/admin/settings/ai/:id',
      destination: '/admin/courses/:id/may-read',
      permanent: false,
    },
  ],
  // Kept beside the learner's other addresses; only a pages/api handler can give a part its length.
  rewrites: async () => [
    {
      source: '/learner-api/media/videos/:token',
      destination: '/api/media/videos/:token',
    },
  ],
  // A course can link to or play from another site; that site is never told which page sent it.
  // Many courses save their last work only as they unload, which Chrome blocks unless this page, the
  // frame and the content all allow it. The first page of a visit counts, so every page says it.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Permissions-Policy', value: 'unload=*' },
      ],
    },
  ],
};
