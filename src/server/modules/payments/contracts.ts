export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export interface ReceiptUpload {
  bytes: Uint8Array;
  mimeType: string;
}
export interface ReceiptDTO {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  rejectionReason: string | null;
  downloadUrl: string;
}
