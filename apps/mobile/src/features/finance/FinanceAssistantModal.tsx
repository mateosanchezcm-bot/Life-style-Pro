import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { formatPENMinor } from '@lsp/shared';
import { theme } from '@/theme';
import { createFinanceTransaction, recordFinanceDebtPayment } from './api';
import { askFinanceAssistant, type AssistantProposal, type ChatTurn } from './financeAssistant';

type Props = { visible: boolean; onClose: () => void; onSaved: () => Promise<void> };
type Message = ChatTurn & { proposal?: AssistantProposal | null; notice?: string | null };

export function FinanceAssistantModal({ visible, onClose, onSaved }: Props) {
  const [consented, setConsented] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setDraft('');
    const history = messages.map(({ role, text: turn }) => ({ role, text: turn }));
    setMessages((old) => [...old, { role: 'user', text }]);
    try {
      const reply = await askFinanceAssistant(text, history);
      setMessages((old) => [
        ...old,
        { role: 'assistant', text: reply.reply, proposal: reply.proposal, notice: reply.notice },
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo contactar el asistente.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = (proposal: AssistantProposal, index: number) => {
    const summary =
      proposal.type === 'transaction'
        ? `${proposal.kind === 'income' ? 'Ingreso' : 'Gasto'} de ${formatPENMinor(proposal.amountMinor)} en ${proposal.categoryName} · ${proposal.accountName} · ${proposal.occurredOn}`
        : `Pago de ${formatPENMinor(proposal.amountMinor)} a la deuda con ${proposal.counterparty} · ${proposal.occurredOn}`;
    Alert.alert('Confirmar operación', summary, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Guardar',
        onPress: () =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              const idempotencyKey = Crypto.randomUUID();
              if (proposal.type === 'transaction')
                await createFinanceTransaction({
                  idempotencyKey,
                  kind: proposal.kind,
                  accountId: proposal.accountId,
                  destinationAccountId: null,
                  categoryId: proposal.categoryId,
                  amountMinor: proposal.amountMinor,
                  occurredOn: proposal.occurredOn,
                  note: proposal.note,
                });
              else
                await recordFinanceDebtPayment({
                  idempotencyKey,
                  debtId: proposal.debtId,
                  amountMinor: proposal.amountMinor,
                  occurredOn: proposal.occurredOn,
                  note: '',
                });
              setMessages((old) =>
                old.map((item, i) =>
                  i === index ? { ...item, proposal: null, notice: 'Operación guardada.' } : item,
                ),
              );
              await onSaved();
            } catch {
              setError('No se pudo guardar la operación. Revisa los datos e inténtalo de nuevo.');
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView edges={['top', 'bottom']} style={ui.safe}>
        <View style={ui.header}>
          <Text style={ui.title}>Asistente financiero</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            style={ui.close}
          >
            <Text style={ui.closeText}>×</Text>
          </Pressable>
        </View>
        {!consented ? (
          <View style={ui.body}>
            <Text style={ui.text}>
              El asistente usa Gemini (Google) para interpretar tus mensajes. Para responder se
              envían tus nombres de cuentas, categorías y deudas, y los totales de los últimos 3
              meses. No se envían notas de movimientos ni se guarda la conversación.
            </Text>
            <Text style={ui.muted}>
              Las cifras las calcula LIFE STYLE PRO, no la IA. Nada se registra sin que lo
              confirmes. No es asesoría financiera profesional.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConsented(true)}
              style={ui.primary}
            >
              <Text style={ui.primaryText}>Entendido, continuar</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <ScrollView contentContainerStyle={ui.body} keyboardShouldPersistTaps="handled">
              {messages.length === 0 ? (
                <Text style={ui.muted}>
                  Prueba: “Gasté 25.50 en almuerzo”, “¿Cuánto gasté este mes?” o “¿Cómo quedaría mi
                  saldo en 6 meses?”.
                </Text>
              ) : null}
              {messages.map((item, index) => (
                <View key={index} style={[ui.bubble, item.role === 'user' ? ui.mine : ui.theirs]}>
                  <Text style={ui.text}>{item.text}</Text>
                  {item.notice ? <Text style={ui.muted}>{item.notice}</Text> : null}
                  {item.proposal ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => confirm(item.proposal!, index)}
                      style={ui.primary}
                    >
                      <Text style={ui.primaryText}>Revisar y confirmar</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {busy ? <Text style={ui.muted}>Pensando…</Text> : null}
              {error ? (
                <Text accessibilityRole="alert" style={ui.error}>
                  {error}
                </Text>
              ) : null}
            </ScrollView>
            <View style={ui.composer}>
              <TextInput
                accessibilityLabel="Mensaje para el asistente"
                value={draft}
                onChangeText={setDraft}
                placeholder="Escribe una operación o pregunta"
                maxLength={500}
                style={ui.input}
                onSubmitEditing={() => void send()}
              />
              <Pressable
                accessibilityRole="button"
                disabled={busy || !draft.trim()}
                onPress={() => void send()}
                style={ui.primary}
              >
                <Text style={ui.primaryText}>Enviar</Text>
              </Pressable>
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const ui = {
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  header: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  title: { color: theme.colors.ink, fontSize: 20, fontWeight: '800' as const },
  close: { padding: 8 },
  closeText: { color: theme.colors.muted, fontSize: 24 },
  body: { padding: 18, gap: 12 },
  text: { color: theme.colors.ink, fontSize: 13, lineHeight: 19 },
  muted: { color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  error: { color: theme.colors.danger, fontSize: 11 },
  bubble: { padding: 12, gap: 8, borderRadius: 14, maxWidth: '88%' as const },
  mine: { alignSelf: 'flex-end' as const, backgroundColor: theme.colors.primarySoft },
  theirs: {
    alignSelf: 'flex-start' as const,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  primary: {
    alignItems: 'center' as const,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
  },
  primaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' as const },
  composer: { flexDirection: 'row' as const, gap: 8, padding: 12 },
  input: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    color: theme.colors.ink,
    backgroundColor: theme.colors.surface,
    fontSize: 13,
  },
} as const;
