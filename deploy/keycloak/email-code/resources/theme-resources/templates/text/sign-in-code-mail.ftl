<#ftl output_format="plainText">
${msg("emailCodeGreeting")}

${msg("emailCodeIntro")} ${realmName}: ${code}

${msg("emailCodeFor", user.email)}
${msg("emailCodeExpires", minutes)}

${msg("emailCodeIgnore")}
${msg("emailCodeAutomated")}
