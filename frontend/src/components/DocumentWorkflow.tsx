import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { api, apiErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import type { DocumentItem, User } from "@/types";

const userId = (value: User | string | null | undefined) => typeof value === "object" ? value?._id : value;
type StepInput = { signerId: string; capacity: string };
export function DocumentWorkflow({ doc, onChanged }: { doc: DocumentItem; onChanged: () => Promise<void> }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [directory, setDirectory] = useState<{ signers: User[]; reviewers: User[] }>({ signers: [], reviewers: [] });
  const [steps, setSteps] = useState<StepInput[]>([]);
  const [reviewer, setReviewer] = useState("");
  const [documentType, setDocumentType] = useState("Dokumen akademik");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.get("/users/participants").then(({ data }) => { if (active) setDirectory(data); }).catch(err => toast.error(apiErrorMessage(err, "Daftar pejabat gagal dimuat")));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const reviewerId = userId(doc.reviewer) || "";
    setSteps((doc.signingSteps || [])
      .filter(s => !(reviewerId && userId(s.signer) === reviewerId && s.capacity === "Penandatangan" && s.status === "WAITING"))
      .map(s => ({ signerId: userId(s.signer) || "", capacity: s.capacity })));
    setReviewer(reviewerId);
    setDocumentType(doc.documentType || "Dokumen akademik");
    setFile(null);
  }, [doc]);
  const owner = user?._id === userId(doc.uploader) || user?.role === "admin";
  const draft = ["DRAFT", "UNSIGNED"].includes(doc.status) && !doc.supersededBy;
  const current = doc.signingSteps?.[doc.currentStep || 0];
  const isReviewer = doc.status === "SUBMITTED" && (
    userId(doc.reviewer) === user?._id || user?.role === "admin" || user?.role === "staff_administrasi"
  );
  const isSuperAdmin = user?.role === "admin";
  const canPrepareAfterApproval = doc.status === "APPROVED_BY_TU" && !doc.hashDokumen && doc.currentStep === 0 &&
    !doc.signingSteps?.some(s => ["APPLIED", "APPROVED"].includes(s.status)) &&
    (user?.role === "admin" || user?.role === "staff_administrasi");
  const canRouteOutput = (canPrepareAfterApproval || (doc.status === "READY_TO_SIGN" && !doc.hashDokumen && doc.currentStep === 0 &&
    !doc.signingSteps?.some(s => ["APPLIED", "APPROVED"].includes(s.status)) && (user?.role === "admin" || user?.role === "staff_administrasi"))) && Boolean(doc.hasRequestFile);
  const canConfigureWorkflow = !doc.supersededBy && ((owner && draft) || (doc.status === "SUBMITTED" && (isReviewer || isSuperAdmin)) || canRouteOutput);
  const canReturn = isReviewer || (userId(current?.signer) === user?._id && ["READY_TO_SIGN", "PARTIALLY_SIGNED"].includes(doc.status));
  const canRevise = owner && !doc.supersededBy && ["NEEDS_REVISION", "REJECTED", "SIGNED"].includes(doc.status);
  const selectedReviewer = directory.reviewers.find(u => u._id === reviewer)
    || (typeof doc.reviewer === "object" && doc.reviewer?._id === reviewer ? doc.reviewer : undefined);
  const reviewerTargetLabel = selectedReviewer
    ? (selectedReviewer.role === "admin" ? "Super Admin" : "Admin / TU")
    : "Admin / TU";
  const unsavedWorkflow = reviewer !== (userId(doc.reviewer) || "")
    || documentType !== (doc.documentType || "Dokumen akademik")
    || JSON.stringify(steps) !== JSON.stringify((doc.signingSteps || []).map(s => ({ signerId: userId(s.signer) || "", capacity: s.capacity })));
  async function action(path: string, payload: unknown = {}, method: "post" | "put" = "post") {
    setBusy(true);
    try {
      const { data } = await api[method](`/documents/${doc._id}/${path}`, payload);
      toast.success("Pengajuan diperbarui");
      if (path === "revise") navigate(`/documents/${data.document._id}`);
      await onChanged();
    } catch (err) { toast.error(apiErrorMessage(err, "Pengajuan gagal diperbarui")); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true);
    try {
      if (unsavedWorkflow) {
        await api.put(`/documents/${doc._id}/workflow`, { reviewerId: reviewer, documentType, steps });
      }
      await api.post(`/documents/${doc._id}/submit`, {});
      toast.success(`Dokumen diajukan ke ${reviewerTargetLabel}`);
      await onChanged();
    } catch (err) { toast.error(apiErrorMessage(err, "Pengajuan gagal dikirim")); }
    finally { setBusy(false); }
  }
  function upload(path: "revise" | "prepare-letter") {
    if (!file) { toast.error("Pilih PDF terlebih dahulu"); return; }
    const form = new FormData(); form.append("file", file); void action(path, form);
  }
  function replaceStep(index: number, patch: Partial<StepInput>) { setSteps(old => old.map((s, i) => i === index ? { ...s, ...patch } : s)); }
  function move(index: number, direction: number) {
    setSteps(old => { const next = [...old]; const target = index + direction; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }
  return <Card>
    <CardHeader><CardTitle className="text-base">Pengajuan dan Urutan Penandatangan</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Versi {doc.version || 1} · {doc.documentType || "Dokumen akademik"}. Pemeriksaan TU / Admin dan persetujuan setiap orang dicatat terpisah.</p>
      {typeof doc.reviewer === "object" && doc.reviewer && (
        <p className="text-xs text-muted-foreground">
          Pemeriksa: <span className="font-medium text-foreground">{doc.reviewer.nama}</span> ({doc.reviewer.role === "admin" ? "Super Admin" : "Admin / TU"})
        </p>
      )}
      {doc.previousVersionId && <p className="text-sm"><Link className="text-primary underline" to={`/documents/${doc.previousVersionId}`}>Lihat versi sebelumnya</Link></p>}
      {doc.supersededBy && <p className="text-sm"><Link className="text-primary underline" to={`/documents/${doc.supersededBy}`}>Dokumen ini memiliki versi pengganti. Buka versi terbaru.</Link></p>}
      {doc.reviewReason && <div className="rounded-lg border p-3 text-sm"><strong>Alasan pemeriksaan:</strong><p className="whitespace-pre-wrap">{doc.reviewReason}</p></div>}
      {!!doc.signingSteps?.length && <ol className="space-y-2">
        {doc.signingSteps.map((s, i) => <li key={`${i}-${userId(s.signer)}`} className="rounded-lg border p-3 text-sm">
          <strong>{i + 1}. {typeof s.signer === "object" ? s.signer.nama : directory.signers.find(u => u._id === s.signer)?.nama || "Penandatangan"} — {s.capacity}</strong>
          <p className="text-muted-foreground">{s.status === "APPROVED" ? `Disetujui ${formatDate(s.approvedAt)}${typeof s.approvedBy === "object" && s.approvedBy?._id !== userId(s.signer) ? ` oleh ${s.approvedBy.nama} sebagai pengganti` : ""}` : s.status === "APPLIED" ? "Tanda tangan diterapkan, menunggu persetujuan" : s.status === "READY" ? "Giliran aktif" : "Menunggu giliran"}</p>
        </li>)}
      </ol>}
      {canConfigureWorkflow && <div className="space-y-3 border-t pt-3">
        {draft
          ? <label className="block space-y-1 text-sm">Jenis dokumen<Input value={documentType} onChange={e => setDocumentType(e.target.value)} placeholder="Contoh: Surat Keterangan Kuliah, Lembar Pengesahan" maxLength={120} /></label>
          : <p className="text-sm">Jenis dokumen: <span className="font-medium">{documentType}</span></p>}
        {(draft || isSuperAdmin)
          ? <label className="block space-y-1 text-sm">Pemeriksa (Admin / TU)
              <select className="w-full rounded-md border bg-background p-2" value={reviewer} onChange={e => setReviewer(e.target.value)}>
                <option value="">Pilih pemeriksa (Admin atau TU)</option>{directory.reviewers.map(u => <option key={u._id} value={u._id}>{u.nama} · {u.role === "admin" ? "Super Admin" : "Admin / TU"}{u.unit ? ` (${u.unit})` : ""}</option>)}
              </select>
            </label>
          : <p className="text-sm">Pemeriksa: <span className="font-medium">{selectedReviewer?.nama || "Admin / TU"}</span></p>}
        <p className="text-xs text-muted-foreground">{canRouteOutput ? "Pilih minimal satu akademisi atau dosen. PDF hasil TU akan diteruskan sebagai draf tanda tangan dalam pengajuan yang sama." : draft ? "Penandatangan akademisi dapat dipilih sekarang atau ditentukan TU setelah PDF hasil diunggah." : "TU dapat mengatur penandatangan sebelum pemeriksaan disetujui. Setelah itu, PDF hasil TU dapat ditugaskan kepada akademisi."}</p>
        {steps.map((s, i) => <fieldset className="space-y-2 rounded-md border p-3" key={i}>
          <legend className="px-1 text-sm">Penandatangan {i + 1}</legend>
          <label className="block text-sm">Nama
            <select className="w-full rounded-md border bg-background p-2" value={s.signerId} onChange={e => replaceStep(i, { signerId: e.target.value, capacity: "" })}>
              <option value="">Pilih orang</option>{directory.signers.filter(u => !canRouteOutput || u.role === "staff_akademik").map(u => <option key={u._id} value={u._id}>{u.nama} · {(u.jabatan || []).join(", ") || (u.role === "staff_administrasi" ? "TU" : "Penandatangan")}{u.unit ? ` · ${u.unit}` : ""}</option>)}
            </select>
          </label>
          <label className="block text-sm">Kapasitas pada dokumen
            <select className="w-full rounded-md border bg-background p-2" value={s.capacity} onChange={e => replaceStep(i, { capacity: e.target.value })}>
              <option value="">Pilih kapasitas</option>{directory.signers.find(u => u._id === s.signerId)?.capacities?.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={i === 0} onClick={() => move(i, -1)}>Naik</Button><Button size="sm" variant="outline" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>Turun</Button><Button size="sm" variant="outline" onClick={() => setSteps(old => old.filter((_, j) => j !== i))}>Hapus tahap</Button></div>
        </fieldset>)}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={steps.length >= 12} onClick={() => setSteps(old => [...old, { signerId: "", capacity: "" }])}>Tambah Penandatangan</Button>
          <Button disabled={busy || !reviewer || (canRouteOutput && steps.length === 0) || steps.some(s => !s.signerId || !s.capacity)} onClick={() => action("workflow", { reviewerId: reviewer, documentType, steps }, "put")}>{canRouteOutput ? "Tugaskan ke Akademisi" : draft ? "Simpan Alur" : "Simpan Penandatangan"}</Button>
          {draft && <Button disabled={busy || !reviewer || steps.some(s => !s.signerId || !s.capacity)} onClick={submit}>Ajukan ke {reviewerTargetLabel}</Button>}
        </div>
        <p className="text-xs text-muted-foreground">{draft ? "Pilih pemeriksa untuk langsung mengajukan. Penandatangan akademisi dapat ditentukan sekarang atau setelah TU mengunggah PDF hasil." : "TU dapat mengatur penandatangan sebelum pemeriksaan disetujui, atau mengunggah PDF hasil lalu menugaskannya ke akademisi."}</p>
      </div>}
      {canReturn && <div className="space-y-3 border-t pt-3">
        {isReviewer && <p className="text-sm">Periksa dokumen lewat Preview. Bila TU / Admin menyusun surat keluaran, unggah PDF surat sebelum menyetujui.</p>}
        <label className="block space-y-1 text-sm">Alasan perbaikan atau penolakan<textarea className="w-full rounded-md border bg-background p-2" rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <div className="flex flex-wrap gap-2">
          {isReviewer && <Button disabled={busy} onClick={() => action("review", { decision: "approve" })}>Setujui Pemeriksaan (TU / Admin)</Button>}
          <Button variant="outline" disabled={busy || !reason.trim()} onClick={() => action("review", { decision: "revise", reason })}>Minta Perbaikan</Button>
          <Button variant="destructive" disabled={busy || !reason.trim()} onClick={() => action("review", { decision: "reject", reason })}>Tolak Pengajuan</Button>
        </div>
      </div>}
      {(canPrepareAfterApproval || canRevise) && <div className="space-y-2 border-t pt-3">
        <label className="block text-sm">{canPrepareAfterApproval ? "PDF hasil TU / surat keluaran untuk ditandatangani akademisi" : "PDF versi perbaikan"}<Input type="file" accept="application/pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
        {canPrepareAfterApproval && <p className="text-xs text-muted-foreground">Unggah setelah menyetujui pemeriksaan TU. PDF permohonan awal tetap tersimpan; setelah unggah, tugaskan PDF hasil ini ke akademisi pada pengajuan yang sama.</p>}
        <Button variant="outline" disabled={busy || !file} onClick={() => upload(canPrepareAfterApproval ? "prepare-letter" : "revise")}>{canPrepareAfterApproval ? (doc.hasRequestFile ? "Ganti PDF Hasil TU" : "Unggah PDF Hasil TU") : "Buat Versi Baru"}</Button>
        {canRevise && <p className="text-xs text-muted-foreground">Versi lama tetap tersedia. Versi baru harus diajukan dan ditandatangani ulang.</p>}
      </div>}
    </CardContent>
  </Card>;
}
