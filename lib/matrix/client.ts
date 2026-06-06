import { createClient, type MatrixClient } from "matrix-js-sdk";
import { matrixConfig } from "./config";
import type { MatrixSession } from "./session";

export function createMatrixClient(session: MatrixSession): MatrixClient {
  return createClient({
    baseUrl: session.homeserverUrl,
    accessToken: session.accessToken,
    userId: session.userId,
    deviceId: session.deviceId,
    timelineSupport: true,
  });
}

export function startMatrixClient(client: MatrixClient): void {
  client.startClient({ initialSyncLimit: 20, pollTimeout: 30_000 });
}

export function stopMatrixClient(client: MatrixClient): void {
  client.stopClient();
}

export function sessionFromLogin(
  login: {
    access_token: string;
    user_id: string;
    device_id: string;
  },
): MatrixSession {
  return {
    accessToken: login.access_token,
    userId: login.user_id,
    deviceId: login.device_id,
    homeserverUrl: matrixConfig.homeserverUrl,
  };
}
