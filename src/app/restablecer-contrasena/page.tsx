import { Suspense } from "react";
import type { Metadata } from "next";
import { ResetForm } from "@/components/password-forms";

export const metadata: Metadata = { title: "Nueva contraseña", referrer: "no-referrer" };

export default function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm">Cargando…</p>}>
      <ResetToken searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetToken({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  if (!params.token) {
    return <p className="p-8 text-sm">El enlace no incluye un token.</p>;
  }
  return <ResetForm token={params.token} />;
}
