import './instrument.js';
import { createServer } from 'node:http';
import { createDb, ping } from '@open-lms/db';
import { createApp } from './app.js';
import { startSignIn } from './auth/authenticate.js';
import { loadAssistantPrincipal, loadPrincipal } from './auth/principal.js';
import { adminMfaLine } from './auth/settings.js';
import { issuerSetting, s3Endpoint, webUrlSetting } from './config.js';
import { ensureFirstAdmin } from './first-admin.js';
import { logTo } from './http/request-context.js';
import { closeMailer } from './invites/setup.js';
import { startInvites, type StartedInvites } from './invites/start.js';
import { ltiSettings } from './lti/settings.js';
import { logger } from './logger.js';
import { startAssistantAccess } from './mcp/access.js';
import { mcpAllowedOrigins, mcpSwitchLine } from './mcp/settings.js';
import { migrate } from './migrate.js';
import { loadConnectors } from './modules/connectors/settings.js';
import { startConnectorSync } from './modules/connectors/sync.js';
import { loadAiProviders, resealAiKeys } from './modules/ai-provider/settings.js';
import { startLaunchSigning } from './modules/context/launch-keys.js';
import { contextInstallMode } from './modules/context/install-mode.js';
import { storageAnswers } from './readiness.js';
import { scimBaseUrl } from './scim/settings.js';
import { startScorm } from './scorm/start.js';
import { ensureBucket, prepareBucket } from './storage/bucket.js';
import { s3MediaStore } from './storage/media-store.js';
import { s3Settings } from './storage/s3-store.js';
import { videoLimits } from './videos/settings.js';
import { startVideoSweep } from './videos/sweep.js';

const issuer = issuerSetting(process.env);
if (issuer) {
  process.env.OIDC_ISSUER = issuer;
}
const webUrl = webUrlSetting(process.env);
if (webUrl) {
  process.env.LMS_WEB_URL = webUrl;
}

// Settings that cannot be used stop the start before anything is written. The reason is already
// logged as one line, so the process ends without a stack trace on top of it.
const invites = ((): StartedInvites => {
  try {
    return startInvites(process.env, logTo(logger));
  } catch {
    return process.exit(1);
  }
})();
const { mailer } = invites;

const db = createDb();
if (process.env.MIGRATE_ON_START === 'true') {
  await migrate(db);
  logger.info('migrations applied');
}
await ensureFirstAdmin(db, process.env, logTo(logger));

const mcp = startAssistantAccess(
  process.env,
  (claims) => loadAssistantPrincipal(db, claims),
  (line) => logger.error(line),
);
logTo(logger)(mcpSwitchLine(!!mcp.access));

const launchSigning = await startLaunchSigning(process.env, (line) => logger.error(line));
logger.info(adminMfaLine(process.env));
const lti = ltiSettings(process.env);
if (!lti.ok) {
  logger.warn(`LTI is off: ${lti.problem}. LTI launches and /lti answer 503 until then.`);
}

const connectors = await loadConnectors(process.env, logTo(logger));
const aiProviders = await loadAiProviders(process.env, logTo(logger));
const { scorm, withContent } = await startScorm(process.env, db, logTo(logger));

const storageEndpoint = s3Endpoint();
const storage = s3Settings(process.env);
const media = storage && s3MediaStore(storage);
if (!storage) {
  logger.warn('S3_ENDPOINT (or S3_HOST) and S3_BUCKET are not set. Videos cannot be uploaded.');
}
const app = createApp({
  db,
  readiness: {
    database: () => ping(db),
    storage: () => (storageEndpoint ? storageAnswers(storageEndpoint) : Promise.resolve(false)),
  },
  authenticate: startSignIn(
    process.env,
    (claims) => loadPrincipal(db, claims, logTo(logger)),
    logTo(logger),
  ),
  logger,
  mcp: mcp.access,
  mcpBroken: mcp.broken,
  mcpOrigins: mcpAllowedOrigins(process.env),
  launchKey: launchSigning.key,
  launchSigningBroken: launchSigning.broken,
  contextInstallMode: contextInstallMode(process.env),
  connectors: connectors.on,
  connectorsBroken: connectors.broken,
  aiProviders,
  scimBaseUrl: scimBaseUrl(process.env),
  lti: { settings: lti, installMode: contextInstallMode(process.env) },
  media,
  videoLimits: videoLimits(process.env),
  scorm,
  invites,
});

const port = Number(process.env.PORT ?? 4000);
const server = createServer(withContent(app));
// A 512 MB course package over a slow line takes longer than Node's five minutes.
server.requestTimeout = 60 * 60 * 1000;
server.listen(port, process.env.LMS_API_BIND_HOST, () => {
  logger.info({ port }, 'api listening');
});
// The connections kept open to the mail server are ended with the API.
process.once('SIGTERM', () => {
  closeMailer(mailer);
  server.close();
});

if (connectors.on) {
  startConnectorSync(db, connectors.on, logTo(logger));
}
void resealAiKeys(db, aiProviders, logTo(logger));

if (storage && media) {
  void prepareBucket(() => ensureBucket(storage), logTo(logger)).then(() =>
    startVideoSweep(db, media, logTo(logger)),
  );
}
