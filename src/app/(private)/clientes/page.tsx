import { Denied } from "@/components/app-shell";
import { CustomersPanel } from "@/components/factoring-panels";
import { listCustomers } from "@/modules/factoring/service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function CustomersPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(() => listCustomers(session), [403, 404]);
  if (loaded.denied) return <Denied />;
  return <section>
    <h1 className="text-2xl font-semibold">Clientes</h1>
    <p className="mt-2 text-sm text-[#5c6b7a]">Personas naturales y jurídicas que presentan solicitudes a FLUJO FACTORING S.A.</p>
    <div className="mt-6"><CustomersPanel customers={loaded.value} /></div>
  </section>;
}
