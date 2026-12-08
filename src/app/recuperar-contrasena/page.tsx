import type { Metadata } from "next";
import { ForgotForm } from "@/components/password-forms";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPage() {
  return <ForgotForm />;
}
