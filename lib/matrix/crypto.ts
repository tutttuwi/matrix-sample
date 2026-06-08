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

/** MatrixClient に Rust ベースの E2E 暗号化を有効化する。startClient の前に呼ぶ。 */
export async function initMatrixCrypto(client: MatrixClient): Promise<void> {
  if (client.getCrypto()) {
    return;
  }
  await client.initRustCrypto();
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
