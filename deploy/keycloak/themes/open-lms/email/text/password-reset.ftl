<#ftl output_format="plainText">
${msg("passwordResetGreeting")}

${msg("passwordResetMessage")}

${msg("passwordResetButton")}:
${link}

${msg("passwordResetFor", user.email)}
${msg("passwordResetExpires", linkExpirationFormatter(linkExpiration))}

${msg("passwordResetAutomated")} ${msg("passwordResetIgnore")}
