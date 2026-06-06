import { createClient, type LoginResponse } from "matrix-js-sdk";
import { getCallbackUrl, matrixConfig } from "./config";

export async function getSsoLoginUrl(): Promise<string> {
  const tempClient = createClient({
    baseUrl: matrixConfig.homeserverUrl,
  });

  const flows = await tempClient.loginFlows();
  const hasSso = flows.flows.some((flow) => flow.type === "m.login.sso");
  if (!hasSso) {
    throw new Error("Homeserver does not support SSO login.");
  }

  return tempClient.getSsoLoginUrl(
    getCallbackUrl(),
    "sso",
    matrixConfig.oidcIdpId,
  );
}

export async function exchangeLoginToken(
  loginToken: string,
): Promise<LoginResponse> {
  const tempClient = createClient({
    baseUrl: matrixConfig.homeserverUrl,
  });

  return tempClient.loginRequest({
    type: "m.login.token",
    token: loginToken,
  });
}
