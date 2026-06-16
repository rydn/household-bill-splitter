import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Link, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { analyzeBill, type PickedImage } from "../lib/api";
import { processSlipImage } from "../lib/image";
import { setCurrentBill } from "../lib/session";
import { colors, spacing } from "../lib/theme";

export default function CaptureScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [image, setImage] = useState<PickedImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPicked(result: ImagePicker.ImagePickerResult) {
    if (result.canceled || result.assets.length === 0) return;
    const a = result.assets[0];
    setError(null);
    setProcessing(true);
    try {
      // Resize + re-encode the (cropped) capture for a faster, cleaner upload.
      const processed = await processSlipImage(a.uri, a.width, a.height);
      setImage(processed);
    } catch {
      setImage({
        uri: a.uri,
        mimeType: a.mimeType,
        fileName: a.fileName ?? undefined,
      });
    } finally {
      setProcessing(false);
    }
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Camera permission is required to take a photo.");
      return;
    }
    await onPicked(
      await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.9,
        base64: false,
      })
    );
  }

  async function pickFromLibrary() {
    await onPicked(
      await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.9,
        base64: false,
      })
    );
  }

  async function analyze() {
    if (!image) return;
    setLoading(true);
    setError(null);
    try {
      const { bill } = await analyzeBill(image);
      if (bill.items.length === 0) {
        setError("No line items were detected. Try a clearer photo.");
        return;
      }
      setCurrentBill(bill);
      router.push("/review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <Text style={styles.heading}>Snap a till slip</Text>
      <Text style={styles.subtle}>
        Take or choose a photo of your receipt, then crop to just the slip.
        We&apos;ll extract the items so you can split them between Ryan and Jo.
      </Text>

      <View style={styles.preview}>
        {processing ? (
          <ActivityIndicator color={colors.primary} />
        ) : image ? (
          <Image
            source={{ uri: image.uri }}
            style={styles.previewImage}
            resizeMode="contain"
          />
        ) : (
          <Text style={styles.previewEmpty}>No photo selected</Text>
        )}
      </View>

      <View style={styles.row}>
        <Pressable
          style={[styles.button, styles.secondary]}
          onPress={takePhoto}
          disabled={loading || processing}
        >
          <Text style={styles.secondaryText}>Take photo</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.secondary]}
          onPress={pickFromLibrary}
          disabled={loading || processing}
        >
          <Text style={styles.secondaryText}>Choose photo</Text>
        </Pressable>
      </View>

      <Pressable
        style={[
          styles.button,
          styles.primary,
          (!image || loading || processing) && styles.disabled,
        ]}
        onPress={analyze}
        disabled={!image || loading || processing}
      >
        {loading ? (
          <ActivityIndicator color={colors.primaryText} />
        ) : (
          <Text style={styles.primaryText}>Analyze receipt</Text>
        )}
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Link href="/settings" style={styles.settingsLink}>
        Settings &amp; Google connection
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.md,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  heading: { fontSize: 22, fontWeight: "700", color: colors.text },
  subtle: { color: colors.muted, lineHeight: 20 },
  preview: {
    height: 280,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  previewImage: { width: "100%", height: "100%" },
  previewEmpty: { color: colors.muted },
  row: { flexDirection: "row", gap: spacing.md },
  button: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primary, flex: 0 },
  primaryText: { color: colors.primaryText, fontWeight: "700", fontSize: 16 },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  error: { color: colors.danger, marginTop: spacing.sm },
  settingsLink: {
    color: colors.primary,
    textAlign: "center",
    marginTop: spacing.lg,
    fontWeight: "600",
  },
});
