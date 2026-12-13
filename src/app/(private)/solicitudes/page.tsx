import { Denied } from "@/components/app-shell";
import { RequestsPanel } from "@/components/factoring-panels";
import { listCustomers, listFactoringRequests } from "@/modules/factoring/service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";

export const instant = false;

export default async function RequestsPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const isClient = session.realm === "CLIENT";
  const canUpload = isClient
    ? session.permissions.includes("portal.requests.create")
    : session.permissions.includes("organization.requests.create");
  const canObserve = !isClient && session.permissions.includes("organization.requests.update");
  const canRespond = isClient && session.permissions.includes("portal.requests.respond");
  const canApprove = !isClient && session.permissions.includes("organization.requests.approve");
  const loaded = await orDenied(async () => {
    const requests = await listFactoringRequests(session);
    const customers = isClient ? [] : await listCustomers(session);
    return { requests, customers };
  }, [403, 404]);
  if (loaded.denied) return <Denied />;
  return <section>
    <h1 className="text-2xl font-semibold">Solicitudes</h1>
    <p className="mt-2 text-sm text-[#5c6b7a]">{isClient ? "Consulte y envíe solicitudes propias a FLUJO FACTORING S.A." : "Registro y seguimiento de solicitudes de compra de cartera."}</p>
    <div className="mt-6"><RequestsPanel
      requests={loaded.value.requests}
      customers={loaded.value.customers.map(c => ({ id: c.id, label: c.type === "LEGAL_ENTITY" ? `${c.identification} · ${c.legalName}` : `${c.identification} · ${c.firstName} ${c.lastName}` }))}
      isClient={isClient}
      canUpload={canUpload}
      canObserve={canObserve}
      canRespond={canRespond}
      canApprove={canApprove}
      currentUserId={session.userId}
    /></div>
  </section>;
}
