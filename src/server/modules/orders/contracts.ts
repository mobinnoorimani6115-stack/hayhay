export interface DeliveryAddress {
  recipient: string;
  phone: string;
  province: string;
  city: string;
  street: string;
  postalCode: string;
}
export interface CheckoutItem {
  sku: string;
  quantity: number;
}
export interface CheckoutLine {
  variantId: string;
  sku: string;
  productName: string;
  type: "PIPE" | "FITTING" | "ACCESSORY";
  diameterMm: string;
  thicknessMm: string | null;
  quantity: number;
  unit: string;
  priceToman: bigint;
  isTest: boolean;
}
export interface OrderDTO {
  id: string;
  number: number;
  status: string;
  isTest: boolean;
  subtotalToman: string;
  shippingToman: string | null;
  totalToman: string | null;
  quoteVersion: number;
  expiresAt: string | null;
  createdAt: string;
  cancellationReason: string | null;
  address: DeliveryAddress;
  items: {
    sku: string;
    name: string;
    quantity: number;
    unit: string;
    unitPriceToman: string;
    totalToman: string;
  }[];
}
export interface TransferInstructions {
  configured: boolean;
  cardNumber?: string;
  holder?: string;
}
