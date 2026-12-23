package openlms.signin;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import org.keycloak.models.UserModel;
import org.keycloak.models.utils.KeycloakModelUtils;
import org.keycloak.sessions.AuthenticationSessionModel;

/**
 * The code this sign-in waits for. It is kept with the sign-in on the server, so it works only in
 * the browser that asked for it, and only its hash is kept.
 */
record SentCode(String id, String address, String personId, String hash, long until) {
  static final int MINUTES = 10;
  private static final SecureRandom RANDOM = new SecureRandom();
  private static final String NOTE = "lms.email-code.";

  static SentCode in(AuthenticationSessionModel attempt) {
    String id = attempt.getAuthNote(NOTE + "id");
    return id == null
        ? null
        : new SentCode(
            id,
            attempt.getAuthNote(NOTE + "address"),
            attempt.getAuthNote(NOTE + "person"),
            attempt.getAuthNote(NOTE + "hash"),
            Long.parseLong(attempt.getAuthNote(NOTE + "until")));
  }

  /** Makes a new code, which ends the one before it. The person is null when nobody has the address. */
  static String make(AuthenticationSessionModel attempt, String address, UserModel person) {
    String id = KeycloakModelUtils.generateId();
    String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
    forget(attempt);
    attempt.setAuthNote(NOTE + "id", id);
    attempt.setAuthNote(NOTE + "address", address);
    if (person != null) {
      attempt.setAuthNote(NOTE + "person", person.getId());
    }
    attempt.setAuthNote(NOTE + "hash", hash(id, code));
    attempt.setAuthNote(NOTE + "until", String.valueOf(now() + MINUTES * 60));
    return code;
  }

  static void forget(AuthenticationSessionModel attempt) {
    for (String part : new String[] {"id", "address", "person", "hash", "until"}) {
      attempt.removeAuthNote(NOTE + part);
    }
  }

  private static long now() {
    return Instant.now().getEpochSecond();
  }

  boolean isOver() {
    return now() >= until;
  }

  /** Spaces are fine: some mail programs show the code as "123 456". */
  private static String digits(String typed) {
    return typed == null ? "" : typed.replaceAll("[\\s-]", "");
  }

  static boolean isCode(String typed) {
    return digits(typed).matches("[0-9]{6}");
  }

  boolean matches(String typed) {
    return MessageDigest.isEqual(
        hash.getBytes(StandardCharsets.UTF_8),
        hash(id, digits(typed)).getBytes(StandardCharsets.UTF_8));
  }

  private static String hash(String id, String code) {
    try {
      byte[] text = (id + ":" + code).getBytes(StandardCharsets.UTF_8);
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }
}
