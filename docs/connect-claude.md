# Connect a Claude workspace to Open LMS

Use this guide for Claude's remote web connector. Each learner signs in separately.
Claude can receive account details, skill gaps, course information and progress.
Only proceed where the organisation permits that sharing.

## Installation administrator

1. Follow [Connector setup](architecture/mcp-server.md#connector-setup) through step 4.
   Confirm the callback below against [Anthropic's custom connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).
2. Register the public client in the installation's Keycloak realm.

   ```sh
   node scripts/register-mcp-client.mjs --client lms-claude --redirect https://claude.ai/api/mcp/auth_callback
   ```

3. Confirm that the only allowed redirect matches the command exactly. Check that the
   authorization code flow requires PKCE with S256 and learner consent. The default
   `mcp:read` scope must put the LMS MCP URL in the token audience. Finish steps 5 and 6 of
   connector setup before adding the connector in Claude.

## Claude workspace owner

1. In **Organization settings → Connectors**, use **Add → Custom → Web**.
2. Enter the full HTTPS URL from the LMS connection response, including `/mcp`.
   Continue and confirm the display name learners will see.
3. If the installation [gives out client IDs](deploy.md#ai-assistants-mcp), leave the client
   settings as they are. Otherwise select **OAuth**, then **Your own OAuth client**. Enter `lms-claude` and leave the
   secret blank. Keep individual sign-in enabled. Do not supply a shared credential.
4. Add the connector and tell learners its name. For role requirements and current controls,
   see [Anthropic's workspace instructions](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## Learner

Find the connector on Claude's **Connectors** page and select **Connect**. Check the
sign-in domain, sign in with your LMS account and review the requested read access before
granting consent. In a new conversation, ask “Which courses am I enrolled in?”
Select a course from the result and ask “What progress have I made in this course?”

## Manual checks in Claude

These checks still require a real workspace. Use two test learners with different enrolments.

- [ ] Check the callback and consent screen. Decline once and confirm the connection fails.
- [ ] Reconnect and confirm the five [learner tools](architecture/mcp-server.md#tools)
      are available. Compare each learner's answers with their LMS records.
- [ ] Confirm a learner cannot read a course assigned only to the other learner.
- [ ] Check reconnect behaviour after expiry. Disconnect and confirm a new conversation
      cannot fetch fresh LMS data without authorisation.
