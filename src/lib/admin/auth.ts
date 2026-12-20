import { verify } from "@node-rs/argon2";
import { getAdminConfig } from "./config";
import { safeEqual } from "./crypto";

export async function verifyAdminCredentials(
  username: string,
  password: string,
): Promise<boolean> {
  const config = getAdminConfig();
  const usernameOk = safeEqual(username, config.username);
  let passwordOk = false;
  try {
    passwordOk = await verify(config.passwordHash, password);
  } catch {
    passwordOk = false;
  }
  return usernameOk && passwordOk;
}
