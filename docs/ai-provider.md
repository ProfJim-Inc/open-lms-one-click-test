# AI provider

AI features use the organization's own account at a provider. An IT admin picks the provider and
saves its key in **Settings > AI provider**. No AI feature uses this yet: it is the base for them.

| Provider     | Where requests go                                                      |
| ------------ | ---------------------------------------------------------------------- |
| OpenAI       | `api.openai.com`                                                       |
| Anthropic    | `api.anthropic.com`                                                    |
| Google       | `generativelanguage.googleapis.com`                                    |
| Azure OpenAI | Your resource: `*.openai.azure.com` or `*.cognitiveservices.azure.com` |

## Set up the server

**On Render, Railway, CapRover, Coolify and Dokploy** a new install has its install key already. Start
at step 3 and set it on `api`. On Coolify and Dokploy, set it in the project's environment variables.

1. Make the install key: `openssl rand -base64 32`.
2. Set `CONNECTOR_SECRETS_KEY` to that value, or `CONNECTOR_SECRETS_KEY_FILE` to a file that holds
   it. It encrypts every AI provider key in the database, and every [connector](connectors.md) key.
   If connectors are on, it is set already. With Helm, put it in the API Secret. With Compose, a
   file also has to be mounted into the `api` container.
3. Set `CONTEXT_INSTALL_MODE=connected`. Unset, or `internal-only`, no AI provider is called.
   This setting also lets [learner context](architecture/context-packet.md) go to coaches, for the
   fields allowed on each coach, and names or emails to an [LTI tool](architecture/lti.md) whose
   admin allowed them.
4. Restart the API. `/ready` shows `aiProvider: false` when the install key cannot be used, and the
   log names the setting to fix.

With Compose, "restart" on this page means making the container again. A plain
`docker compose restart` keeps the old settings:

```sh
docker compose --env-file .env -f deploy/compose/docker-compose.yml up -d --no-deps api
```

Keep a copy of the install key apart from the database backup. Without it nobody can open the saved
keys, and each one has to be entered again. It is not the LTI key: see
[both keys](deploy.md#encryption-keys).

`AI_ENABLED` and `AI_BASE_URL` do nothing today and are not needed here.

## Add a provider

1. Make an API key in your account at the provider.
2. In **Settings > AI provider**, pick the provider, paste the key and choose the model. For Azure,
   give the endpoint of the resource, and the name of your deployment as the model.
3. **Check key** sends one short request, which the provider may bill, and saves nothing.
4. **Save**. The first provider saved is put in use. For another one, press **Use this provider**.

The suggested Anthropic model needs 30-day data retention at Anthropic. An account with zero data
retention can enter `claude-opus-5-5` instead.

Only an IT admin (`platform.manage`) sees this section. A saved key is never shown again, only its
last four characters. Saving, choosing and removing are in the audit log, without the key.
Removing a key does not delete it at the provider, so delete it there too. When the provider in use
is removed, no other one takes its place until someone chooses it.

## What leaves the network

- The key, the model name and the text an AI feature sends go to the provider in use, over HTTPS.
  Nothing goes to the LMS project.
- **Check key** sends only a fixed sentence, with no data of the organization.
- OpenAI, Azure OpenAI and Google are asked not to store the request (`store: false`). Each
  provider's own terms still decide what it keeps, for example to look for abuse.

## Networks with a proxy

If the API reaches the internet only through a proxy, **Check key** says that the provider did not
answer until the API is told to use the proxy. Set these on the API and restart it:

- `NODE_USE_ENV_PROXY=1`. Without it, `HTTPS_PROXY` is ignored.
- `HTTPS_PROXY`: the address of the proxy.
- `NO_PROXY`: the hosts inside your network that the API calls, such as Keycloak and the file store.

Compose does not pass these on. Add them to `api` in a Compose file of your own.

## Change the install key

1. Set `CONNECTOR_SECRETS_PREVIOUS_KEY` to the old key and `CONNECTOR_SECRETS_KEY` to a new one, and
   restart every API server. AI keys are encrypted with the new key as the API starts.
2. With more than one API server, wait until all of them are new, then restart them once more with
   both keys still set. This also covers a key that was saved through an old server meanwhile. Until
   then an old server may say that a key can no longer be read. Do not replace it: that passes.
3. Look in the log for `ai provider keys sealed again`. `lost` must be `0`. A start that finds
   nothing to do writes no such line.
4. With connectors on, wait until [each of them](connectors.md#change-the-encryption-key) has the
   new key too.
5. Remove `CONNECTOR_SECRETS_PREVIOUS_KEY` and restart.

Keep the old key for as long as you keep a database backup made with it. After restoring such a
backup, set the old key as `CONNECTOR_SECRETS_PREVIOUS_KEY` again and start from step 1.

A key the server can no longer open is marked in Settings. Replace it there.
