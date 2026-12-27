import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { API_BASE_URL } from '../services/api';
import { COLORS } from '../theme/colors';

interface InvoiceViewerModalProps {
  invoicePath: string | null;
  title?: string;
  onClose: () => void;
}

export function InvoiceViewerModal({
  invoicePath,
  title = 'Tax Invoice (A4)',
  onClose,
}: InvoiceViewerModalProps) {
  if (!invoicePath) return null;

  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const fullUrl = invoicePath.startsWith('http') ? invoicePath : `${origin}${invoicePath}`;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.sub}>In-App A4 Tax Invoice · TankerSeva</Text>
            </View>
            <Pressable
              style={styles.dlBtn}
              onPress={() => void Linking.openURL(fullUrl)}
            >
              <Ionicons name="download-outline" size={16} color="#FFFFFF" />
              <Text style={styles.dlTxt}>PDF</Text>
            </Pressable>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.primary} />
            </Pressable>
          </View>

          <View style={styles.webWrap}>
            {Platform.OS === 'web' ? (
              <iframe
                src={fullUrl}
                title={title}
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            ) : (
              <WebView
                source={{ uri: fullUrl }}
                style={{ flex: 1, backgroundColor: '#F4F7FA' }}
                scalesPageToFit
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.loader}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                    <Text style={styles.loaderTxt}>Loading A4 Invoice...</Text>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  sub: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  dlTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webWrap: { flex: 1, backgroundColor: '#F4F7FA' },
  loader: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F7FA',
    gap: 8,
  },
  loaderTxt: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
});
