"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema } from "@/modules/identity/schemas";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formData: FormData) {
    setError(null);
    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revise los datos.");
      return;
    }
    setPending(true);
    try {
      await api("/api/auth/login", "POST", parsed.data);
      router.push("/inicio");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo ingresar.");
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f5f7] px-4">
      <form action={submit} className="w-full max-w-md rounded-xl bg-white p-8 ring-1 ring-[#d5dee6]">
        <p className="text-[11px] tracking-[0.22em] text-[#8d7340]">INFINITY FACTORING</p>
        <h1 className="mt-2 text-2xl font-semibold text-[#0e1c2b]">Ingreso</h1>
        <p className="mt-2 text-sm text-[#5c6b7a]">Acceso para la plataforma, la empresa y el portal de clientes.</p>
        <div className="mt-6 grid gap-2">
          <Label htmlFor="email">Correo</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className="mt-4 grid gap-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {error ? <p className="mt-4 text-sm text-[#8e2f2f]">{error}</p> : null}
        <Button className="mt-6 w-full" type="submit" disabled={pending}>
          {pending ? "Ingresando…" : "Ingresar"}
        </Button>
        <p className="mt-4 text-sm">
          <Link className="text-[#0e1c2b] underline" href="/recuperar-contrasena">
            Olvidé mi contraseña
          </Link>
        </p>
      </form>
    </main>
  );
}
