"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/format";

export function ProfilePanel({
  profile,
  sessions,
  currentSessionId,
  canUpdate,
}: {
  profile: { fullName: string; email: string; realm: string; organizationName: string | null };
  sessions: { id: string; createdAt: string; lastSeenAt: string; ipAddress: string | null; userAgent: string | null }[];
  currentSessionId: string;
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveName(formData: FormData) {
    setError(null);
    try {
      await api("/api/profile", "PATCH", { fullName: formData.get("fullName") });
      setMessage("El nombre fue actualizado.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar.");
    }
  }

  async function savePassword(formData: FormData) {
    setError(null);
    try {
      await api("/api/profile/password", "POST", {
        currentPassword: formData.get("currentPassword"),
        newPassword: formData.get("newPassword"),
      });
      router.push("/ingreso");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cambiar la contraseña.");
    }
  }

  async function revoke(sessionId: string) {
    await api("/api/auth/sessions/revoke", "POST", { sessionId });
    if (sessionId === currentSessionId) {
      router.push("/ingreso");
      router.refresh();
      return;
    }
    else router.refresh();
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <p className="text-sm text-[#5c6b7a]">{profile.email}{profile.organizationName ? ` · ${profile.organizationName}` : ""}</p>
      {canUpdate ? (
        <form action={saveName} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
          <Label htmlFor="fullName">Nombre</Label>
          <Input id="fullName" name="fullName" defaultValue={profile.fullName} required />
          <Button type="submit">Guardar nombre</Button>
        </form>
      ) : <p className="text-sm">{profile.fullName}</p>}
      {canUpdate ? (
        <form action={savePassword} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
          <h2 className="font-semibold">Cambiar contraseña</h2>
          <Label htmlFor="currentPassword">Contraseña actual</Label>
          <Input id="currentPassword" name="currentPassword" type="password" required />
          <Label htmlFor="newPassword">Contraseña nueva</Label>
          <Input id="newPassword" name="newPassword" type="password" required />
          <Button type="submit">Actualizar contraseña</Button>
        </form>
      ) : null}
      {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
      {message ? <p className="text-sm text-[#1f6b4a]">{message}</p> : null}
      <div className="rounded-xl bg-white ring-1 ring-[#d5dee6]">
        <h2 className="border-b px-4 py-3 font-semibold">Sesiones activas</h2>
        <ul>
          {sessions.map((session) => (
            <li key={session.id} className="flex items-center justify-between gap-3 border-b px-4 py-3 text-sm last:border-0">
              <span>
                {formatDateTime(session.createdAt)}
                {session.id === currentSessionId ? " · Esta sesión" : ""}
                <span className="block text-xs text-[#5c6b7a]">{session.ipAddress ?? "IP no disponible"}</span>
              </span>
              <Button variant="outline" size="sm" onClick={() => revoke(session.id)}>Revocar</Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
