import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import type { Money } from '@b2b/pricing';
import type { ClientProposal } from '@b2b/proposal';

const money = (m: Money | null): string =>
  m ? new Intl.NumberFormat('en-IE', { style: 'currency', currency: m.currency }).format(m.amount / 100) : 'On request';

// React-PDF document (PLAN.md gate D4). Renders only the ClientProposal, which by
// type carries no net cost or markup — the PDF cannot leak margin either.
export function ProposalDocument({ proposal }: { proposal: ClientProposal }) {
  const accent = proposal.meta.branding.accentColor;
  const s = StyleSheet.create({
    page: { padding: 48, fontSize: 11, color: '#15202b', fontFamily: 'Helvetica' },
    logo: { color: accent, fontSize: 12, fontFamily: 'Helvetica-Bold', letterSpacing: 2 },
    title: { fontSize: 22, marginTop: 10, fontFamily: 'Helvetica-Bold' },
    dates: { color: '#5b6b7b', marginTop: 4 },
    summary: { color: '#3a4a5a', marginTop: 12, lineHeight: 1.4 },
    hr: { borderBottomWidth: 2, borderBottomColor: accent, marginTop: 16, marginBottom: 20 },
    dayLabel: { color: '#fff', backgroundColor: accent, alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8, fontSize: 10, fontFamily: 'Helvetica-Bold', marginBottom: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#eef2f5' },
    itemTitle: { fontFamily: 'Helvetica-Bold' },
    sub: { color: '#7a8a9a', fontSize: 9, marginTop: 2 },
    price: { fontFamily: 'Helvetica-Bold' },
    section: { marginBottom: 18 },
    totalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 2, borderTopColor: '#15202b', marginTop: 8, paddingTop: 12 },
    totalLabel: { fontSize: 14, fontFamily: 'Helvetica-Bold' },
    totalValue: { fontSize: 16, color: accent, fontFamily: 'Helvetica-Bold' },
    disclaimer: { color: '#7a8a9a', fontSize: 9, marginTop: 8 },
    footer: { color: '#9aa8b6', fontSize: 9, marginTop: 36 },
  });

  return (
    <Document>
      <Page size="A4" style={s.page}>
        <Text style={s.logo}>{proposal.meta.branding.logoText ?? proposal.meta.branding.agencyName}</Text>
        <Text style={s.title}>{proposal.meta.title}</Text>
        {proposal.meta.dateFrom && (
          <Text style={s.dates}>
            {proposal.meta.dateFrom}
            {proposal.meta.dateTo ? ` – ${proposal.meta.dateTo}` : ''}
          </Text>
        )}
        {proposal.meta.summary && <Text style={s.summary}>{proposal.meta.summary}</Text>}
        <View style={s.hr} />

        {proposal.days.map((day) => (
          <View key={day.dayIndex} style={s.section}>
            <Text style={s.dayLabel}>Day {day.dayIndex + 1}</Text>
            {day.items.map((item, idx) => (
              <View key={idx} style={s.row}>
                <View>
                  <Text style={s.itemTitle}>{item.title}</Text>
                  {item.subtitle ? <Text style={s.sub}>{item.subtitle}</Text> : null}
                </View>
                <Text style={s.price}>{money(item.price)}</Text>
              </View>
            ))}
          </View>
        ))}

        <View style={s.totalRow}>
          <Text style={s.totalLabel}>Total</Text>
          <Text style={s.totalValue}>{proposal.totals.complete ? money(proposal.totals.total) : 'On request'}</Text>
        </View>
        <Text style={s.disclaimer}>Prices per the package above, subject to availability at the time of booking.</Text>
        <Text style={s.footer}>Prepared by {proposal.meta.branding.agencyName}.</Text>
      </Page>
    </Document>
  );
}
