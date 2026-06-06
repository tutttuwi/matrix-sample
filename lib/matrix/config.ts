export const matrixConfig = {
  homeserverUrl:
    process.env.NEXT_PUBLIC_MATRIX_HOMESERVER_URL ?? "http://localhost:8008",
  serverName:
    process.env.NEXT_PUBLIC_MATRIX_SERVER_NAME ?? "localhost",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  oidcIdpId: "oidc-keycloak",
} as const;

export function getCallbackUrl(): string {
  return `${matrixConfig.appUrl}/callback`;
}
