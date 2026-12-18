let csrf;
export async function api(
  path,
  body,
  method = body ? "POST" : "GET",
  signal,
  key,
) {
  if (!csrf) csrf = (await (await fetch("/api/v1/auth/csrf")).json()).csrf;
  const form = body instanceof FormData;
  const r = await fetch("/api/v1" + path, {
    method,
    signal,
    headers: {
      "X-CSRF-Token": csrf,
      "Idempotency-Key": key || crypto.randomUUID(),
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path != "/auth/login") location.reload();
    throw Object.assign(new Error(data.message), { status: r.status });
  }
  return data;
}
export async function logout() {
  await api("/auth/logout", {});
  location.replace("/");
}
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
