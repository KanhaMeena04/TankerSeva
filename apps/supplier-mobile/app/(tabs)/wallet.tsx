import { useQuery } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function SupplierWalletScreen() {
  const { data: walletRes } = useQuery({
    queryKey: ['sup-wallet'],
    queryFn: () => supplierApi.suppliers.getWallet(),
  });

  const { data: settlementsRes } = useQuery({
    queryKey: ['sup-settlements'],
    queryFn: () => supplierApi.suppliers.listSettlements(),
  });

  const account = walletRes?.data.account;
  const txs = walletRes?.data.transactions ?? [];
  const settlements = settlementsRes?.data ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.grid}>
        <Card style={styles.box}>
          <Text style={styles.label}>Pending Earnings</Text>
          <Text style={styles.val}>{formatCurrencyMinor(account?.pendingBalanceMinor ?? 0)}</Text>
        </Card>
        <Card style={styles.box}>
          <Text style={styles.label}>Available Balance</Text>
          <Text style={[styles.val, { color: COLORS.accent }]}>
            {formatCurrencyMinor(account?.availableBalanceMinor ?? 0)}
          </Text>
        </Card>
        <Card style={styles.box}>
          <Text style={styles.label}>On-Hold Balance</Text>
          <Text style={styles.val}>{formatCurrencyMinor(account?.onHoldBalanceMinor ?? 0)}</Text>
        </Card>
        <Card style={styles.box}>
          <Text style={styles.label}>Paid / Settled</Text>
          <Text style={styles.val}>{formatCurrencyMinor(account?.settledTotalMinor ?? 0)}</Text>
        </Card>
      </View>

      <Card>
        <Text style={styles.label}>Direct Cash/UPI Pending Reconciliation</Text>
        <Text style={styles.val}>
          {formatCurrencyMinor(account?.directCashPendingReconciliationMinor ?? 0)}
        </Text>
      </Card>

      <Text style={styles.heading}>Wallet Ledger Transactions</Text>
      {txs.map((t) => (
        <Card key={t.id}>
          <View style={styles.rowBetween}>
            <Text style={styles.txTitle}>{t.transactionType.replace(/_/g, ' ')}</Text>
            <Text style={{ fontWeight: '800', color: t.direction === 'CREDIT' ? COLORS.accent : COLORS.danger }}>
              {t.direction === 'CREDIT' ? '+' : '-'}{formatCurrencyMinor(t.amountMinor)}
            </Text>
          </View>
          <Text style={styles.sub}>{t.description}</Text>
        </Card>
      ))}

      <Text style={styles.heading}>Settlement Batches</Text>
      {settlements.map((s) => (
        <Card key={s.batchCode}>
          <View style={styles.rowBetween}>
            <Text style={styles.txTitle}>{s.batchCode}</Text>
            <Text style={styles.status}>{s.status}</Text>
          </View>
          <Text style={styles.sub}>Net Payable: {formatCurrencyMinor(s.netPayableMinor)}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  box: { width: '48%' },
  label: { fontSize: 12, color: COLORS.muted },
  val: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  heading: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginVertical: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  txTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  status: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
});
