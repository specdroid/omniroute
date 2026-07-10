import { CHAT_LARGE_BODY_BYTES } from "../../../src/shared/middleware/chatBodyAdmission.ts";

export function isPhase1HeavyComboRequestBody(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;

  try {
    return Buffer.byteLength(JSON.stringify(body), "utf8") >= CHAT_LARGE_BODY_BYTES;
  } catch {
    return false;
  }
}
