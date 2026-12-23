# Connect a ChatGPT workspace to Open LMS

Use a private workspace connection for this installation. Each learner signs in separately.
ChatGPT can receive account details, skill gaps, course information and progress.
Only proceed where the organisation permits that sharing.

## Installation and workspace administrators

1. Follow [Connector setup](architecture/mcp-server.md#connector-setup) through step 4.
   Arrange for the API and discovery URLs to be reachable before testing the connection.
   Check [OpenAI's workspace permissions](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).
2. In ChatGPT on the web, open **Plugins**, select **+** and choose **Add custom MCP server**.
   Give it a recognisable name and enter the installation's full HTTPS MCP URL including
   `/mcp`. Choose OAuth with a predefined public client, ID `lms-chatgpt`, without a client
   secret. If this option is unavailable, check workspace policy before continuing.
3. Copy the **exact production redirect URI** from this connection's management page.
   Depending on issuer identification, ChatGPT may show
   `https://chatgpt.com/connector_platform_oauth_redirect` or a connection-specific URI
   under `https://chatgpt.com/connector/oauth/`. Verify the host and use the complete
   displayed value. Never guess an ID or register a wildcard.
   See [OpenAI's OAuth callback rules](https://developers.openai.com/plugins/build/auth).
4. Set `CHATGPT_REDIRECT_URI` to that value in the trusted admin shell. Register the client
   in the installation's Keycloak realm.

   ```sh
   node scripts/register-mcp-client.mjs --client lms-chatgpt --redirect "$CHATGPT_REDIRECT_URI"
   ```

5. Confirm the exact redirect, authorization code flow, PKCE with S256 and learner consent.
   The default `mcp:read` scope must put the LMS MCP URL in the token audience.
   Finish steps 5 and 6 of connector setup. Review the risk warning and create the plugin.
6. Review the five [learner tools](architecture/mcp-server.md#tools) before allowing
   workspace access. Test privately first. Follow [OpenAI's connection and testing steps](https://developers.openai.com/plugins/deploy/connect-chatgpt)
   for the current workflow.

## Learner

Select the workspace plugin in ChatGPT. When prompted, check the sign-in domain, sign in
with your LMS account and review the requested read access before granting consent.
Ask “Which courses am I enrolled in?” Mention the plugin again when requesting fresh data,
for example “How far through my onboarding course am I?”

## Manual checks in ChatGPT

These checks still require a real workspace. Use two test learners with different enrolments.

- [ ] Verify that the current workspace supports the public client and displays the callback.
      Confirm an exact redirect match. Declining consent must leave the learner disconnected.
- [ ] Check tool discovery and compare the course list and progress with each learner's LMS.
- [ ] Confirm a learner cannot read a course assigned only to the other learner.
- [ ] Check what happens after token expiry. If renewal is unavailable, sign in again.
      Disconnect and verify a new chat cannot retrieve fresh LMS data without authorisation.
