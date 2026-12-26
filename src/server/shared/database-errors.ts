function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Inspect structured driver codes only; error messages can contain credentials. */
export function isDatabaseUnavailable(error: unknown): boolean {
  const failure = record(error);
  if (!failure) return false;
  if (
    typeof failure.code === "string" &&
    ["P1001", "P1002", "P1017", "P2024", "P2037"].includes(failure.code)
  )
    return true;
  const adapter = record(record(failure.meta)?.driverAdapterError);
  const cause = record(adapter?.cause);
  return (
    cause?.kind === "mysql" &&
    typeof cause.code === "number" &&
    [1040, 1203, 45009, 45012, 45013, 45019, 45028, 45039].includes(cause.code)
  );
}
