import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  CheckCircle2,
  Clock,
  Activity,
  ArrowRight,
  Upload,
  ShieldCheck,
  Hourglass,
  Send,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { api, apiErrorMessage } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatDate } from "@/lib/utils";
import type { DashboardStats } from "@/types";
import { toast } from "sonner";

const statCards = [
  { key: "total", label: "Total Dokumen", icon: FileText, color: "text-primary bg-primary/10" },
  {
    key: "draft",
    label: "Draft",
    icon: Clock,
    color: "text-muted-foreground bg-muted",
  },
  {
    key: "pendingBlockchain",
    label: "Menunggu Blockchain",
    icon: Hourglass,
    color: "text-warning bg-warning/10",
  },
  {
    key: "signed",
    label: "Ditandatangani",
    icon: CheckCircle2,
    color: "text-success bg-success/10",
  },
] as const;

export function DashboardPage() {
  const { user } = useAuth();
  const isStudent = user?.role === "mahasiswa";
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/dashboard/stats")
      .then(({ data }) => setData(data))
      .finally(() => setLoading(false));
  }, []);

  async function sendToApplicant(documentId: string) {
    setSendingId(documentId);
    try {
      const { data: result } = await api.post(`/documents/${documentId}/send-to-applicant`);
      setData((current) => current ? {
        ...current,
        recentDocuments: current.recentDocuments.map((doc) => doc._id === documentId
          ? { ...doc, sentToApplicantAt: result.sentToApplicantAt }
          : doc),
      } : current);
      toast.success("PDF final berhasil dikirim ke pengaju");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Gagal mengirim PDF final ke pengaju"));
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {isStudent
              ? "Ajukan dokumen akademik (seperti Surat Keterangan Kuliah) ke TU atau Admin dan pantau status pengesahannya."
              : "Ringkasan dokumen akademik dan aktivitas penandatanganan blockchain Anda."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/verify">
              <ShieldCheck className="mr-1.5 h-4 w-4" /> Verifikasi
            </Link>
          </Button>
          <Button asChild>
            <Link to="/upload">
              <Upload className="mr-1.5 h-4 w-4" /> {isStudent ? "Ajukan Dokumen" : "Upload Dokumen"}
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((c) => (
          <Card key={c.key} className="card-hover">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{c.label}</p>
                {loading ? (
                  <Skeleton className="mt-2 h-8 w-14" />
                ) : (
                  <p className="mt-1 text-2xl font-bold">{data?.stats[c.key] ?? 0}</p>
                )}
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${c.color}`}>
                <c.icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Dokumen Terbaru</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/documents">
                Lihat semua <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              [...Array(4)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
            ) : data?.recentDocuments.length ? (
              data.recentDocuments.map((d) => (
                <div key={d._id} className="flex items-center gap-2 rounded-lg border p-3 transition-colors hover:bg-accent/40">
                  <Link to={`/documents/${d._id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{d.namaDokumen}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(d.createdAt)}</p>
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                  </Link>
                  {user?.role === "admin" && d.status === "SIGNED" && !d.sentToApplicantAt && (
                    <Button size="sm" onClick={() => sendToApplicant(d._id)} disabled={sendingId === d._id}>
                      {sendingId === d._id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                      Kirim ke Pengaju
                    </Button>
                  )}
                </div>
              ))
            ) : (
              <EmptyHint />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-primary" /> Aktivitas Terbaru
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              [...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)
            ) : data?.recentActivity.length ? (
              data.recentActivity.map((a) => (
                <div key={a._id} className="flex gap-3">
                  <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="text-sm leading-tight">{a.aktivitas}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(a.timestamp)}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Belum ada aktivitas.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyHint() {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <FileText className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Belum ada dokumen. Mulai dengan mengunggah.</p>
      <Button asChild size="sm">
        <Link to="/upload">
          <Upload className="mr-1.5 h-4 w-4" /> Upload Dokumen
        </Link>
      </Button>
    </div>
  );
}
