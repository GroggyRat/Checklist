import "server-only";

import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { BRAND } from "@/lib/brand";

export type PdfData = {
  siteName: string;
  siteAddress: string | null;
  cleanerName: string;
  cleanerPhone: string;
  workDate: string;
  status: string;
  submitted: string;
  items: Array<{ label: string; done: boolean; note: string | null }>;
  generalNotes: string | null;
  signature: Buffer | null;
  generatedAt: string;
};

const s = StyleSheet.create({
  page: { padding: 36, paddingBottom: 54, fontSize: 10, fontFamily: "Helvetica", color: "#111827" },
  header: { backgroundColor: BRAND.navy, color: "#ffffff", padding: 14, marginBottom: 14, borderRadius: 4 },
  appName: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  sub: { fontSize: 10, color: "#cbd5e1", marginTop: 2 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", color: BRAND.navy, marginBottom: 6, marginTop: 12 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap" },
  metaCell: { width: "50%", marginBottom: 6 },
  metaLabel: { fontSize: 8, color: "#6b7280", textTransform: "uppercase" },
  metaValue: { fontSize: 10.5 },
  itemRow: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb" },
  itemIcon: { width: 18, paddingTop: 1 },
  itemText: { flex: 1 },
  itemNote: { color: "#374151", fontSize: 9, marginTop: 2 },
  box: { borderWidth: 0.5, borderColor: "#d1d5db", borderRadius: 3, padding: 8 },
  sig: { width: 220, height: 90, objectFit: "contain" },
  declaration: { fontSize: 9, color: "#374151", marginBottom: 6 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    fontSize: 8,
    color: "#6b7280",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

// Helvetica has no ✓/✗ glyphs, so draw them.
function Tick() {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24">
      <Path d="M4 12l5 5L20 6" stroke="#15803d" strokeWidth={3.2} fill="none" />
    </Svg>
  );
}

function Cross() {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24">
      <Path d="M5 5L19 19M19 5L5 19" stroke="#b91c1c" strokeWidth={3.2} fill="none" />
    </Svg>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.metaCell}>
      <Text style={s.metaLabel}>{label}</Text>
      <Text style={s.metaValue}>{value || "—"}</Text>
    </View>
  );
}

export function EodDocument({ d }: { d: PdfData }) {
  const done = d.items.filter((i) => i.done).length;
  return (
    <Document title={`EOD ${d.siteName} ${d.workDate}`} author={BRAND.appName} creator={BRAND.appName}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.appName}>{BRAND.appName}</Text>
          <Text style={s.sub}>{BRAND.company} · End-of-day cleaning checklist</Text>
        </View>

        <View style={s.metaGrid}>
          <Meta label="Site" value={d.siteAddress ? `${d.siteName} — ${d.siteAddress}` : d.siteName} />
          <Meta label="Date (Pacific Time)" value={d.workDate} />
          <Meta label="Cleaner" value={d.cleanerPhone ? `${d.cleanerName} (${d.cleanerPhone})` : d.cleanerName} />
          <Meta label="Status" value={d.status} />
          <Meta label="Submitted" value={d.submitted} />
          <Meta label="Items done" value={`${done} / ${d.items.length}`} />
        </View>

        <Text style={s.h2}>Checklist</Text>
        {d.items.length === 0 ? <Text>No checklist items.</Text> : null}
        {d.items.map((item, i) => (
          <View key={i} style={s.itemRow} wrap={false}>
            <View style={s.itemIcon}>{item.done ? <Tick /> : <Cross />}</View>
            <View style={s.itemText}>
              <Text>{item.label}</Text>
              {item.note ? <Text style={s.itemNote}>Note: {item.note}</Text> : null}
            </View>
          </View>
        ))}

        <Text style={s.h2}>Issues to report</Text>
        <View style={s.box}>
          <Text>{d.generalNotes?.trim() ? d.generalNotes : "None reported."}</Text>
        </View>

        <View wrap={false}>
          <Text style={s.h2}>Signature</Text>
          <Text style={s.declaration}>
            I confirm this checklist is a true record of the work done at {d.siteName} on {d.workDate}.
            {d.status === "Submitted" ? ` Submitted ${d.submitted} (Pacific Time). Submitted checklists are final and can’t be changed.` : ""}
          </Text>
          <View style={s.box}>
            {d.signature ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image, not an HTML img
              <Image style={s.sig} src={{ data: d.signature, format: "png" }} />
            ) : (
              <Text>Not signed.</Text>
            )}
            <Text style={{ marginTop: 4 }}>{d.cleanerName}</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>Generated {d.generatedAt} (Pacific Time)</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
