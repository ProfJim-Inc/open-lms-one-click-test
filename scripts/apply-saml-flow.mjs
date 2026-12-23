// Upgrade an existing lms realm. See docs/sign-in-saml.md for permissions and recovery.
import realm from '../deploy/keycloak/lms-realm.json' with { type: 'json' };
import { isDeepStrictEqual } from 'node:util';
import { planSamlMappers, samlProviders } from './saml-mappers.mjs';
import { checkProfileUnchanged } from './saml-profile.mjs';

const flow = (alias) => realm.authenticationFlows.find((f) => f.alias === alias);
const root = flow('LMS after SSO');
const config = (step) =>
  realm.authenticatorConfig.find((c) => c.alias === step.authenticatorConfig);
const policy = (r) =>
  Object.fromEntries(Object.entries(r).filter(([key]) => key.startsWith('otpPolicy')));
const flows = 'authentication/flows';
const executions = (f) => `${flows}/${encodeURIComponent(f.alias)}/executions`;
const instances = 'identity-provider/instances';
const steps = (f) => f.authenticationExecutions.toSorted((a, b) => a.priority - b.priority);

function api(env, request) {
  const { KEYCLOAK_URL, KEYCLOAK_ADMIN_TOKEN } = env;
  const url = URL.parse(KEYCLOAK_URL);
  const local = url?.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (
    !url ||
    (!local && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw new Error('Set KEYCLOAK_URL to an HTTPS address (HTTP is allowed on localhost)');
  if (!KEYCLOAK_ADMIN_TOKEN?.trim()) throw new Error('Set KEYCLOAK_ADMIN_TOKEN');
  const base = url.href.replace(/\/$/, '') + '/admin/realms/' + realm.realm;
  return async function admin(method, path, body, optional = false) {
    const label = `Keycloak ${method} ${path || realm.realm}`;
    let response;
    try {
      response = await request(base + (path ? '/' + path : ''), {
        method,
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${KEYCLOAK_ADMIN_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error(`${label} failed. Check KEYCLOAK_URL and KEYCLOAK_ADMIN_TOKEN.`);
    }
    if (optional && response.status === 404) return;
    if (!response.ok) throw new Error(`${label} returned ${response.status}`);
    if (method !== 'GET') return response.headers.get('Location')?.split('/').pop();
    try {
      return await response.json();
    } catch {
      throw new Error(`${label} returned invalid JSON`);
    }
  };
}

function created(id, path) {
  if (!id || !/^[\w-]+$/.test(id))
    throw new Error(
      `Missing Keycloak ID after creating ${path}. Check admin events before retrying.`,
    );
  return id;
}

async function build(admin, parent, parentFlow) {
  for (const step of steps(parent)) {
    const { priority, requirement, authenticator } = step;
    if (step.authenticatorFlow) {
      const child = flow(step.flowAlias);
      const path = executions(parent);
      // This endpoint creates the child and its disabled parent execution atomically.
      const flowId = created(
        await admin('POST', path + '/flow', {
          alias: child.alias,
          type: child.providerId,
          priority,
        }),
        child.alias,
      );
      const link = (await admin('GET', path)).find((e) => e.flowId === flowId && e.level === 0);
      if (!link?.id) throw new Error('Missing new sub-flow ' + child.alias);
      await admin('PUT', path, { id: link.id, priority, requirement });
      await build(admin, child, flowId);
    } else {
      const id = created(
        await admin('POST', 'authentication/executions', {
          parentFlow,
          authenticator,
          priority,
          requirement,
        }),
        authenticator,
      );
      if (step.authenticatorConfig)
        await admin('POST', `authentication/executions/${id}/config`, config(step));
    }
  }
}

async function verify(admin, top) {
  // Keycloak returns a depth-first list in execution order. Console-created flows
  // can use different priority numbers for the same order.
  const rows = await admin('GET', executions(root));
  let index = 0;
  function check(label, actual, expected) {
    if (actual !== expected)
      throw new Error(`${root.alias} differs at ${label} (expected ${expected}).`);
  }
  async function visit(f, live, level) {
    check(f.alias + ' alias', live.alias, f.alias);
    check(f.alias + ' providerId', live.providerId, f.providerId);
    check(f.alias + ' topLevel', live.topLevel, !!f.topLevel);
    for (const [position, step] of steps(f).entries()) {
      const row = rows[index++];
      const label = `${f.alias}, step ${position + 1} (${step.flowAlias ?? step.authenticator})`;
      check(label + ' level', row?.level, level);
      check(label + ' requirement', row.requirement, step.requirement);
      check(label + ' sub-flow', !!row.authenticationFlow, !!step.authenticatorFlow);
      check(label + ' config', !!row.authenticationConfig, !!step.authenticatorConfig);
      if (step.authenticatorFlow) {
        check(label + ' alias', row.displayName, step.flowAlias);
        await visit(flow(step.flowAlias), await admin('GET', flows + '/' + row.flowId), level + 1);
      } else check(label + ' providerId', row.providerId, step.authenticator);
      if (step.authenticatorConfig) {
        const expected = config(step);
        const actual = await admin('GET', 'authentication/config/' + row.authenticationConfig);
        check(label + ' config alias', actual.alias, expected.alias);
        for (const key of Object.keys({ ...actual.config, ...expected.config }))
          check(label + ' config ' + key, actual.config?.[key], expected.config[key]);
      }
    }
  }
  await visit(root, top, 0);
  check('execution count', rows.length, index);
}

export async function applySamlFlow(env, args, request = fetch) {
  const admin = api(env, request);
  const optional = (path) => admin('GET', path, undefined, true);
  const apply = args.includes('--apply');
  const names = args.filter((a) => a !== '--apply');
  const all = names.length === 1 && names[0] === '--all-saml';
  if (!all && (!names.length || names.some((a) => !/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(a))))
    throw new Error('Usage: node scripts/apply-saml-flow.mjs [--apply] <alias ... | --all-saml>');
  const changes = [];
  const undo = [];
  function update(label, path, before, after) {
    changes.push({
      label,
      run: () => put(label, path, before, after),
    });
  }
  // A realm update without these resets them to Keycloak's defaults, so send them back as they are.
  // See updateRealm in Keycloak 26.8.4's DefaultExportImportManager. CIBA and PAR are attributes.
  const kept = ({ oauth2DeviceCodeLifespan, oauth2DevicePollingInterval, attributes }) => ({
    oauth2DeviceCodeLifespan,
    oauth2DevicePollingInterval,
    attributes,
  });
  async function put(label, path, before, after) {
    if (path === 'users/profile') {
      await checkProfileUnchanged(admin, before);
    }
    const body = (values, latest) => (path ? values : { ...kept(latest), ...values });
    // A PUT can succeed even if its response is lost. Register the undo first, and check there
    // what Keycloak holds. The realm has far more settings than the ones sent.
    undo.push(async () => {
      const latest = await admin('GET', path);
      const keys = Object.keys({ ...before, ...after });
      const same = (value) => keys.every((key) => isDeepStrictEqual(latest[key], value[key]));
      if (same(before)) return;
      if (!same(after)) throw new Error(`${label}: changed during setup`);
      await admin('PUT', path, body(before, latest));
    });
    await admin('PUT', path, path ? after : body(after, await admin('GET', path)));
  }

  const live = await admin('GET', '');
  if (live.browserFlow !== realm.browserFlow)
    throw new Error(`Bind Browser to ${realm.browserFlow} first.`);
  const role = realm.roles.realm.find((r) => r.name === 'lms-admin');
  if (!(await optional('roles/' + role.name)))
    throw new Error(`Create realm role ${role.name} first.`);
  const existing = (await admin('GET', flows)).find((f) => f.alias === root.alias);
  if (existing) await verify(admin, existing);
  else {
    // Keycloak lists only top-level flows. Also check aliases used by nested flows.
    for (const f of [
      root,
      ...steps(root)
        .filter((s) => s.authenticatorFlow)
        .map((s) => flow(s.flowAlias)),
    ]) {
      if (await optional(executions(f)))
        throw new Error(f.alias + ' already exists as a different flow.');
    }
    changes.push({
      label: 'Create and verify ' + root.alias,
      async run() {
        const { alias, providerId, topLevel } = root;
        const id = created(await admin('POST', flows, { alias, providerId, topLevel }), alias);
        // Keycloak deletes linked sub-flows, executions and their configs recursively.
        undo.push(() => admin('DELETE', flows + '/' + id));
        await build(admin, root, id);
        await verify(admin, await admin('GET', flows + '/' + id));
      },
    });
  }

  // Keycloak replaces the entire OTP policy, including settings omitted by the import.
  const diff = Object.keys(policy(realm)).filter((k) => live[k] !== realm[k]);
  if (diff.length)
    update('Update ' + diff.map((k) => k + '=' + realm[k]).join(', '), '', policy(live), {
      ...policy(live),
      ...policy(realm),
    });

  // Omission in the import selects Keycloak's DefaultRequiredActions, including Configure OTP.
  const alias = 'CONFIGURE_TOTP';
  const expected = realm.requiredActions?.find((a) => a.alias === alias);
  const flags = {
    enabled: expected?.enabled ?? true,
    defaultAction: expected?.defaultAction ?? false,
  };
  const action = 'authentication/required-actions/' + alias;
  const current = await optional(action);
  if (!current) {
    const available = await admin('GET', 'authentication/unregistered-required-actions');
    const provider = available.find((a) => a.providerId === alias);
    if (!provider) throw new Error(alias + ' is unavailable in Keycloak.');
    changes.push({
      label: 'Register ' + alias,
      async run() {
        await admin('POST', 'authentication/register-required-action', provider);
        undo.push(() => admin('DELETE', action));
        const registered = await admin('GET', action);
        if (
          registered.enabled !== flags.enabled ||
          registered.defaultAction !== flags.defaultAction
        )
          await admin('PUT', action, { ...registered, ...flags });
      },
    });
  } else if (current.enabled !== flags.enabled || current.defaultAction !== flags.defaultAction) {
    update(
      `Set ${alias} enabled=${flags.enabled}, default=${flags.defaultAction}`,
      action,
      current,
      { ...current, ...flags },
    );
  }

  const providers = await samlProviders(admin);
  const selected = new Set(all ? providers.keys() : names);
  const mappers = await planSamlMappers(admin, providers, selected, { upgrade: true });
  for (const { label, path, before, after } of mappers) {
    if (before) {
      update(label, path, before, after);
    } else {
      changes.push({
        label,
        async run() {
          const id = created(await admin('POST', path, after), after.name);
          undo.push(() => admin('DELETE', path + '/' + id));
        },
      });
    }
  }

  for (const name of selected) {
    const path = instances + '/' + encodeURIComponent(name);
    const provider = await optional(path);
    if (provider?.alias !== name || provider.providerId !== 'saml')
      throw new Error(name + ' is not an installed SAML provider.');
    if (provider.trustEmail !== false) throw new Error(name + ': turn Trust email off first.');
    const bound = provider.postBrokerLoginFlowAlias;
    if (bound && bound !== root.alias)
      throw new Error(`${name} already uses post login flow ${bound}`);
    if (bound) continue;
    changes.push({
      label: `Set ${name} post login flow to ${root.alias}`,
      async run() {
        if (!isDeepStrictEqual(await admin('GET', path), provider))
          throw new Error(`${name} changed since preflight. Check its settings and retry.`);
        // Keycloak 26.8 IdentityProviderResource.updateIdpFromRep restores masked clientSecret.
        const updated = { ...provider, postBrokerLoginFlowAlias: root.alias };
        await put(name, path, provider, updated);
      },
    });
  }

  const lines = changes.map((c) => c.label);
  if (!lines.length) lines.push('No changes needed.');
  if (!apply) lines.unshift('Preview only. Use --apply to make changes.');
  else {
    try {
      for (const change of changes) await change.run();
    } catch (error) {
      // Stop rollback if a provider could still reference the new flow.
      try {
        for (const restore of undo.reverse()) await restore();
      } catch (cleanup) {
        throw new Error(
          `${error.message}. Rollback failed: ${cleanup.message}. Check admin events.`,
        );
      }
      throw error;
    }
  }
  lines.push('After applying, end existing admin sessions in Keycloak.');
  return lines.join('\n');
}

if (import.meta.main) {
  try {
    console.log(await applySamlFlow(process.env, process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
