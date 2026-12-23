// A stand-in for kcadm.sh that keeps a realm in a file, for the few calls the reset scripts make.
// It answers as Keycloak 26.8 does: sub-flows start disabled, and names must be new.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const [dir, verb, path, ...options] = process.argv.slice(2);
const store = join(dir, 'realm.json');
const state = JSON.parse(readFileSync(store, 'utf8'));
const save = () => writeFileSync(store, JSON.stringify(state));
const after = (name) => options[options.indexOf(name) + 1];
const input = () => JSON.parse(readFileSync(0, 'utf8'));
const refuse = (why) => {
  process.stderr.write(`${why}\n`);
  process.exit(1);
};
const newId = () => `id-${(state.last = (state.last ?? 0) + 1)}`;
const flowBy = (key, value) => state.flows.find((flow) => flow[key] === value);

function listed(flow, level = 0) {
  const steps = state.steps
    .filter((step) => step.parentFlow === flow.id)
    .toSorted((a, b) => a.priority - b.priority);
  return steps.flatMap((step) => {
    const { id, requirement, priority, authenticator: providerId, alias, flowId } = step;
    const common = { id, level, requirement, priority };
    if (!flowId) {
      return [{ ...common, providerId, alias, displayName: `The step ${providerId}` }];
    }
    const inner = flowBy('id', flowId);
    const shown = { ...common, authenticationFlow: true, displayName: inner.alias, flowId };
    return [shown, ...listed(inner, level + 1)];
  });
}

function merge(into, from) {
  for (const [key, value] of Object.entries(from)) {
    const both = [into[key], value].every((v) => v && typeof v === 'object');
    into[key] = both ? merge(into[key], value) : value;
  }
  return into;
}

function addFlow(flow) {
  if (flowBy('alias', flow.alias)) {
    refuse('New flow alias name already exists');
  }
  const id = newId();
  state.flows.push({ ...flow, id });
  return id;
}

function addSettings(stepId, { alias, config }) {
  if (state.steps.some((step) => step.alias === alias)) {
    refuse('Authentication execution configuration already exists');
  }
  Object.assign(
    state.steps.find((step) => step.id === stepId),
    { alias, config },
  );
  return newId();
}

function addStep(step) {
  const id = newId();
  state.steps.push({ ...step, id });
  return id;
}

function remove(id) {
  const steps = state.steps.filter((step) => step.parentFlow === id);
  steps.filter((step) => step.flowId).forEach((step) => remove(step.flowId));
  state.steps = state.steps.filter((step) => step.parentFlow !== id);
  state.flows = state.flows.filter((flow) => flow.id !== id);
}

function setFields() {
  const values = options.flatMap((option, i) => (options[i - 1] === '-s' ? [option] : []));
  for (const value of values) {
    const [, key, text] = /^([^=]+)=(.*)$/.exec(value);
    const attribute = /^attributes\."(.+)"$/.exec(key)?.[1];
    if (attribute) {
      state.realm.attributes[attribute] = text;
    } else {
      state.realm[key] = /^[{tf]/.test(text) ? JSON.parse(text) : text;
    }
  }
}

const inFlow = (kind) => {
  const [, alias] = new RegExp(`^authentication/flows/([^/]+)/executions${kind}$`).exec(path) ?? [];
  return alias && (flowBy('alias', decodeURIComponent(alias)) ?? refuse('Resource not found'));
};

// The one call that gives the values of every step's settings at once.
const exported = () => ({
  ...state.realm,
  authenticationFlows: state.flows,
  authenticatorConfig: state.steps
    .filter((step) => step.alias)
    .map(({ id, alias, config }) => ({ id, alias, config })),
});

const answers = {
  get() {
    if (path === 'realms/lms') {
      return state.realm;
    }
    return path === 'authentication/flows'
      ? state.flows.filter((flow) => flow.topLevel)
      : listed(inFlow(''));
  },
  create() {
    if (path === 'partial-export') {
      return exported();
    }
    const body = input();
    const parent = inFlow('/flow');
    if (parent) {
      const flowId = addFlow({ alias: body.alias, providerId: body.type });
      addStep({ parentFlow: parent.id, flowId, requirement: 'DISABLED', priority: body.priority });
      return flowId;
    }
    const [, step] = /^authentication\/executions\/([^/]+)\/config$/.exec(path) ?? [];
    if (step) {
      return addSettings(step, body);
    }
    return path === 'authentication/flows' ? addFlow(body) : addStep(body);
  },
  update() {
    if (path !== 'realms/lms') {
      const { id, requirement, priority } = input();
      Object.assign(
        state.steps.find((step) => step.id === id),
        { requirement, priority },
      );
    } else if (options.includes('--merge')) {
      merge(state.realm, input());
    } else {
      setFields();
    }
  },
  delete: () => remove(path.split('/').at(-1)),
};

const csv = (rows) => {
  const fields = after('--fields').split(',');
  return rows.map((row) => fields.map((field) => row[field] ?? '').join(',')).join('\n');
};

appendFileSync(join(dir, 'calls'), `${[verb, path, ...options].join(' ')}\n`);
if (state.failAt && state.failAt-- === 1) {
  save();
  refuse('Connection refused');
}
const answer = answers[verb]();
save();
if (verb === 'get' || options.includes('-o')) {
  const text = options.includes('--format') ? csv(answer) : JSON.stringify(answer, null, 2);
  process.stdout.write(`${text.replaceAll('": ', '" : ')}\n`);
} else if (options.includes('-i')) {
  process.stdout.write(`${answer}\n`);
}
