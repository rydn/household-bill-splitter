import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchAuthStatus, submitExpense } from "../lib/api";
import { formatMoney } from "../lib/format";
import { PEOPLE } from "../lib/people";
import { clearCurrentBill, getCurrentBill } from "../lib/session";
import { colors, spacing } from "../lib/theme";
import { computeTotals, equalSplit, round2 } from "../lib/totals";
import type { Assignments, Expense, SplitMode, UserAuthState } from "../lib/types";

function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bill = getCurrentBill();

  const [store, setStore] = useState(bill?.merchant ?? "");
  const [category, setCategory] = useState(bill?.category ?? "Groceries");
  const [mode, setMode] = useState<SplitMode>("equal");
  const [assignments, setAssignments] = useState<Assignments>({});
  const [logAs, setLogAs] = useState<string | null>(null);
  const [users, setUsers] = useState<UserAuthState[]>([]);
  const [sheetName, setSheetName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthStatus()
      .then((res) => {
        setUsers(res.users);
        setSheetName(res.spreadsheet.name);
        const ready = res.users.find((u) => u.connected);
        setLogAs((prev) => prev ?? ready?.id ?? null);
      })
      .catch(() => {
        // Surface in the confirm section instead of blocking the review UI.
      });
  }, []);

  const currency = bill?.currency ?? "ZAR";
  const totals = useMemo(
    () => (bill ? computeTotals(bill, PEOPLE, assignments) : null),
    [bill, assignments]
  );

  // Per-person shares depending on the selected split mode.
  const shares = useMemo(() => {
    if (!bill) return { ryan: 0, jo: 0 };
    if (mode === "equal") return equalSplit(bill.total);
    const ryan = totals?.perPerson.find((p) => p.person.id === "ryan")?.subtotal ?? 0;
    const jo = totals?.perPerson.find((p) => p.person.id === "jo")?.subtotal ?? 0;
    return { ryan: round2(ryan), jo: round2(jo) };
  }, [bill, mode, totals]);

  if (done) {
    return (
      <View style={styles.center}>
        <Text style={styles.successBig}>✓</Text>
        <Text style={styles.heading}>Expense saved</Text>
        <Text style={styles.subtle}>{done}</Text>
        <Pressable
          style={[styles.button, styles.primary]}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.primaryText}>Capture another</Text>
        </Pressable>
      </View>
    );
  }

  if (!bill) {
    return (
      <View style={styles.center}>
        <Text style={styles.subtle}>No receipt to review.</Text>
        <Pressable
          style={[styles.button, styles.primary]}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.primaryText}>Back to capture</Text>
        </Pressable>
      </View>
    );
  }

  function toggleAssignee(itemId: string, personId: string) {
    setAssignments((prev) => {
      const current = prev[itemId] ?? [];
      const next = current.includes(personId)
        ? current.filter((p) => p !== personId)
        : [...current, personId];
      return { ...prev, [itemId]: next };
    });
  }

  const expenseTotal =
    mode === "equal" ? round2(bill.total) : round2(shares.ryan + shares.jo);
  const unassigned = totals?.unassigned ?? 0;
  const hasRemainder = mode === "assign" && unassigned > 0.005;

  const selectedUser = users.find((u) => u.id === logAs);
  const canSubmit =
    !submitting &&
    !hasRemainder &&
    store.trim().length > 0 &&
    expenseTotal > 0 &&
    Boolean(selectedUser?.connected);

  async function confirm() {
    if (!selectedUser) {
      setError("Select who is logging this expense.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const expense: Expense = {
      date: todayIso(),
      store: store.trim(),
      total: expenseTotal,
      ryan: shares.ryan,
      jo: shares.jo,
      category: category.trim() || "Other",
    };
    try {
      const { tab } = await submitExpense(selectedUser.id, expense);
      clearCurrentBill();
      setDone(`Saved to ${tab}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the expense.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      {/* Store + category */}
      <View style={styles.card}>
        <Text style={styles.label}>Store</Text>
        <TextInput
          style={styles.input}
          value={store}
          onChangeText={setStore}
          placeholder="e.g. Woolworths"
          placeholderTextColor={colors.muted}
        />
        <Text style={[styles.label, { marginTop: spacing.md }]}>Category</Text>
        <TextInput
          style={styles.input}
          value={category}
          onChangeText={setCategory}
          placeholder="e.g. Groceries"
          placeholderTextColor={colors.muted}
        />
      </View>

      {/* Split mode toggle */}
      <View style={styles.segment}>
        <Pressable
          style={[styles.segmentBtn, mode === "equal" && styles.segmentActive]}
          onPress={() => setMode("equal")}
        >
          <Text style={[styles.segmentText, mode === "equal" && styles.segmentTextActive]}>
            Split equally
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, mode === "assign" && styles.segmentActive]}
          onPress={() => setMode("assign")}
        >
          <Text style={[styles.segmentText, mode === "assign" && styles.segmentTextActive]}>
            Assign items
          </Text>
        </Pressable>
      </View>

      {/* Items */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {bill.items.length} item{bill.items.length === 1 ? "" : "s"}
        </Text>
        {bill.items.map((item) => {
          const assignees = assignments[item.id] ?? [];
          return (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemMeta}>
                  {item.quantity} × {formatMoney(item.unitPrice, currency)}
                </Text>
              </View>
              <Text style={styles.itemPrice}>
                {formatMoney(item.totalPrice, currency)}
              </Text>
              {mode === "assign" ? (
                <View style={styles.chips}>
                  {PEOPLE.map((p) => {
                    const on = assignees.includes(p.id);
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => toggleAssignee(item.id, p.id)}
                        style={[
                          styles.chip,
                          on && {
                            backgroundColor:
                              p.id === "ryan" ? colors.ryan : colors.jo,
                            borderColor: p.id === "ryan" ? colors.ryan : colors.jo,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>
                          {p.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Totals */}
      <View style={styles.card}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>
            {formatMoney(expenseTotal, currency)}
          </Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={[styles.personLabel, { color: colors.ryan }]}>Ryan</Text>
          <Text style={styles.personValue}>{formatMoney(shares.ryan, currency)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={[styles.personLabel, { color: colors.jo }]}>Jo</Text>
          <Text style={styles.personValue}>{formatMoney(shares.jo, currency)}</Text>
        </View>
        {hasRemainder ? (
          <Text style={styles.warn}>
            {formatMoney(unassigned, currency)} unassigned — assign every item to
            continue.
          </Text>
        ) : null}
      </View>

      {/* Log as */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Log as</Text>
        <View style={styles.segment}>
          {PEOPLE.map((p) => {
            const u = users.find((x) => x.id === p.id);
            const ready = Boolean(u?.connected);
            const active = logAs === p.id;
            return (
              <Pressable
                key={p.id}
                style={[styles.segmentBtn, active && styles.segmentActive]}
                onPress={() => ready && setLogAs(p.id)}
                disabled={!ready}
              >
                <Text
                  style={[
                    styles.segmentText,
                    active && styles.segmentTextActive,
                    !ready && styles.segmentTextDisabled,
                  ]}
                >
                  {p.name}
                  {ready ? "" : " (not connected)"}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {!selectedUser?.connected ? (
          <Pressable onPress={() => router.push("/settings")}>
            <Text style={styles.settingsLink}>
              Connect Google in Settings →
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.subtle}>
            → {sheetName ?? "shared spreadsheet"}
          </Text>
        )}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.button, styles.primary, !canSubmit && styles.disabled]}
        onPress={confirm}
        disabled={!canSubmit}
      >
        {submitting ? (
          <ActivityIndicator color={colors.primaryText} />
        ) : (
          <Text style={styles.primaryText}>Confirm &amp; save</Text>
        )}
      </Pressable>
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  heading: { fontSize: 22, fontWeight: "700", color: colors.text },
  subtle: { color: colors.muted },
  successBig: { fontSize: 56, color: colors.success },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.sm,
  },
  label: { color: colors.muted, fontWeight: "600", fontSize: 13 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
    color: colors.text,
    marginTop: spacing.xs,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  segmentBtn: { flex: 1, paddingVertical: spacing.md, alignItems: "center" },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.text, fontWeight: "600" },
  segmentTextActive: { color: colors.primaryText },
  segmentTextDisabled: { color: colors.muted },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  itemInfo: { flex: 1, minWidth: 120 },
  itemName: { color: colors.text, fontWeight: "600" },
  itemMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  itemPrice: { color: colors.text, fontWeight: "700" },
  chips: { flexDirection: "row", gap: spacing.sm, width: "100%" },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  chipText: { color: colors.text, fontWeight: "600", fontSize: 13 },
  chipTextOn: { color: colors.primaryText },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
  },
  totalLabel: { fontSize: 16, fontWeight: "700", color: colors.text },
  totalValue: { fontSize: 16, fontWeight: "700", color: colors.text },
  personLabel: { fontWeight: "700" },
  personValue: { color: colors.text, fontWeight: "600" },
  warn: { color: colors.danger, marginTop: spacing.sm, fontSize: 13 },
  error: { color: colors.danger },
  settingsLink: { color: colors.primary, fontWeight: "600", marginTop: spacing.xs },
  button: {
    paddingVertical: spacing.md,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primary },
  primaryText: { color: colors.primaryText, fontWeight: "700", fontSize: 16 },
  disabled: { opacity: 0.5 },
});
