"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/ingreso");
    router.refresh();
  }

  return (
    <Button variant="outline" className="w-full border-white/20 bg-transparent text-white hover:bg-white/10" onClick={logout} disabled={pending}>
      {pending ? "Cerrando…" : "Cerrar sesión"}
    </Button>
  );
}
