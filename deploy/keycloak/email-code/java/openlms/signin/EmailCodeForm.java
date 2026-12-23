package openlms.signin;

import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import org.keycloak.Config;
import org.keycloak.authentication.AuthenticationFlowContext;
import org.keycloak.authentication.AuthenticationFlowError;
import org.keycloak.authentication.authenticators.browser.UsernamePasswordForm;
import org.keycloak.authentication.authenticators.util.AuthenticatorUtils;
import org.keycloak.events.Details;
import org.keycloak.events.Errors;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.models.RoleModel;
import org.keycloak.models.UserModel;
import org.keycloak.models.credential.OTPCredentialModel;
import org.keycloak.models.credential.PasswordCredentialModel;
import org.keycloak.models.utils.FormMessage;
import org.keycloak.protocol.oidc.OIDCLoginProtocol;
import org.keycloak.sessions.AuthenticationSessionModel;

/**
 * Signs a person in with a code from their email, or with their password when they ask for that.
 *
 * <p>The pages never say whether an address has an account: they look the same, and the mail goes
 * out in the background, so the time they take says nothing either.
 */
final class EmailCodeForm extends UsernamePasswordForm {
  private static final String BY_PASSWORD = "lms.email-code.by-password";
  private static final String ADMIN_ROLE = "lms-admin";
  private static final int LONGEST_ADDRESS = 254;

  EmailCodeForm(KeycloakSession session) {
    super(session);
  }

  @Override
  public void authenticate(AuthenticationFlowContext context) {
    if (!byCode(context)) {
      super.authenticate(context);
      return;
    }
    SentCode sent = SentCode.in(context.getAuthenticationSession());
    if (sent != null) {
      // A reload of the page. It must not send another mail.
      context.challenge(codePage(context, sent.address()));
      return;
    }
    String hint = context.getAuthenticationSession().getClientNote(OIDCLoginProtocol.LOGIN_HINT_PARAM);
    if (isAddress(hint)) {
      send(context, hint.trim());
    } else {
      context.challenge(emailPage(context, null));
    }
  }

  @Override
  public void action(AuthenticationFlowContext context) {
    if (!byCode(context)) {
      super.action(context);
      return;
    }
    MultivaluedMap<String, String> form = context.getHttpRequest().getDecodedFormParameters();
    AuthenticationSessionModel attempt = context.getAuthenticationSession();
    SentCode sent = SentCode.in(attempt);
    if (form.containsKey("usePassword")) {
      attempt.setAuthNote(BY_PASSWORD, "true");
      super.authenticate(context);
    } else if (form.containsKey("changeEmail")) {
      SentCode.forget(attempt);
      context.challenge(emailPage(context, null));
    } else if (form.containsKey("email")) {
      String address = form.getFirst("email");
      if (isAddress(address)) {
        send(context, address.trim());
      } else {
        context.challenge(emailPage(context, "emailCodeInvalidEmail"));
      }
    } else if (sent == null) {
      context.challenge(emailPage(context, null));
    } else if (form.containsKey("resend")) {
      send(context, sent.address());
    } else {
      check(context, sent, form.getFirst("code"));
    }
  }

  /**
   * A person who is known already, and only proves it again, uses the password page. So do
   * Keycloak's own administrators: their realm has no second step.
   */
  private static boolean byCode(AuthenticationFlowContext context) {
    return !Config.getAdminRealm().equals(context.getRealm().getName())
        && context.getUser() == null
        && context.getAuthenticationSession().getAuthNote(BY_PASSWORD) == null
        && CodeMail.canSend(context.getRealm());
  }

  private static boolean isAddress(String text) {
    return text != null
        && text.length() <= LONGEST_ADDRESS
        && text.trim().matches("[^\\s@<>\"]+@[^\\s@<>\"]+");
  }

  private void send(AuthenticationFlowContext context, String address) {
    UserModel person = find(context, address);
    Limits limits = new Limits(context.getSession(), context.getRealm());
    if (!limits.maySend(person == null ? address.toLowerCase() : person.getId())) {
      boolean waiting = SentCode.in(context.getAuthenticationSession()) != null;
      context.challenge(
          waiting
              ? codeForm(context, address).setError("emailCodeTooMany").createForm("sign-in-code.ftl")
              : emailPage(context, "emailCodeTooMany"));
      return;
    }
    boolean again = SentCode.in(context.getAuthenticationSession()) != null;
    String code = SentCode.make(context.getAuthenticationSession(), address, person);
    if (mayUseCode(context, person)) {
      CodeMail.sendLater(context.getSession(), context.getRealm(), person, code);
    }
    LoginFormsProvider page = codeForm(context, address);
    if (again) {
      page.setSuccess("emailCodeSentAgain");
    }
    context.challenge(page.createForm("sign-in-code.ftl"));
  }

  private void check(AuthenticationFlowContext context, SentCode sent, String typed) {
    UserModel person = sent.personId() == null
        ? null
        : context.getSession().users().getUserById(context.getRealm(), sent.personId());
    if (!SentCode.isCode(typed)) {
      // A slip, not a guess, so it costs no try.
      context.challenge(codeForm(context, sent.address())
          .addError(new FormMessage("code", "emailCodeSixDigits"))
          .createForm("sign-in-code.ftl"));
      return;
    }
    if (sent.isOver()) {
      refuse(context, sent, null, "emailCodeExpired");
      return;
    }
    if (!new Limits(context.getSession(), context.getRealm()).mayTry(sent.id())) {
      refuse(context, sent, null, "emailCodeTooManyTries");
      return;
    }
    // The address is compared again: it can have been given to someone else in the meantime.
    boolean right = sent.matches(typed)
        && mayUseCode(context, person)
        && sent.address().equalsIgnoreCase(person.getEmail());
    if (!right) {
      refuse(context, sent, person, "emailCodeWrong");
      return;
    }
    SentCode.forget(context.getAuthenticationSession());
    context.setUser(person);
    // The code came from this address, which is all that Keycloak's own check asks.
    person.setEmailVerified(true);
    context.getEvent().user(person).detail(Details.USERNAME, person.getUsername());
    context.success();
  }

  private void refuse(AuthenticationFlowContext context, SentCode sent, UserModel person, String message) {
    context.getEvent().detail(Details.USERNAME, sent.address());
    if (person == null) {
      context.getEvent().error(Errors.INVALID_USER_CREDENTIALS);
    } else {
      context.getEvent().user(person).error(Errors.INVALID_USER_CREDENTIALS);
      // Keycloak counts a wrong code for this person like a wrong password.
      context.getAuthenticationSession().setAuthNote(ATTEMPTED_USERNAME, person.getUsername());
    }
    context.failureChallenge(
        AuthenticationFlowError.INVALID_CREDENTIALS,
        codeForm(context, sent.address())
            .addError(new FormMessage("code", message))
            .createForm("sign-in-code.ftl"));
  }

  private static UserModel find(AuthenticationFlowContext context, String address) {
    return context.getRealm().isLoginWithEmailAllowed()
        ? context.getSession().users().getUserByEmail(context.getRealm(), address)
        : null;
  }

  /**
   * Only for an account with a password here. One that a school, a company or Google signs in is
   * theirs to close, and an invited person may be one of those before their first sign-in.
   *
   * <p>An admin also needs their one-time code set up already. Keycloak would else let whoever reads
   * the mailbox set it up, which "Forgot password?" refuses too.
   */
  private static boolean mayUseCode(AuthenticationFlowContext context, UserModel person) {
    if (person == null || !person.isEnabled() || person.getFederationLink() != null) {
      return false;
    }
    if (person.getFirstAttribute("LDAP_ID") != null
        || AuthenticatorUtils.getDisabledByBruteForceEventError(context, person) != null) {
      return false;
    }
    return person.credentialManager().isConfiguredFor(PasswordCredentialModel.TYPE)
        && !isAdminWithoutSecondStep(context.getRealm(), person);
  }

  private static boolean isAdminWithoutSecondStep(RealmModel realm, UserModel person) {
    RoleModel admin = realm.getRole(ADMIN_ROLE);
    return admin != null
        && person.hasRole(admin)
        && !person.credentialManager().isConfiguredFor(OTPCredentialModel.TYPE);
  }

  private static Response emailPage(AuthenticationFlowContext context, String problem) {
    LoginFormsProvider form = context.form();
    if (problem != null) {
      form.addError(new FormMessage("email", problem));
    }
    return form.createForm("sign-in-email.ftl");
  }

  private static LoginFormsProvider codeForm(AuthenticationFlowContext context, String address) {
    return context.form().setAttribute("emailCodeAddress", address);
  }

  private static Response codePage(AuthenticationFlowContext context, String address) {
    return codeForm(context, address).createForm("sign-in-code.ftl");
  }
}
