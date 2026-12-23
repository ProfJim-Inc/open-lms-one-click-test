import 'server-only';

/** This install's own words on the sign-in page. Without a setting, each page keeps its usual ones. */
export interface SignInWords {
  title?: string;
  lead?: string;
}

/** Keycloak's pages get the same two settings from `apply-sign-in-words.sh`. */
export function signInWords(): SignInWords {
  const title = process.env.LMS_SIGN_IN_TITLE?.trim();
  const lead = process.env.LMS_SIGN_IN_TEXT?.trim();
  return { ...(title && { title }), ...(lead && { lead }) };
}
