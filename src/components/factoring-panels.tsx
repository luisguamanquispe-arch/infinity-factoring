"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Customer = {
  id: string; type: "NATURAL_PERSON" | "LEGAL_ENTITY"; identification: string;
  legalName: string | null; firstName: string | null; lastName: string | null;
  email: string | null; phone: string | null; createdAt: Date;
};
type Request = {
  id: string; reference: string; subject: string; description: string | null; status: string; createdAt: Date; submittedAt: Date | null;
  customer: { id: string; type: "NATURAL_PERSON" | "LEGAL_ENTITY"; identification: string; legalName: string | null; firstName: string | null; lastName: string | null };
  documents: { id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: Date }[];
  observations: { id: string; body: string; createdAt: Date; authorUserId: string; responses: { id: string; body: string; createdAt: Date; authorUserId: string }[] }[];
  approvals: { id: string; approvalNumber: number; approverUserId: string; createdAt: Date; approver: { id: string; fullName: string } }[];
};

export function CustomersPanel({ customers }: { customers: Customer[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function create(formData: FormData) {
    setBusy(true); setError(null);
    try {
      await api("/api/customers", "POST", {
        type: formData.get("type"), identification: formData.get("identification"),
        legalName: formData.get("legalName"), firstName: formData.get("firstName"),
        lastName: formData.get("lastName"), email: formData.get("email"), portalEmail: formData.get("portalEmail"),
        phone: formData.get("phone"), address: formData.get("address"),
        economicActivity: formData.get("economicActivity"), notes: formData.get("notes"),
      });
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar el cliente."); }
    finally { setBusy(false); }
  }
  return <div className="grid gap-6">
    <form action={create} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6] md:grid-cols-2">
      <h2 className="md:col-span-2 text-base font-semibold">Registrar cliente</h2>
      <Field name="type" label="Tipo">
        <select id="type" name="type" className="h-8 rounded-lg border px-2" defaultValue="NATURAL_PERSON">
          <option value="NATURAL_PERSON">Persona natural</option><option value="LEGAL_ENTITY">Persona jurídica</option>
        </select>
      </Field>
      <Field name="identification" label="Cédula / RUC" required />
      <Field name="firstName" label="Nombres (persona natural)" />
      <Field name="lastName" label="Apellidos (persona natural)" />
      <Field name="legalName" label="Razón social (persona jurídica)" />
      <Field name="email" label="Correo de contacto" type="email" />
      <Field name="portalEmail" label="Correo de cuenta del portal (opcional)" type="email" />
      <Field name="phone" label="Teléfono" />
      <Field name="address" label="Dirección" />
      <Field name="economicActivity" label="Actividad económica" />
      <div className="md:col-span-2"><Label htmlFor="notes">Observaciones</Label><textarea id="notes" name="notes" className="mt-1 min-h-20 w-full rounded-lg border p-2 text-sm" /></div>
      <div className="md:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar cliente"}</Button></div>
    </form>
    {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
    <div className="rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
      <h2 className="mb-3 font-semibold">Clientes registrados ({customers.length})</h2>
      <Table><TableHeader><TableRow><TableHead>Identificación</TableHead><TableHead>Cliente</TableHead><TableHead>Tipo</TableHead><TableHead>Correo</TableHead><TableHead>Teléfono</TableHead></TableRow></TableHeader>
        <TableBody>{customers.map(c => <TableRow key={c.id}><TableCell>{c.identification}</TableCell><TableCell>{c.type === "LEGAL_ENTITY" ? c.legalName : `${c.firstName} ${c.lastName}`}</TableCell><TableCell>{c.type === "LEGAL_ENTITY" ? "Jurídica" : "Natural"}</TableCell><TableCell>{c.email ?? "—"}</TableCell><TableCell>{c.phone ?? "—"}</TableCell></TableRow>)}</TableBody>
      </Table>
      {customers.length === 0 ? <p className="py-5 text-sm text-muted-foreground">Todavía no hay clientes registrados.</p> : null}
    </div>
  </div>;
}

export function RequestsPanel({ requests, customers, isClient, canUpload, canObserve, canRespond, canApprove, currentUserId }: { requests: Request[]; customers: { id: string; label: string }[]; isClient: boolean; canUpload: boolean; canObserve: boolean; canRespond: boolean; canApprove: boolean; currentUserId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [savingThreadId, setSavingThreadId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  async function create(formData: FormData) {
    setBusy(true); setError(null);
    try {
      await api("/api/requests", "POST", {
        customerId: formData.get("customerId") || undefined,
        subject: formData.get("subject"), description: formData.get("description"),
      });
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo crear la solicitud."); }
    finally { setBusy(false); }
  }
  async function uploadDocument(requestId: string, formData: FormData) {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Seleccione un archivo antes de adjuntar.");
      return;
    }
    setUploadingId(requestId);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/requests/${requestId}/documents`, { method: "POST", body });
      const data = await response.json().catch(() => ({})) as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? "No se pudo adjuntar el documento.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo adjuntar el documento.");
    } finally {
      setUploadingId(null);
    }
  }
  async function postThread(url: string, formData: FormData, threadId: string, fallback: string) {
    const body = String(formData.get("body") ?? "");
    if (!body.trim()) { setError("Escriba el contenido antes de enviar."); return; }
    setSavingThreadId(threadId); setError(null);
    try { await api(url, "POST", { body }); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : fallback); }
    finally { setSavingThreadId(null); }
  }
  async function approve(requestId: string) {
    setApprovingId(requestId); setError(null);
    try { await api("/api/requests/" + requestId + "/approvals", "POST", {}); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar la aprobación."); }
    finally { setApprovingId(null); }
  }
  const labels: Record<string, string> = { DRAFT: "Borrador", SUBMITTED: "Enviada", UNDER_REVIEW: "En revisión", OBSERVED: "Con observaciones", RESUBMITTED: "Reenviada", APPROVED: "Aprobada", REJECTED: "Rechazada" };
  return <div className="grid gap-6">
    <form action={create} className="grid gap-3 rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
      <h2 className="font-semibold">{isClient ? "Nueva solicitud de compra de cartera" : "Registrar solicitud"}</h2>
      {!isClient ? <Field name="customerId" label="Cliente"><select id="customerId" name="customerId" required className="h-8 rounded-lg border px-2"><option value="">Seleccione cliente</option>{customers.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field> : null}
      <Field name="subject" label="Asunto / descripción breve" required />
      <div><Label htmlFor="description">Detalle (opcional)</Label><textarea id="description" name="description" className="mt-1 min-h-20 w-full rounded-lg border p-2 text-sm" /></div>
      <div><Button type="submit" disabled={busy || (!isClient && customers.length === 0)}>{busy ? "Guardando…" : isClient ? "Enviar solicitud" : "Crear borrador"}</Button></div>
      {!isClient && customers.length === 0 ? <p className="text-sm text-muted-foreground">Primero registre un cliente para crear una solicitud.</p> : null}
    </form>
    {error ? <p className="text-sm text-[#8e2f2f]">{error}</p> : null}
    <div className="rounded-xl bg-white p-4 ring-1 ring-[#d5dee6]">
      <h2 className="mb-1 font-semibold">Solicitudes ({requests.length})</h2><p className="mb-3 text-xs text-muted-foreground">Revise los datos del cliente, documentos, observaciones y aprobaciones desde cada expediente.</p>
      <Table><TableHeader><TableRow><TableHead>Referencia</TableHead><TableHead>Cliente</TableHead><TableHead>Solicitud</TableHead><TableHead>Estado</TableHead><TableHead>Fecha</TableHead><TableHead>Expediente y revisión</TableHead></TableRow></TableHeader>
        <TableBody>{requests.map(r => <TableRow key={r.id}><TableCell className="font-medium"><div>{r.reference}</div><span className="text-xs font-normal text-muted-foreground">Expediente</span></TableCell><TableCell><div>{r.customer.legalName ?? `${r.customer.firstName ?? ""} ${r.customer.lastName ?? ""}`}</div><span className="text-xs text-muted-foreground">{r.customer.identification} · {r.customer.type === "LEGAL_ENTITY" ? "Persona jurídica" : "Persona natural"}</span></TableCell><TableCell><div className="font-medium">{r.subject}</div><span className="text-xs text-muted-foreground">{r.description ? "Con detalle" : "Sin detalle adicional"}</span></TableCell><TableCell><span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-medium">{labels[r.status] ?? r.status}</span></TableCell><TableCell><div>{new Date(r.createdAt).toLocaleDateString("es-EC")}</div>{r.submittedAt ? <span className="text-xs text-muted-foreground">Enviada: {new Date(r.submittedAt).toLocaleDateString("es-EC")}</span> : null}</TableCell><TableCell><div className="grid min-w-64 gap-2 rounded-lg border border-slate-200 p-3">
        {canUpload ? <form action={(formData) => uploadDocument(r.id, formData)} className="flex flex-wrap items-center gap-2">
          <input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required className="max-w-48 text-xs" />
          <Button type="submit" size="sm" variant="outline" disabled={uploadingId === r.id}>{uploadingId === r.id ? "Adjuntando…" : "Adjuntar"}</Button>
        </form> : null}
        {r.documents.length ? <ul className="grid gap-1">{r.documents.map(doc => <li key={doc.id} className="text-xs"><a className="text-blue-700 underline" href={"/api/documents/" + doc.id}>{doc.originalName}</a><span className="ml-1 text-muted-foreground">({(doc.sizeBytes / 1024).toFixed(0)} KB)</span></li>)}</ul> : <span className="text-xs text-muted-foreground">Sin documentos adjuntos.</span>}
        {!isClient ? <div className="mt-3 border-t pt-3">
          <p className="mb-2 text-xs font-semibold">Aprobaciones independientes ({r.approvals.length}/2)</p>
          {r.approvals.map(approval => <p key={approval.id} className="text-xs">Aprobación {approval.approvalNumber}: {approval.approver.fullName} · {new Date(approval.createdAt).toLocaleString("es-EC")}</p>)}
          {r.approvals.length === 2 ? <p className="mt-1 text-xs font-semibold text-emerald-700">Doble aprobación completada</p> : <p className="text-xs text-muted-foreground">Pendiente de {2-r.approvals.length} aprobación(es) independiente(s).</p>}
          {canApprove && r.approvals.length < 2 && !r.approvals.some(a => a.approverUserId === currentUserId) ? <Button type="button" size="sm" variant="outline" className="mt-2" disabled={approvingId === r.id} onClick={() => approve(r.id)}>{approvingId === r.id ? "Registrando…" : "Aprobar solicitud"}</Button> : null}
          {r.approvals.some(a => a.approverUserId === currentUserId) ? <p className="mt-1 text-xs text-muted-foreground">Ya registró su aprobación en esta solicitud.</p> : null}
        </div> : null}
        <div className="mt-3 border-t pt-3">
          {r.description ? <div className="mb-3 rounded-md bg-slate-50 p-2"><p className="text-xs font-semibold">Detalle presentado</p><p className="mt-1 whitespace-pre-wrap text-xs">{r.description}</p></div> : null}
          <p className="mb-2 text-xs font-semibold">Observaciones y respuestas ({r.observations.length})</p>
          {r.observations.map(observation => <div key={observation.id} className="mb-3 rounded-lg bg-slate-50 p-2 text-xs">
            <p className="font-semibold">Observación · {new Date(observation.createdAt).toLocaleString("es-EC")}</p>
            <p className="my-1 whitespace-pre-wrap">{observation.body}</p>
            {observation.responses.map(response => <div key={response.id} className="ml-3 mt-2 border-l-2 border-slate-300 pl-2">
              <p className="font-semibold">Respuesta · {new Date(response.createdAt).toLocaleString("es-EC")}</p>
              <p className="whitespace-pre-wrap">{response.body}</p>
            </div>)}
            {canRespond ? <form action={(fd) => postThread("/api/observations/" + observation.id + "/responses", fd, observation.id, "No se pudo enviar la respuesta.")} className="mt-2 grid gap-1">
              <textarea name="body" maxLength={4000} required placeholder="Escriba la respuesta a esta observación" className="min-h-16 rounded-md border bg-white p-2" />
              <Button type="submit" size="sm" variant="outline" disabled={savingThreadId === observation.id}>{savingThreadId === observation.id ? "Enviando…" : "Responder"}</Button>
            </form> : null}
          </div>)}
          {canObserve ? <form action={(fd) => postThread("/api/requests/" + r.id + "/observations", fd, r.id, "No se pudo registrar la observación.")} className="mt-2 grid gap-1">
            <textarea name="body" maxLength={4000} required placeholder="Registrar observación para el cliente" className="min-h-16 rounded-md border p-2 text-xs" />
            <Button type="submit" size="sm" variant="outline" disabled={savingThreadId === r.id}>{savingThreadId === r.id ? "Guardando…" : "Registrar observación"}</Button>
          </form> : null}
          {r.observations.length === 0 && !canObserve ? <span className="text-xs text-muted-foreground">Sin observaciones registradas.</span> : null}
        </div>
      </div></TableCell></TableRow>)}</TableBody>
      </Table>
      {requests.length === 0 ? <p className="py-5 text-sm text-muted-foreground">Todavía no hay solicitudes registradas.</p> : null}
    </div>
  </div>;
}

function Field({ name, label, type = "text", required = false, children }: { name: string; label: string; type?: string; required?: boolean; children?: React.ReactNode }) {
  return <div className="grid gap-1"><Label htmlFor={name}>{label}</Label>{children ?? <Input id={name} name={name} type={type} required={required} />}</div>;
}
