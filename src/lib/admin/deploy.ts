export async function triggerDeployHook(): Promise<boolean> {
  const url = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!url) return false;
  try {
    const response = await fetch(url, { method: "POST" });
    return response.ok;
  } catch {
    return false;
  }
}
