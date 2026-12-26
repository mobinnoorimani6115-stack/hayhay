export function customerReturnPath(value: unknown): string | null {
  return typeof value === "string" &&
    /^\/(account|checkout|orders(?:\/[a-f0-9-]{36})?)$/.test(value)
    ? value
    : null;
}

export function customerDestination(
  register: boolean,
  requested: unknown,
): string {
  const next = customerReturnPath(requested);
  if (!register) return next ?? "/account";
  return next && next !== "/account"
    ? `/account?next=${encodeURIComponent(next)}`
    : "/account";
}
