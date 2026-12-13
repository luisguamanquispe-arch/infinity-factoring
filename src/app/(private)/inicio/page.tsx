import { Denied } from "@/components/app-shell";
import { REALM_LABEL } from "@/modules/identity/catalog";
import { dashboardData } from "@/modules/organization/service";
import { orDenied } from "@/server/http/guard";
import { getRequestSession } from "@/server/auth/current-session";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const instant = false;

export default async function DashboardPage() {
  const session = await getRequestSession();
  if (!session) return null;
  const loaded = await orDenied(() => dashboardData(session));
  if (loaded.denied) return <Denied />;
  const data = loaded.value;
  const cards = [
    ["Usuarios", data.userCount],
    ["Sucursales", data.branchCount],
    ["Parámetros financieros", data.parameterCount],
  ].filter((item) => item[1] !== null);
  return (
    <section>
      <p className="text-sm text-[#5c6b7a]">{REALM_LABEL[session.realm]}</p>
      <h1 className="mt-1 text-2xl font-semibold">Hola, {session.fullName}</h1>
      <p className="mt-2 max-w-3xl text-sm text-[#5c6b7a]">
        {session.realm === "CLIENT"
          ? "Este portal todavía no recibe documentos ni solicitudes. La carga inicial, cuando esté disponible, será una precalificación y no una aprobación de compra."
          : "INFINITY FACTORING — gestión interna de FLUJO FACTORING S.A. La primera entrega incorpora clientes, solicitudes y expedientes. Esta pantalla muestra información real del sistema."}
      </p>
      {data.parameterCount === 0 ? (
        <p className="mt-4 max-w-3xl rounded-lg bg-[#f4efe4] px-4 py-3 text-sm">
          No hay parámetros financieros cargados. Las tasas y descuentos los define la empresa; el sistema no trae porcentajes predeterminados.
        </p>
      ) : data.parameterCount === null ? (
        <p className="mt-4 max-w-3xl rounded-lg bg-[#f4efe4] px-4 py-3 text-sm">
          Los parámetros financieros serán definidos exclusivamente por FLUJO FACTORING S.A. Esta entrega no precarga tasas ni porcentajes.
        </p>
      ) : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader><CardTitle>{label}</CardTitle></CardHeader>
            <CardContent className="text-3xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>
      {data.audit.length > 0 ? (
        <div className="mt-6 overflow-hidden rounded-xl bg-white ring-1 ring-[#d5dee6]">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Actividad reciente</h2>
          <ul>
            {data.audit.map((entry) => (
              <li key={entry.id} className="grid gap-1 border-b px-4 py-3 text-sm last:border-0 md:grid-cols-[180px_1fr_180px]">
                <span>{formatDateTime(entry.createdAt)}</span>
                <span>{entry.action}</span>
                <span className="text-[#5c6b7a]">{entry.actor?.fullName ?? "Sistema"}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
