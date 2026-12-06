import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function MobileSupportScreen() {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const { data } = useQuery({
    queryKey: ['mobile-support-tickets'],
    queryFn: () => customerApi.support.listMyTickets(),
  });

  const createMutation = useMutation({
    mutationFn: () => customerApi.support.createTicket({ category: 'DELIVERY', subject, description }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['mobile-support-tickets'] });
    },
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Support Tickets</Text>
      <ScreenCard>
        <TextInput value={subject} onChangeText={setSubject} placeholder="Subject" style={styles.input} />
        <TextInput value={description} onChangeText={setDescription} placeholder="Describe issue..." multiline style={styles.input} />
        <PrimaryButton label="Submit Ticket" onPress={() => subject && description && createMutation.mutate()} />
      </ScreenCard>

      {(data?.data ?? []).map((t) => (
        <ScreenCard key={t.id}>
          <Text style={{ fontWeight: '700' }}>{t.subject}</Text>
          <Text style={{ fontSize: 12, color: COLORS.primary }}>{t.status} · {t.ticketCode}</Text>
        </ScreenCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10 },
});
