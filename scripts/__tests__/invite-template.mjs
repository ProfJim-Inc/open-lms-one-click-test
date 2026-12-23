import { registerHooks } from 'node:module';
import { URL } from 'node:url';

const MAIL = new URL('../../apps/api/src/mail/', import.meta.url).href;

// The API's sources name each other as the built .js files; here nothing is built, so Node reads
// the .ts beside it and strips the types itself.
registerHooks({
  resolve(specifier, context, next) {
    const ours = context.parentURL?.startsWith(MAIL) && specifier.startsWith('./');
    return next(ours ? specifier.replace(/\.js$/, '.ts') : specifier, context);
  },
});

const { inviteHtml } = await import(`${MAIL}invite-html.ts`);
const { inviteColours } = await import(`${MAIL}invite-message.ts`);

/** The invite email's own template, in the product's default colours, around other words. */
export const inviteLook = (words, url) =>
  inviteHtml(words, inviteColours(undefined), { inviteUrl: url });
