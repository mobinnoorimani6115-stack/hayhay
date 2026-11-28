/** Keep MySQL DATETIME values in UTC, regardless of the application host timezone. */
export function mysqlConnectionUrl(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL must be a valid MySQL connection URL.");
  }
  if (url.protocol !== "mysql:" || !url.hostname || url.pathname.length < 2) {
    throw new Error(
      "DATABASE_URL must use mysql:// and include a database name.",
    );
  }
  url.searchParams.set("timezone", "+00:00");
  if (!url.searchParams.has("connectionLimit")) {
    url.searchParams.set("connectionLimit", "5");
  }
  return url.toString();
}
