/* global document, location, fetch, crypto, URLSearchParams, structuredClone */
// Reports over xAPI as cmi5 asks: everything it needs is in the address it was opened with.
const query = new URLSearchParams(location.search);
const endpoint = query.get('endpoint').replace(/\/?$/, '/');
const actor = JSON.parse(query.get('actor'));
const activityId = query.get('activityId');
const registration = query.get('registration');
const VERBS = 'http://adlnet.gov/expapi/verbs';
const CATEGORIES = 'https://w3id.org/xapi/cmi5/context/categories';
const began = Date.now();
let headers;
let contextTemplate;

const agent = JSON.stringify(actor);
const stateAddress = (stateId) =>
  `${endpoint}activities/state?${new URLSearchParams({ stateId, activityId, agent, registration })}`;
const showSecondPage = () => {
  document.getElementById('place').textContent = 'Page 2 of 2';
};

/** Says a refusal on the page, so a failing test shows it. */
async function send(address, options) {
  const answer = await fetch(address, options);
  if (!answer.ok) {
    const text = `${address}: ${answer.status} ${await answer.text()}`;
    document.body.append(text);
    throw new Error(text);
  }
  return answer;
}

const sendJson = (address, method, body) =>
  send(address, {
    method,
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

function say(verb, { result, categories = ['cmi5'] } = {}) {
  const context = structuredClone(contextTemplate);
  context.registration = registration;
  context.contextActivities ??= {};
  context.contextActivities.category = [
    ...(context.contextActivities.category ?? []),
    ...categories.map((name) => ({ id: `${CATEGORIES}/${name}` })),
  ];
  return sendJson(`${endpoint}statements`, 'POST', {
    id: crypto.randomUUID(),
    actor,
    verb: { id: `${VERBS}/${verb}` },
    object: { id: activityId, objectType: 'Activity' },
    context,
    timestamp: new Date().toISOString(),
    ...(result ? { result } : {}),
  });
}

async function start() {
  const pass = await (await send(query.get('fetch'), { method: 'POST' })).json();
  headers = { Authorization: `Basic ${pass['auth-token']}`, 'X-Experience-API-Version': '1.0.3' };
  const launch = await (await send(stateAddress('LMS.LaunchData'), { headers })).json();
  contextTemplate = launch.contextTemplate;
  // cmi5 asks for the learner's preferences too. A learner who has none gets a 404.
  const preferences = new URLSearchParams({ profileId: 'cmi5LearnerPreferences', agent });
  await fetch(`${endpoint}agents/profile?${preferences}`, { headers });
  await say('initialized');
  const place = await fetch(stateAddress('place'), { headers });
  if (place.ok && (await place.json()).page === 2) {
    showSecondPage();
  }
}
const started = start();

document.getElementById('on').onclick = async () => {
  await started;
  showSecondPage();
  await sendJson(stateAddress('place'), 'PUT', { page: 2 });
};
document.getElementById('end').onclick = async () => {
  await started;
  const duration = `PT${Math.max(1, Math.round((Date.now() - began) / 1000))}S`;
  const result = { completion: true, duration };
  await say('completed', { result, categories: ['cmi5', 'moveon'] });
  await say('terminated', { result: { duration } });
};
