# Connectors

A connector lets the LMS read a little from a company system, so a coach can later talk about the
learner's real work. Connectors are off by default, only ever read, and keep three things about each
record: its title, its link, and who may read it. They never keep its content.

An admin picks which connectors are offered. Each learner then connects their own account, and what
is read from it is shown to that learner only.

| Provider         | What is read                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------- |
| Google Drive     | Names of up to 300 files they opened in the last 90 days                                 |
| OneDrive         | Names of up to 300 files that changed in the last 90 days                                |
| Notion           | Names of up to 300 pages they picked for the LMS, latest edited first                    |
| Google Calendar  | Names of their meetings from two weeks back to two weeks ahead                           |
| Outlook Calendar | The same as Google Calendar                                                              |
| Jira             | Names of up to 300 issues per site that they have, made or watch, from the last 90 days  |
| Linear           | Names of up to 300 issues assigned to them, from the last 90 days                        |
| GitHub           | Names of up to 150 issues and 150 pull requests they take part in, from the last 90 days |
| Salesforce       | Names of up to 300 accounts and opportunities they viewed in the last 90 days            |
| HubSpot          | Names of up to 150 deals and 150 companies they own, latest changed first                |

The LMS calls each provider that is set up over the internet, and nobody else. Leave connectors off
on an install that must not reach outside its network.

## Turn connectors on

1. Make a key that encrypts the sign-ins in the database: `openssl rand -base64 32`. If you already
   set one for [AI providers](ai-provider.md), keep it: both use the same key.
2. Set `CONNECTORS_ENABLED=true` and `CONNECTOR_SECRETS_KEY` to that value, or
   `CONNECTOR_SECRETS_KEY_FILE` to a file that holds it. With Helm, put the key in the API Secret.
   With Compose, a file also has to be mounted into the `api` container.
3. Restart the API. `/ready` shows `connectors: false` when the key cannot be used, and the log
   names the setting to fix.

Keep a copy of this key apart from the database backup. Without it, a restored database holds
sign-ins nobody can open, and each account has to be connected again.

To stop using connectors, disconnect each one first, then set `CONNECTORS_ENABLED=false`. Turning
them off alone stops every read, but the sign-ins and records stay in the database, and the routes
that delete them are gone.

## Offer a connector

Someone sets up the company's own app at each provider once. The LMS project has no shared app, so
sign-ins and tokens never pass through it. First set `CONNECTOR_RETURN_URL` to the return page of
the web app, such as `https://lms.example.com/connections/return`, and restart the API. Then make
the app at the provider, and add it as an admin of the LMS, in the admin area under
**Settings > Connectors**: choose **Add a source**, then the provider, and enter the client ID and
the client secret. The page shows the return address to enter at the provider.

Learners see only the connectors that were added there, and the API refuses every other one.
Removing one, from the menu in its row, disconnects everyone who used it and deletes their tokens
and what was read, along with the client ID and secret. Adding it again brings none of that back, so
people connect again. When another admin changed one since the page was opened, nothing is saved and
the page says so.

### Google Drive (`google_drive`)

1. In a Google Cloud project of the company, turn on the Google Drive API. On the consent screen,
   choose **Internal** if everyone has an account in the company's Google Workspace. Otherwise the
   app needs Google's verification and a security assessment, because the scope below is one Google
   calls restricted. Until then at most 100 people can use it, and while the app is in **Testing**
   each of them has to connect again after 7 days. For most companies only **Internal** works.
2. Add the scope `https://www.googleapis.com/auth/drive.metadata.readonly`. With it, Google does not
   hand over what is in a file.
3. Make an OAuth client of the type **Web application**, with the return address as its authorized
   redirect URI.

### OneDrive (`onedrive`)

1. In Microsoft Entra, register an app for accounts in **any organizational directory**. The LMS
   uses Microsoft's shared sign-in address, which refuses an app for a single directory.
2. Add the return address as a redirect URI of the type **Web**, and make a client secret. It
   expires, so note the date: people cannot be read after it until a new one is saved.
3. Add the delegated Microsoft Graph permissions `Files.Read` and `offline_access`.

The LMS goes through the names in the drive to find the files that changed lately, up to 100,000
items. A larger drive cannot be read: its connection shows as failed, because half a read could show
files that were deleted since.

Microsoft has no permission for names alone. `Files.Read` would let the LMS open the person's own
files, but it only ever asks for the list.

### Notion (`notion`)

1. In Notion, make a connection of the OAuth kind for the company's workspace, with the return
   address as its redirect URI. It does not need Notion's marketplace review.
2. Of its capabilities, leave only **Read content** on.

Each person picks the pages the LMS may see when they sign in. Names of other pages are never read.

### Google Calendar (`google_calendar`)

The app made for Google Drive can serve this too: turn on the Google Calendar API in the same
project, and add the scope `https://www.googleapis.com/auth/calendar.events.readonly`. Save the
client ID and secret once more for Google Calendar.

### Outlook Calendar (`outlook_calendar`)

The app made for OneDrive can serve this too: add the delegated Microsoft Graph permission
`Calendars.ReadBasic`, which leaves out the text and the attachments of a meeting. Save the client
ID and secret once more for Outlook Calendar.

In both calendars, private, cancelled and declined meetings are left out.

### Jira (`jira`)

1. In the Atlassian developer console, make an OAuth 2.0 app with the return address as its callback
   URL.
2. Add the Jira API with the scope `read:jira-work` and no other.
3. Under **Distribution**, turn on sharing. Until then only the person who made the app can use it.

Someone who can use several Jira sites gets the issues of all of them.

### Linear (`linear`)

In the settings of the company's Linear workspace, make an OAuth application with the return address
as its callback URL. The LMS asks for the scope `read` only.

### GitHub (`github`)

1. In the company's GitHub organization, make a **GitHub App**, not an OAuth app: an OAuth app has
   no way to only read private repositories.
2. Give it the return address as its callback URL, keep **Expire user authorization tokens** on, and
   turn its webhook off.
3. Give it the repository permissions **Issues** and **Pull requests**, both read-only.
4. Install it for the repositories people work in. Nothing is read from any other.

### Salesforce (`salesforce`)

1. In Salesforce, make an external client app (or a connected app) with OAuth turned on and the
   return address as its callback URL.
2. Give it the scopes `api` and `refresh_token`, and require PKCE.

Salesforce has no read-only scope: `api` allows whatever the person may do there. The LMS calls one
read and nothing else. To have Salesforce enforce that too, use a permission set that only reads.
Sandboxes are not supported, because they sign in at another address.

### HubSpot (`hubspot`)

1. In the company's own HubSpot account, make an app with OAuth, for that account only (`private`
   distribution), and with **user-level access** (`isUserLevel: true`). Then HubSpot itself limits
   each sign-in to what that person may see.
2. Give it the return address, and these required scopes and no others:
   `crm.objects.companies.read`, `crm.objects.deals.read`, `crm.objects.owners.read`.
3. People need the HubSpot permission **Marketplace Access** to connect. Without it, HubSpot shows
   them an error page.

The LMS asks for the records the person owns and for nothing else, so someone who owns none has an
empty list. HubSpot's docs do not mention PKCE; the state and the client secret still protect the
sign-in.

### What happens then

People then connect and disconnect on their own, under **Settings** in the learner menu. The audit
log shows an admin who did and when, but no route shows them what anyone's account holds. Removing
the app disconnects everyone; delete the app at the provider too.

The sign-in uses a one-time state and PKCE. It works for ten minutes, once, and only for the person
who started it. Disconnecting deletes the token and the titles here, and asks the provider to forget
the token where it can. It does not do that at OneDrive, Outlook, Notion, Jira and GitHub, so there
people can also remove the app in their own account settings. The same is done within a minute for
someone who is deactivated or removed; if they come back, they connect again.

To move to another account at a provider, disconnect first. Connecting over the old one replaces it
here, but the first account keeps the app in its own list of connected apps.

## Routes

They exist only while connectors are on. The `/admin` ones need `context.manage` (the admin and IT
admin roles). The `/me` ones need no role and act on the caller's own account only.

| Route                                    | What it does                                                  |
| ---------------------------------------- | ------------------------------------------------------------- |
| `GET /admin/connector-apps`              | The apps people sign in through, and how many people use each |
| `PUT /admin/connector-apps/:provider`    | Saves or replaces the company's app                           |
| `DELETE /admin/connector-apps/:provider` | Removes the app and everyone's connection through it          |
| `GET /me/connectors`                     | What the caller can connect, and its status                   |
| `POST /me/connectors/:provider/sign-in`  | The address to send the browser to                            |
| `POST /me/connectors/finish`             | Finishes a sign-in with the `state` and `code` that came back |
| `DELETE /me/connectors/:provider`        | Disconnects the caller's own account                          |
| `POST /me/connectors/:provider/sync`     | Asks for a new read of it now                                 |

| Status               | Meaning                                                                        |
| -------------------- | ------------------------------------------------------------------------------ |
| `not_connected`      | No account is connected                                                        |
| `syncing`            | Connected; the first read has not finished                                     |
| `connected`          | The last read finished                                                         |
| `failed`             | The last read failed. It is tried again within the hour                        |
| `needs_reconnecting` | The sign-in is refused, lacks a permission, or cannot be opened. Connect again |

Connecting and disconnecting are in the audit log. No token or client secret is ever shown, logged
or returned.

## What keeps the data right

- A read replaces the stored records only once it is complete. A failed read deletes nothing.
- Records are not shown when the last complete read is over 24 hours old, or when the provider
  refuses the sign-in, because who may read them could have changed.
- Several API servers can run at once: one of them takes each connection, and a read that was
  overtaken by a disconnect or a new sign-in cannot save.

## Change the encryption key

1. Set `CONNECTOR_SECRETS_PREVIOUS_KEY` to the old key and `CONNECTOR_SECRETS_KEY` to a new one, and
   restart every API server.
2. Each connection is encrypted with the new key at its next read, within the hour. One that needs
   reconnecting is not read, so connect it again. While only some servers have the new key, one can
   show as needing it for a while; it recovers by itself within the hour.
3. The secret of a provider's app is encrypted with the new key only when it is used: when someone
   connects an account, or when an account connected through it is read. **An app that nobody used
   since step 1 still needs the old key.** Before you remove that key, start connecting an account
   at each such provider, or save its app again.
4. The same key encrypts AI provider keys. If you saved one, also follow
   [the steps for those](ai-provider.md#change-the-install-key).
5. Remove `CONNECTOR_SECRETS_PREVIOUS_KEY`. Nobody can connect through an app that was missed until
   its secret is saved again.

## Add a provider

The calls to providers people sign in to come from [Corsair](https://github.com/corsairdev/corsair),
an open-source catalog (Apache-2.0) with a package for each of its many providers. The LMS uses its
read endpoints and sign-in addresses only. Sign-in, encryption, storage and who sees what stay in
the LMS, and Corsair's database, hosted service and tunnel are not used.

1. Add the provider's `@corsair-dev/<name>` package to `packages/connectors`, at an exact version.
   Check the name: look-alike packages exist.
2. Describe it with `catalogProvider`, as `linear.ts` does: the narrowest scopes that work (the
   package's own ones can write), the endpoint to read, and how an answer becomes a title and link.
   An endpoint that the package does not mark as a read is refused.
3. Add it to the list in `apps/api/src/modules/connectors/settings.ts`, and to this page.

For a provider that is not in the catalog, or whose package cannot do it, write a `PersonalProvider`
by hand, as `hubspot.ts` does. `records()` must throw when it cannot read everything. It names no
readers: the LMS gives its records to the person who connected.
