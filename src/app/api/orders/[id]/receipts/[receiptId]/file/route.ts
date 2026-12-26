import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, ADMIN_COOKIE } from "@/server/modules/identity";
import { downloadReceipt } from "@/server/workflows/receipts";
import { apiResponse } from "@/server/shared/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; receiptId: string }> },
) {
  let file: Awaited<ReturnType<typeof downloadReceipt>> | undefined;
  const { id, receiptId } = await params;
  const result = await apiResponse(async () => {
    const jar = await cookies();
    file = await downloadReceipt(
      jar.get(CUSTOMER_COOKIE)?.value,
      jar.get(ADMIN_COOKIE)?.value,
      id,
      receiptId,
    );
    return null;
  });
  if (!result.ok || !file) return result;
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": `attachment; filename="receipt-${receiptId}.webp"`,
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Request-Id": result.headers.get("x-request-id")!,
    },
  });
}
