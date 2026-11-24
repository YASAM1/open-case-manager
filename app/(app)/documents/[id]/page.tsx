import Link from "next/link";
import { notFound } from "next/navigation";
import { Content, PageHeader, Panel } from "@/components/Panel";
import UploadDocumentDialog from "@/components/UploadDocumentDialog";
import { SectionTitle, btnPrimary, btnSecondary } from "@/components/ui";
import { uploadNewVersion } from "@/lib/actions/documents";
import { requireUser } from "@/lib/current-user";
import { formatBytes } from "@/lib/document-rules";
import { getDocument } from "@/lib/documents";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

// A document on a matter: current version, Upload new version, and the full version history (F049).
export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const d = getDocument(id);
  if (!d) notFound();
  const { doc, matter, versions } = d;
  const current = versions[0];
  const readOnly = !!matter.archivedAt || !!doc.archivedAt;

  return (
    <Panel
      title={<>
        <Link href="/matters" className="font-normal text-muted hover:text-ink">Matters</Link>
        <span className="font-normal text-muted">  /  </span>
        <Link href={`/matters/${matter.id}`} className="font-normal text-muted hover:text-ink">{matter.name}</Link>
        <span className="font-normal text-muted">  /  </span>{doc.title}
      </>}
    >
      <Content>
        <PageHeader
          title={doc.title}
          subtitle={<>
            <Link href={`/matters/${matter.id}`} className="hover:underline">{matter.number} · {matter.name}</Link>
            {current && <> · current version v{current.version} · {current.typeLabel} · {formatBytes(current.sizeBytes)}</>}
          </>}
          actions={
            <div className="flex gap-2">
              <a href={`/documents/${doc.id}/download`} className={btnSecondary}>Download</a>
              {!readOnly && <UploadDocumentDialog action={uploadNewVersion.bind(null, doc.id)} trigger="Upload new version" title="Upload new version" triggerClassName={btnPrimary} />}
            </div>
          }
        />
        {readOnly && (
          <div role="status" className="flex items-center gap-[10px] rounded-[10px] bg-note px-[14px] py-3 text-[13px] text-ink">
            <span className="size-[7px] shrink-0 rounded-full bg-warn" aria-hidden />
            <span><strong className="font-semibold">Read-only.</strong> This matter is archived, so its documents can be viewed and downloaded but not replaced or deleted.</span>
          </div>
        )}
        <section aria-label="Version history">
          <SectionTitle>Version history</SectionTitle>
          <table className="w-full border-t border-line text-left">
            <thead>
              <tr className="h-9 border-b border-line text-[12px] font-medium text-muted">
                <th className="w-[90px] font-medium">Version</th>
                <th className="font-medium">File</th>
                <th className="w-[90px] text-right font-medium">Size</th>
                <th className="w-[180px] pl-6 font-medium">Uploaded by</th>
                <th className="w-[200px] font-medium">When</th>
                <th className="w-[90px] text-right font-medium"><span className="sr-only">Download</span></th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v, i) => (
                <tr key={v.id} data-version={v.version} className="h-11 border-b border-line-soft text-[13px] text-ink">
                  <td>
                    <span className="font-mono text-[12px]">v{v.version}</span>
                    {i === 0 && <span className="ml-2 rounded-[5px] bg-primary-soft px-[6px] py-px text-[11px] font-medium text-primary">Current</span>}
                  </td>
                  <td className="truncate">{v.fileName}</td>
                  <td className="text-right font-mono text-[12px] text-muted">{formatBytes(v.sizeBytes)}</td>
                  <td className="pl-6 text-body">{v.uploadedBy}</td>
                  <td className="font-mono text-[12px] text-muted">{formatDateTime(v.at)}</td>
                  <td className="text-right"><a href={`/documents/${doc.id}/download?v=${v.version}`} className="text-[13px] text-primary hover:underline" aria-label={`Download version ${v.version}`}>Download</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </Content>
    </Panel>
  );
}
