export interface CartItem {
  registrationId: string;
  camperName: string;
  sessionName: string;
  waitlisted: boolean;
  tuitionCommitmentAmount: number; // total dollars they committed to pay
}

const KEY = "jubilee_reg_cart";

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function addToCart(item: CartItem) {
  const cart = getCart();
  if (!cart.find(c => c.registrationId === item.registrationId)) {
    cart.push(item);
    sessionStorage.setItem(KEY, JSON.stringify(cart));
  }
}

export function clearCart() {
  if (typeof window !== "undefined") sessionStorage.removeItem(KEY);
}

export function cartCount(): number {
  return getCart().length;
}
