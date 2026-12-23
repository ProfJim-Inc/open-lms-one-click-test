import express, { type Express } from 'express';
import helmet from 'helmet';
import { type Database, type UploadLimits } from '@open-lms/db';
import { httpLogger, type Logger } from '@open-lms/logger';
import { signInNotWired } from './auth/authenticate.js';
import { ApiError } from './errors.js';
import { errorHandler, notFound } from './http/error-handler.js';
import { assignRequestId, logTo, requestFields, silentLog } from './http/request-context.js';
import { createApi, type Api, type Authenticate } from './http/route.js';
import { ltiContext, type LtiContext, type LtiOptions } from './lti/context.js';
import { mountLti } from './lti/endpoint.js';
import { ltiSettings } from './lti/settings.js';
import type { AssistantAccess } from './mcp/access.js';
import { registerConnection } from './mcp/discovery.js';
import { mountAssistants } from './mcp/mount.js';
import { type Connectors } from './modules/connectors/settings.js';
import { contextInstallMode } from './modules/context/install-mode.js';
import { NO_AI_PROVIDERS, type AiProviders } from './modules/ai-provider/settings.js';
import { type LaunchKey } from './modules/context/launch-keys.js';
import { inviteSetup, type InviteSetup } from './invites/setup.js';
import { type ReadinessChecks } from './readiness.js';
import { registerAiProviderRoutes } from './routes/ai-provider.js';
import { registerMcpSettings } from './routes/mcp-settings.js';
import { registerContentRoutes } from './routes/content.js';
import { registerAuditEventRoutes } from './routes/audit-events.js';
import { registerAiCoachRoutes } from './routes/ai-coach.js';
import { registerBrandRoutes } from './routes/brand.js';
import { registerConsentRoutes } from './routes/consents.js';
import { registerContextLaunchRoutes } from './routes/context-launch.js';
import { registerConnectorAppRoutes } from './routes/connector-apps.js';
import { registerContextPolicyRoutes } from './routes/context-policy.js';
import { registerGroupRoleMappingRoutes } from './routes/group-role-mappings.js';
import { registerGroupRoutes } from './routes/groups.js';
import { registerInviteRoutes } from './routes/invites.js';
import { registerLaunchKeyRoutes } from './routes/launch-keys.js';
import { registerLibraryRoutes } from './routes/library.js';
import { registerLtiToolRoutes } from './routes/lti-tools.js';
import { registerMeRoutes } from './routes/me.js';
import { registerMyConnectorRoutes } from './routes/my-connectors.js';
import { registerMyNameRoutes } from './routes/my-name.js';
import { registerOpenApiRoutes } from './routes/openapi.js';
import { registerOrgTreeRoutes } from './routes/org-tree.js';
import { registerOverviewRoutes } from './routes/overview.js';
import { registerPeopleRoutes } from './routes/people.js';
import { registerProfileRoutes } from './routes/profile.js';
import { registerSetupRoutes } from './routes/setup.js';
import { registerScimTokenRoutes } from './routes/scim-tokens.js';
import { registerPlaybackRoutes } from './routes/playback.js';
import { registerStatusRoutes } from './routes/status.js';
import { registerVideoUploadRoutes } from './routes/video-uploads.js';
import { mountScim } from './scim/endpoint.js';
import { type ScormContent } from './scorm/launch.js';
import { type MediaStore } from './storage/media-store.js';
import { videoLimits } from './videos/settings.js';
import { storageUnavailable } from './videos/storage-errors.js';

export interface AppOptions {
  db?: Database;
  readiness?: ReadinessChecks;
  authenticate?: Authenticate;
  logger?: Logger;
  /** The address seen by the directory when a proxy terminates HTTPS. */
  scimBaseUrl?: string;
  /** Serves AI assistants at /mcp. Off unless MCP_ENABLED is true. */
  mcp?: AssistantAccess;
  /** MCP is switched on but its settings cannot be used: /ready shows `mcp: false`, and stays ready. */
  mcpBroken?: boolean;
  /** Browser origins /mcp answers (MCP_ALLOWED_ORIGINS). Unset refuses every Origin. */
  mcpOrigins?: readonly string[];
  /** Signs coach and roleplay launches; its public half is served at /.well-known/jwks.json. */
  launchKey?: LaunchKey;
  /** `CONTEXT_INSTALL_MODE`. Only `connected` lets a coach or roleplay be launched at all. */
  contextInstallMode?: string;
  /** A launch key is set but cannot be used: /ready shows `launchSigning: false`, and stays ready. */
  launchSigningBroken?: boolean;
  /** Reads company systems for the admin. Off unless CONNECTORS_ENABLED is true. */
  connectors?: Connectors;
  /** Connectors are on but their key cannot be used: /ready shows `connectors: false`. */
  connectorsBroken?: boolean;
  /** LTI 1.3 settings and install mode. Unset: read from the environment. */
  lti?: LtiOptions;
  /** Keeps the AI provider keys. Without it the page says what IT has to set. */
  aiProviders?: AiProviders;
  /** Where uploaded videos are kept. Without it their routes answer `storage_unavailable`. */
  media?: MediaStore;
  /** The largest video taken and how many uploads may be open; see `videoLimits`. */
  videoLimits?: UploadLimits;
  /** Where SCORM and cmi5 packages are kept and played from. Without it their routes answer 503. */
  scorm?: ScormContent;
  /** How invites go out. Without it no mail is sent and each invite's link is answered instead. */
  invites?: Partial<InviteSetup>;
}

// Declared with or without a database, so the route list is the same however the app starts.
function databaseOf(options: AppOptions): () => Database {
  return () => {
    if (!options.db) {
      throw new ApiError('internal', 'Something went wrong', undefined, {
        cause: new Error('the app was created without a database'),
      });
    }
    return options.db;
  };
}

// Optional features that are set up but cannot run: /ready shows each one as a false check.
const notWorking = (options: AppOptions): string[] => [
  ...(options.launchSigningBroken ? ['launchSigning'] : []),
  ...(options.mcpBroken ? ['mcp'] : []),
  ...(options.connectorsBroken ? ['connectors'] : []),
  ...(options.aiProviders?.status === 'bad_install_key' ? ['aiProvider'] : []),
];

function registerDataRoutes(
  api: Api,
  db: () => Database,
  lti: () => LtiContext,
  options: AppOptions,
): void {
  const { scorm } = options;
  const invites = inviteSetup(options.invites);
  registerPeopleRoutes(api, db, invites);
  registerInviteRoutes(api, db, invites);
  registerProfileRoutes(api, db);
  registerMyNameRoutes(api, db);
  registerContextPolicyRoutes(api, db);
  registerBrandRoutes(api, db);
  registerAiCoachRoutes(api, db);
  registerConsentRoutes(api, db);
  registerGroupRoutes(api, db);
  registerSetupRoutes(api, db);
  registerScimTokenRoutes(api, db);
  registerGroupRoleMappingRoutes(api, db);
  registerOrgTreeRoutes(api, db);
  registerOverviewRoutes(api, db);
  registerAuditEventRoutes(api, db);
  registerContentRoutes(api, db, lti, scorm);
  registerLtiToolRoutes(api, db, lti);
  registerLibraryRoutes(api, db);
  registerAiProviderRoutes(api, db, options.aiProviders ?? NO_AI_PROVIDERS);
}

const ltiFromEnv = (): LtiOptions => ({
  settings: ltiSettings(process.env),
  installMode: contextInstallMode(process.env),
});

/** The launch routes exist only on an install that holds a launch key. */
function registerLaunchRoutes(api: Api, options: AppOptions): void {
  const { launchKey } = options;
  if (!launchKey) {
    return;
  }
  registerLaunchKeyRoutes(api, launchKey);
  registerContextLaunchRoutes(api, databaseOf(options), {
    key: launchKey,
    installMode: options.contextInstallMode,
  });
}

/** The connector routes exist only while connectors are on. */
function registerConnectors(api: Api, options: AppOptions): void {
  const { connectors } = options;
  if (!connectors) {
    return;
  }
  const db = databaseOf(options);
  registerConnectorAppRoutes(api, db, connectors);
  registerMyConnectorRoutes(api, db, connectors);
}

function mediaOf(options: AppOptions): () => MediaStore {
  return () => {
    if (!options.media) {
      throw storageUnavailable();
    }
    return options.media;
  };
}

function registerVideoRoutes(api: Api, options: AppOptions): void {
  const limits = options.videoLimits ?? videoLimits();
  const video = { db: databaseOf(options), store: mediaOf(options), limits };
  registerVideoUploadRoutes(api, video);
  registerPlaybackRoutes(api, video);
}

export function createApp(options: AppOptions = {}): Express {
  const { logger } = options;
  const app = express();
  app.use(assignRequestId);
  if (logger) {
    const logRequest = httpLogger(logger, requestFields);
    app.use(function writeRequestLine(req, res, next) {
      logRequest(req, res, next);
    });
  }
  app.use(helmet());

  const authenticate = options.authenticate ?? signInNotWired;
  const log = logger ? logTo(logger) : silentLog;
  const api = createApi(app, authenticate, log);
  registerStatusRoutes(api, options.readiness, notWorking(options));
  registerLaunchRoutes(api, options);
  registerMeRoutes(api);
  registerConnection(api, databaseOf(options), options.mcp);
  registerMcpSettings(api, databaseOf(options), options.mcp?.resource);
  registerOpenApiRoutes(api);
  const lti = ltiContext(databaseOf(options), options.lti ?? ltiFromEnv(), log);
  registerDataRoutes(api, databaseOf(options), lti, options);
  registerConnectors(api, options);
  registerVideoRoutes(api, options);
  mountScim(app, databaseOf(options), log, options.scimBaseUrl);
  mountLti(app, lti);
  app.locals.routes = api.routes;
  mountAssistants(app, api.tools, options, log);

  app.use(notFound);
  app.use(errorHandler(log));
  return app;
}
