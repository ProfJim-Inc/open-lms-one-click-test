package openlms.signin;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.jboss.logging.Logger;
import org.keycloak.email.EmailException;
import org.keycloak.email.EmailTemplateProvider;
import org.keycloak.executors.ExecutorsProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.models.utils.KeycloakModelUtils;

/** The mail with the code. */
final class CodeMail {
  private static final Logger LOG = Logger.getLogger(CodeMail.class);

  private CodeMail() {}

  static boolean canSend(RealmModel realm) {
    Map<String, String> server = realm.getSmtpConfig();
    return server != null && server.get("host") != null && !server.get("host").isBlank();
  }

  /** Sends it after the page has gone out: waiting here would show that the address has an account. */
  static void sendLater(KeycloakSession session, RealmModel realm, UserModel person, String code) {
    KeycloakSessionFactory factory = session.getKeycloakSessionFactory();
    String realmId = realm.getId();
    String personId = person.getId();
    session
        .getProvider(ExecutorsProvider.class)
        .getExecutor("lms-email-code")
        .execute(() -> {
          try {
            KeycloakModelUtils.runJobInTransaction(factory, own -> send(own, realmId, personId, code));
          } catch (RuntimeException problem) {
            // Never the address or the code.
            LOG.errorf(problem, "The sign-in code for user %s was not sent", personId);
          }
        });
  }

  private static void send(KeycloakSession session, String realmId, String personId, String code) {
    RealmModel realm = session.realms().getRealm(realmId);
    session.getContext().setRealm(realm);
    UserModel person = session.users().getUserById(realm, personId);
    if (person == null) {
      return;
    }
    try {
      session
          .getProvider(EmailTemplateProvider.class)
          .setRealm(realm)
          .setUser(person)
          .send(
              "emailCodeSubject",
              List.of(code),
              "sign-in-code-mail.ftl",
              new HashMap<>(Map.of("code", code, "minutes", SentCode.MINUTES)));
    } catch (EmailException problem) {
      throw new IllegalStateException("The mail server did not take the mail", problem);
    }
  }
}
