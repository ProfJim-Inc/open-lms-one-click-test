package openlms.signin;

import org.keycloak.authentication.Authenticator;
import org.keycloak.authentication.authenticators.browser.UsernamePasswordFormFactory;
import org.keycloak.models.KeycloakSession;

/**
 * Takes the place of Keycloak's own password step, under the same name. The sign-in flow of a realm
 * stays as it is, and so do the steps after it, such as an admin's one-time code. Without
 * LMS_EMAIL_CODE=true, or without this file, people get the password page as before.
 */
public final class EmailCodeFormFactory extends UsernamePasswordFormFactory {
  private final boolean on = "true".equalsIgnoreCase(text(System.getenv("LMS_EMAIL_CODE")));

  private static String text(String value) {
    return value == null ? "" : value.trim();
  }

  @Override
  public Authenticator create(KeycloakSession session) {
    return on ? new EmailCodeForm(session) : super.create(session);
  }

  /** Above Keycloak's own, which has 0. */
  @Override
  public int order() {
    return 10;
  }
}
