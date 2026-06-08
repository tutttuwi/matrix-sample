import {
  EventType,
  RoomType,
  type ICreateRoomOpts,
  type MatrixClient,
} from "matrix-js-sdk";

const MEGOLM_ALGORITHM = "m.megolm.v1.aes-sha2" as const;

export const ROOM_ENCRYPTION_STATE = {
  type: EventType.RoomEncryption,
  state_key: "",
  content: {
    algorithm: MEGOLM_ALGORITHM,
  },
} as const;

function isCryptoAccountMismatchError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("account in the store doesn't match");
}

/** MatrixClient に Rust ベースの E2E 暗号化を有効化する。startClient の前に呼ぶ。 */
export async function initMatrixCrypto(
  client: MatrixClient,
  options?: { forceReset?: boolean },
): Promise<void> {
  if (client.getCrypto()) {
    return;
  }

  if (options?.forceReset) {
    await client.clearStores();
  }

  try {
    await client.initRustCrypto();
  } catch (error) {
    if (isCryptoAccountMismatchError(error)) {
      await client.clearStores();
      await client.initRustCrypto();
      return;
    }
    throw error;
  }
}

/** スペースルーム以外の createRoom オプションに暗号化 state を付与する。 */
export function withRoomEncryption<T extends ICreateRoomOpts>(options: T): T {
  const creationType =
    options.creation_content &&
    "type" in options.creation_content &&
    typeof options.creation_content.type === "string"
      ? options.creation_content.type
      : undefined;

  if (creationType === RoomType.Space) {
    return options;
  }

  const initialState = options.initial_state ?? [];
  if (initialState.some((state) => state.type === EventType.RoomEncryption)) {
    return options;
  }

  return {
    ...options,
    initial_state: [ROOM_ENCRYPTION_STATE, ...initialState],
  };
}
