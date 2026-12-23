<#import "template.ftl" as layout>
<#import "field.ftl" as field>
<#import "buttons.ftl" as buttons>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('code'); section>
<#if section = "header">
  ${msg("emailCodeTitle")}
<#elseif section = "form">
  <p id="lms-code-sent">${msg("emailCodeSentTo", emailCodeAddress)}</p>
  <form id="lms-code-form" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post" novalidate="novalidate">
    <@field.input name="code" label=msg("emailCodeLabel") autocomplete="one-time-code" autofocus=true />
    <@buttons.actionGroup>
      <@buttons.button name="login" id="kc-login" label="doLogIn" />
    </@buttons.actionGroup>
  </form>
  <form id="lms-code-more" action="${url.loginAction}" method="post">
    <@buttons.button name="resend" id="lms-resend" label="emailCodeResend" type="link" fullWidth=false />
    <@buttons.button name="changeEmail" id="lms-change-email" label="emailCodeChange" type="link" fullWidth=false />
    <@buttons.button name="usePassword" id="lms-use-password" label="emailCodeUsePassword" type="link" fullWidth=false />
  </form>
  <p id="lms-code-nothing">${msg("emailCodeNothing")}</p>
</#if>
</@layout.registrationLayout>
