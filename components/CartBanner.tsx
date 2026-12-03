"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getCart } from "@/lib/registration-cart";

export default function CartBanner() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(getCart().length);
  }, []);

  if (count === 0) return null;

  return (
    <Link
      href="/cart"
      className="flex items-center justify-between bg-jubilee-gold text-white rounded-xl px-4 py-3 hover:opacity-90 transition-opacity"
    >
      <div>
        <p className="font-semibold">🛒 {count} camper{count !== 1 ? "s" : ""} ready to register</p>
        <p className="text-sm text-white/80">Tap to review and pay</p>
      </div>
      <span className="text-xl">→</span>
    </Link>
  );
}
