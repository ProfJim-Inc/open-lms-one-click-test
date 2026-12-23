# Keycloak for one-click platforms: production mode behind the platform's TLS proxy,
# with its database taken from DATABASE_URL and the lms realm imported on first start.
FROM quay.io/keycloak/keycloak:26.8.4 AS keycloak

# Sign-in with an emailed code. It does nothing until LMS_EMAIL_CODE=true (docs/deploy.md).
FROM eclipse-temurin:21-jdk AS email-code
COPY --from=keycloak /opt/keycloak/lib /keycloak/lib
COPY deploy/keycloak/email-code /email-code
RUN bash /email-code/build.sh /keycloak /lms-email-code.jar

FROM keycloak
COPY --from=email-code /lms-email-code.jar /opt/keycloak/providers/
COPY --chmod=755 deploy/docker/keycloak-start.sh deploy/keycloak/apply-session-length.sh deploy/keycloak/apply-sign-in-words.sh /opt/keycloak/bin/
COPY --chmod=755 deploy/keycloak/create-first-admin.sh deploy/keycloak/create-invite-client.sh deploy/keycloak/first-admin-at-start.sh /opt/keycloak/bin/
COPY --chmod=755 deploy/keycloak/apply-password-reset.sh deploy/keycloak/password-reset-flow.sh deploy/keycloak/password-reset-mail.sh /opt/keycloak/bin/
COPY deploy/keycloak/themes /opt/keycloak/themes
COPY deploy/keycloak/lms-realm.json /opt/keycloak/data/import/lms-realm.json
ENV KC_HTTP_ENABLED=true \
    KC_PROXY_HEADERS=xforwarded \
    KC_HOSTNAME_STRICT=false \
    KC_HEALTH_ENABLED=true
EXPOSE 8080
ENTRYPOINT ["/opt/keycloak/bin/keycloak-start.sh"]
