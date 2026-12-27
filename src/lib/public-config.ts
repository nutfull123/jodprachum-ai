import { isCloudFilesConfigured, isCloudRoomsConfigured } from "./cloud-store.ts";

export function getPublicConfig() {
  const hasServerKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  return {
    hasServerKey,
    requiresPasscode: Boolean(hasServerKey && process.env.ACCESS_PASSCODE?.trim()),
    hasCloudRooms: isCloudRoomsConfigured(),
    hasCloudFiles: isCloudFilesConfigured(),
  };
}
