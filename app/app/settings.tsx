import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { authStartUrl, fetchAuthStatus } from "../lib/api";
import { colors, spacing } from "../lib/theme";
import type { SharedSpreadsheet, UserAuthState } from "../lib/types";

WebBrowser.maybeCompleteAuthSession();

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [users, setUsers] = useState<UserAuthState[]>([]);
  const [spreadsheet, setSpreadsheet] = useState<SharedSpreadsheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetchAuthStatus();
      setUsers(res.users);
      setSpreadsheet(res.spreadsheet);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Refresh whenever the screen regains focus (e.g. returning from OAuth).
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  async function connect(userId: string) {
    setBusy(userId);
    setError(null);
    try {
      const redirectUrl = Linking.createURL("settings");
      await WebBrowser.openAuthSessionAsync(authStartUrl(userId), redirectUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect.");
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const anyConnected = users.some((u) => u.connected);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <Text style={styles.subtle}>
        Ryan and Jo each connect their own Google account. Expenses are logged
        into one shared household spreadsheet.
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* Shared spreadsheet */}
      <View style={styles.card}>
        <Text style={styles.label}>Shared spreadsheet</Text>
        <Text style={styles.sheetName}>
          {spreadsheet?.name ??
            (anyConnected ? "Couldn't read sheet — check access" : "Connect to view")}
        </Text>
        <Text style={styles.hint}>
          Both accounts must have edit access to this sheet.
        </Text>
      </View>

      {/* Per-user connection */}
      {users.map((u) => (
        <View key={u.id} style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.name}>{u.name}</Text>
            <View
              style={[
                styles.badge,
                u.connected ? styles.badgeOn : styles.badgeOff,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  u.connected ? styles.badgeTextOn : styles.badgeTextOff,
                ]}
              >
                {u.connected ? "Connected" : "Not connected"}
              </Text>
            </View>
          </View>

          {u.email ? <Text style={styles.subtle}>{u.email}</Text> : null}

          <Pressable
            style={[styles.button, u.connected ? styles.secondary : styles.primary]}
            onPress={() => connect(u.id)}
            disabled={busy === u.id}
          >
            {busy === u.id ? (
              <ActivityIndicator
                color={u.connected ? colors.text : colors.primaryText}
              />
            ) : (
              <Text style={u.connected ? styles.secondaryText : styles.primaryText}>
                {u.connected ? "Reconnect Google" : "Connect Google"}
              </Text>
            )}
          </Pressable>
        </View>
      ))}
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
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  subtle: { color: colors.muted, lineHeight: 20 },
  hint: { color: colors.muted, fontSize: 12, marginTop: spacing.xs },
  error: { color: colors.danger },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  name: { fontSize: 18, fontWeight: "700", color: colors.text },
  badge: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: 999 },
  badgeOn: { backgroundColor: "#dcfce7" },
  badgeOff: { backgroundColor: "#f3f4f6" },
  badgeText: { fontSize: 12, fontWeight: "700" },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.muted },
  label: { color: colors.muted, fontWeight: "600", fontSize: 13 },
  sheetName: { color: colors.text, fontWeight: "700", fontSize: 16 },
  button: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primary },
  primaryText: { color: colors.primaryText, fontWeight: "700" },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontWeight: "600" },
});
