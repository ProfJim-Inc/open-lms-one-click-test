/** The API's name, licence and version, for everything that states them. */
export const API_NAME = 'open-lms API';
export const API_LICENCE = 'AGPL-3.0-only';
export const apiVersion = (): string => process.env.APP_VERSION ?? 'dev';
