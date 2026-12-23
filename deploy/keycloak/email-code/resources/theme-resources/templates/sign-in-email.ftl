<#import "template.ftl" as layout>
<#import "field.ftl" as field>
<#import "buttons.ftl" as buttons>
<#import "social-providers.ftl" as identityProviders>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('email'); section>
<#if section = "header">
  ${msg("loginAccountTitle")}
<#elseif section = "form">
  <form id="lms-email-code" class="${properties.kcFormClass!}" action="${url.loginAction}" method="post" novalidate="novalidate">
    <@field.input name="email" label=msg("emailCodeAsk") autocomplete="email" autofocus=true />
    <@buttons.actionGroup>
      <@buttons.button name="sendCode" id="lms-send-code" label="emailCodeSend" />
    </@buttons.actionGroup>
  </form>
  <form id="lms-code-password" action="${url.loginAction}" method="post">
    <@buttons.button name="usePassword" id="lms-use-password" label="emailCodeUsePassword" type="link" />
  </form>
<#elseif section = "socialProviders">
  <#if social.providers?? && social.providers?has_content>
    <@identityProviders.show social=social />
  </#if>
</#if>
</@layout.registrationLayout>
