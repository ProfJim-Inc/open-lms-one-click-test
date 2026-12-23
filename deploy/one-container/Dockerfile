# Trial only. Build from the repository root.
FROM node:26-slim AS build
RUN npm install -g pnpm@10.28.1 \
 && cp -L /usr/lib/*/libatomic.so.1 /tmp/libatomic.so.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --prefer-offline \
 && pnpm turbo run build --filter=@open-lms/api... --filter=@open-lms/web... \
 && pnpm deploy --filter=@open-lms/api --prod --legacy /out

FROM quay.io/keycloak/keycloak:26.8.4 AS keycloak
# Sign-in with an emailed code, as in deploy/docker/keycloak.Dockerfile.
FROM eclipse-temurin:21-jdk AS email-code
COPY --from=keycloak /opt/keycloak/lib /keycloak/lib
COPY deploy/keycloak/email-code /email-code
RUN bash /email-code/build.sh /keycloak /lms-email-code.jar

FROM keycloak AS auth
COPY --from=email-code /lms-email-code.jar /opt/keycloak/providers/
# Build once so a new user ID never needs to write to the installation.
ENV KC_DB=postgres KC_FEATURES_DISABLED=admin KC_HTTP_RELATIVE_PATH=/auth KC_CACHE=local
# Keycloak refuses to start when a provider's time differs from this build. Some builders change
# file times, so both stages set the same one.
USER 0
RUN touch -d @946684800 /opt/keycloak/providers/lms-email-code.jar \
 && /opt/keycloak/bin/kc.sh build \
 && chmod -R a+rX,go-w /opt/keycloak

FROM chrislusf/seaweedfs:4.59 AS files
FROM caddy:2.11.9 AS proxy
FROM eclipse-temurin:21-jre-noble
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /tmp/libatomic.so.1 /usr/lib/libatomic.so.1
COPY --from=files /usr/bin/weed /usr/bin/weed
COPY --from=proxy /usr/bin/caddy /usr/bin/caddy
COPY --from=auth --chown=0:0 /opt/keycloak /opt/keycloak
COPY deploy/docker/keycloak-start.sh deploy/keycloak/apply-session-length.sh deploy/keycloak/apply-sign-in-words.sh /opt/keycloak/bin/
COPY deploy/keycloak/create-first-admin.sh deploy/keycloak/create-invite-client.sh /opt/keycloak/bin/
COPY deploy/keycloak/first-admin-at-start.sh /opt/keycloak/bin/
COPY deploy/keycloak/apply-password-reset.sh deploy/keycloak/password-reset-flow.sh deploy/keycloak/password-reset-mail.sh /opt/keycloak/bin/
COPY deploy/keycloak/themes /opt/keycloak/themes
COPY deploy/keycloak/lms-realm.json /opt/keycloak/data/import/lms-realm.json

WORKDIR /app
COPY --from=build /out ./api
COPY --from=build /repo/apps/web/.next/standalone ./web
COPY --from=build /repo/apps/web/.next/static ./web/apps/web/.next/static
COPY --from=build /repo/apps/web/public ./web/apps/web/public
COPY deploy/one-container/start.mjs deploy/one-container/Caddyfile ./
COPY deploy/docker/seaweedfs-start.sh ./
# Not COPY --chmod: DigitalOcean's builder ignores it, and the scripts could not start.
RUN chmod 755 /app/*.sh /opt/keycloak/bin/*.sh \
 && touch -d @946684800 /opt/keycloak/providers/lms-email-code.jar
# Only storage and the two caches need to accept writes from an arbitrary user.
RUN mkdir -p /data /opt/keycloak/data/tmp /app/web/apps/web/.next/cache \
 && chmod 1777 /data /opt/keycloak/data/tmp /app/web/apps/web/.next/cache
USER 10001:10001
RUN node --version && caddy version && weed version && java -version
EXPOSE 8080
ENTRYPOINT []
CMD ["node", "/app/start.mjs"]
