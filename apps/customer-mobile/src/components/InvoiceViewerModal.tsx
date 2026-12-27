import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  ActivityIndicator,
  Alert,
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
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const fullUrl = invoicePath
    ? invoicePath.startsWith('http')
      ? invoicePath
      : `${origin}${invoicePath}`
    : '';

  useEffect(() => {
    if (!fullUrl) {
      setHtmlContent(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(fullUrl)
      .then((res) => res.text())
      .then((html) => {
        if (active) setHtmlContent(html);
      })
      .catch(() => {
        if (active) setHtmlContent(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fullUrl]);

  if (!invoicePath) return null;

  const handleDownloadPdf = async () => {
    if (!htmlContent) {
      Alert.alert('Invoice', 'Please wait for the invoice to finish loading.');
      return;
    }
    try {
      setDownloading(true);
      if (Platform.OS === 'web') {
        await Print.printAsync({ html: htmlContent });
        return;
      }
      const { uri } = await Print.printToFileAsync({ html: htmlContent });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Save TankerSeva Tax Invoice PDF',
          UTI: 'com.adobe.pdf',
        });
      } else {
        await Print.printAsync({ html: htmlContent });
      }
    } catch (err) {
      Alert.alert('Download PDF', err instanceof Error ? err.message : 'Unable to export PDF');
    } finally {
      setDownloading(false);
    }
  };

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
              style={[styles.dlBtn, downloading && { opacity: 0.6 }]}
              disabled={downloading || loading}
              onPress={() => void handleDownloadPdf()}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.dlTxt}>Download PDF</Text>
                </>
              )}
            </Pressable>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.primary} />
            </Pressable>
          </View>

          <View style={styles.webWrap}>
            {loading ? (
              <View style={styles.loader}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loaderTxt}>Loading A4 Invoice...</Text>
              </View>
            ) : Platform.OS === 'web' ? (
              <iframe
                srcDoc={htmlContent ?? ''}
                title={title}
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            ) : htmlContent ? (
              <WebView
                source={{ html: htmlContent, baseUrl: origin }}
                style={{ flex: 1, backgroundColor: '#FFFFFF' }}
                scalesPageToFit
                javaScriptEnabled
              />
            ) : (
              <View style={styles.loader}>
                <Text style={styles.loaderTxt}>Unable to load invoice.</Text>
              </View>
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
  webWrap: { flex: 1, backgroundColor: '#FFFFFF' },
  loader: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  loaderTxt: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
});
