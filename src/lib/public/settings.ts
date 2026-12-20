import { getSetting } from "../admin/settings";

export async function publicSetting(key: string, fallback = ""): Promise<string> {
  try {
    return await getSetting(key, fallback);
  } catch {
    return fallback;
  }
}
