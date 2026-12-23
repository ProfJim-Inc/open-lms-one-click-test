{{/* Reserve suffix space for component names, including on long Helm releases. */}}
{{- define "open-lms.fullname" -}}
{{- $name := .Release.Name -}}
{{- if ne $name .Chart.Name -}}
  {{- $name = printf "%s-%s" .Chart.Name $name -}}
{{- end -}}
{{/* Helm accepts dotted names, but a Service requires a single DNS label. */}}
{{- if or (gt (len $name) 50) (contains "." $name) -}}
  {{- $name = printf "%s-%s" (replace "." "-" $name | trunc 41 | trimSuffix "-") (sha256sum $name | trunc 8) -}}
{{- end -}}
{{- $name -}}
{{- end -}}

{{/* Selectors contain only stable identifiers. Shared resources omit component. */}}
{{- define "open-lms.selectorLabels" -}}
app.kubernetes.io/name: {{ .root.Chart.Name }}
app.kubernetes.io/instance: {{ .root.Release.Name | quote }}
{{- with .component }}
app.kubernetes.io/component: {{ . | quote }}
{{- end }}
{{- end -}}

{{- define "open-lms.labels" -}}
{{ include "open-lms.selectorLabels" . }}
app.kubernetes.io/managed-by: {{ .root.Release.Service }}
app.kubernetes.io/version: {{ .root.Chart.AppVersion | quote }}
helm.sh/chart: {{ printf "%s-%s" .root.Chart.Name .root.Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end -}}

{{- define "open-lms.serviceAccountName" -}}
{{- default (include "open-lms.fullname" .) .Values.serviceAccount.name -}}
{{- end -}}

{{- define "open-lms.secretName" -}}
{{- default (printf "%s-secrets" (include "open-lms.fullname" .)) .Values.existingSecret -}}
{{- end -}}

{{/* A pre-install hook cannot reference an ordinary chart-managed Secret. */}}
{{- define "open-lms.migrationSecretName" -}}
{{- if .Values.migrations.existingSecret -}}
  {{- .Values.migrations.existingSecret -}}
{{- else if .Values.devSecret.create -}}
  {{- printf "%s-migrate-db" (include "open-lms.fullname" .) -}}
{{- else -}}
  {{- include "open-lms.secretName" . -}}
{{- end -}}
{{- end -}}

{{- define "open-lms.image" -}}
{{- if .image.digest -}}
  {{- printf "%s@%s" .image.repository .image.digest -}}
{{- else -}}
  {{- printf "%s:%s" .image.repository (default .root.Chart.AppVersion .image.tag) -}}
{{- end -}}
{{- end -}}

{{/* These settings also apply to the migration pod. Both images use USER node. */}}
{{- define "open-lms.podSettings" -}}
automountServiceAccountToken: false
enableServiceLinks: false
{{- with .Values.imagePullSecrets }}
imagePullSecrets:
  {{- toYaml . | nindent 2 }}
{{- end }}
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  runAsGroup: 1000
  fsGroup: 1000
  seccompProfile:
    type: RuntimeDefault
{{- end -}}

{{- define "open-lms.containerSecurityContext" -}}
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop: ["ALL"]
{{- end -}}

{{/* The public web address: webUrl, else the first web host of the ingress. */}}
{{- define "open-lms.webUrl" -}}
{{- if .Values.webUrl -}}
{{ .Values.webUrl }}
{{- else if and .Values.ingress.enabled .Values.ingress.web.hosts -}}
{{- $first := first .Values.ingress.web.hosts -}}
{{ ternary "https" "http" (not (empty $first.tlsSecretName)) }}://{{ $first.host }}
{{- end -}}
{{- end -}}

{{/* Use exactly the same bytes for the ConfigMap and its rollout checksum. */}}
{{- define "open-lms.config" -}}
NODE_ENV: "production"
{{- if eq .component "api" }}
PORT: "4000"
APP_VERSION: {{ coalesce .root.Values.api.image.digest .root.Values.api.image.tag .root.Chart.AppVersion | quote }}
MIGRATE_ON_START: "false"
{{- /* Names the connector in an assistant (MCP). */}}
LMS_NAME: {{ .root.Values.learner.name | quote }}
{{- /* Invite links start with the web app's public address, so the API is told the one it has. */}}
{{- $config := deepCopy .root.Values.config }}
{{- $web := include "open-lms.webUrl" .root }}
{{- if and $web (not (get $config "LMS_WEB_URL")) }}
{{- $_ := set $config "LMS_WEB_URL" $web }}
{{- end }}
{{ toYaml $config }}
{{- else }}
PORT: "3000"
HOSTNAME: "0.0.0.0"
NEXT_TELEMETRY_DISABLED: "1"
{{- /* Server-side calls such as /me stay inside the cluster; the NetworkPolicy allows web to api. */}}
API_BASE_URL: {{ printf "http://%s-api:%v" (include "open-lms.fullname" .root) .root.Values.api.service.port | quote }}
LMS_NAME: {{ .root.Values.learner.name | quote }}
LMS_LOGO: {{ .root.Values.learner.logo | quote }}
LMS_LOGO_ON_LIGHT: {{ .root.Values.learner.logoOnLight | quote }}
LMS_SIGN_IN_TITLE: {{ .root.Values.learner.signInTitle | quote }}
LMS_SIGN_IN_TEXT: {{ .root.Values.learner.signInText | quote }}
LMS_COACH_URL: {{ .root.Values.learner.coach.url | quote }}
LMS_COACH_NAME: {{ .root.Values.learner.coach.name | quote }}
LMS_COACH_IMAGE: {{ .root.Values.learner.coach.image | quote }}
LEARNER_THEME: {{ .root.Values.learner.theme | quote }}
OIDC_ISSUER: {{ .root.Values.config.OIDC_ISSUER | quote }}
OIDC_INTERNAL_ISSUER: {{ .root.Values.webInternalIssuer | quote }}
LMS_WEB_URL: {{ include "open-lms.webUrl" .root | quote }}
{{- with .root.Values.config.SCIM_BASE_URL }}
SCIM_BASE_URL: {{ . | quote }}
{{- end }}
{{- end }}
{{- end -}}
