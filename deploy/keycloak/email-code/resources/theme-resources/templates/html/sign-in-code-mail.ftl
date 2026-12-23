<#-- The look of password-reset.ftl. -->
<#assign primary = "#10515A">
<#assign ink = "#1A1D1C">
<#assign muted = "#5B605E">
<#assign font = "font-family:Inter, Arial, Helvetica, sans-serif;">
<#assign wrap = "overflow-wrap:anywhere;word-break:break-word;">
<#assign body = "${font}font-size:18px;line-height:28px;color:${ink};${wrap}">
<#assign helper = "${font}font-size:14px;line-height:22px;">
<#assign footer = "${font}font-size:13px;line-height:20px;color:${muted};${wrap}">
<!doctype html>
<html lang="${locale.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${realmName}</title>
<style>
body{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}
@media (max-width:600px){.pad{padding:30px 20px!important}}
@media (prefers-color-scheme:dark){
.page{background:#1A1D1C!important}
.ink{color:#FDFBF7!important}
.muted{color:#C9C2B2!important}
.accent{color:#648E94!important}
.hairline{border-top-color:#3D4644!important}
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#FFFFFF">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${msg("emailCodePreheader")}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px"><tr>
<td class="pad" align="left" style="padding:60px 40px 40px;text-align:left">
<p class="ink" style="${body}margin:0 0 32px;font-weight:700">${realmName}</p>
<p class="ink" style="${body}margin:0 0 16px">${msg("emailCodeGreeting")}</p>
<p class="ink" style="${body}margin:0 0 24px">${msg("emailCodeIntro")} <strong class="accent" style="color:${primary}">${realmName}</strong>:</p>
<p class="ink" style="${font}font-size:36px;line-height:44px;font-weight:600;letter-spacing:8px;color:${ink};margin:0 0 32px">${code}</p>
<p class="muted" style="${helper}color:${muted};${wrap}margin:0">${msg("emailCodeFor", user.email)}</p>
<p class="muted" style="${helper}color:${muted};${wrap}margin:0">${msg("emailCodeExpires", minutes)}</p>
<div class="hairline" style="border-top:1px solid #E4DED2;margin:50px 0 30px;font-size:0;line-height:0">&nbsp;</div>
<p class="muted" style="${footer}margin:0">${msg("emailCodeAutomated")}<br>${msg("emailCodeIgnore")}</p>
</td>
</tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>
