"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotSchema, resetSchema } from "@/modules/identity/schemas";

export function ForgotForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setError(null);
    const parsed = forgotSchema.safeParse({ email: formData.get("email") });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revise el correo.");
      return;
    }
    try {
      const result = await api<{ message: string }>("/api/auth/password/forgot", "POST", parsed.data);
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar la solicitud.");
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f5f7] px-4">
      <form action={submit} className="w-full max-w-md rounded-xl bg-white p-8 ring-1 ring-[#d5dee6]">
        <h1 className="text-2xl font-semibold">Recuperar contraseña</h1>
        <p className="mt-2 text-sm text-[#5c6b7a]">
          Si el correo está registrado, el sistema prepara un enlace de un solo uso. En este entorno de desarrollo el enlace queda en el registro del servidor, no en esta pantalla.
        </p>
        <div className="mt-6 grid gap-2">
          <Label htmlFor="email">Correo</Label>
          <Input id="email" name="email" type="email" required />
        </div>
        {error ? <p className="mt-4 text-sm text-[#8e2f2f]">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-[#1f6b4a]">{message}</p> : null}
        <Button className="mt-6 w-full" type="submit">Solicitar enlace</Button>
        <p className="mt-4 text-sm"><Link className="underline" href="/ingreso">Volver al ingreso</Link></p>
      </form>
    </main>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setError(null);
    const parsed = resetSchema.safeParse({ token, password: formData.get("password") });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revise la contraseña.");
      return;
    }
    try {
      const result = await api<{ message: string }>("/api/auth/password/reset", "POST", parsed.data);
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo restablecer la contraseña.");
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f5f7] px-4">
      <form action={submit} className="w-full max-w-md rounded-xl bg-white p-8 ring-1 ring-[#d5dee6]">
        <h1 className="text-2xl font-semibold">Nueva contraseña</h1>
        <div className="mt-6 grid gap-2">
          <Label htmlFor="password">Contraseña nueva</Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </div>
        {error ? <p className="mt-4 text-sm text-[#8e2f2f]">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-[#1f6b4a]">{message}</p> : null}
        <Button className="mt-6 w-full" type="submit">Guardar contraseña</Button>
        <p className="mt-4 text-sm"><Link className="underline" href="/ingreso">Ir al ingreso</Link></p>
      </form>
    </main>
  );
}
