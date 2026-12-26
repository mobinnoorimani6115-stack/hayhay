import { CartProvider } from "@/features/cart/client";
import { Header } from "./header";
import { Footer } from "./footer";

export function StoreShell({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </CartProvider>
  );
}
