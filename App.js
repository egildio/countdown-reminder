import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  FlatList,
  Modal,
  Vibration,
  Switch,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Audio } from 'expo-av';

// ─── Notification handler ────────────────────────────────────────────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldBeSilent: false,
  }),
});

// ─── Constants ───────────────────────────────────────────────────────────────
const SETTINGS_KEY = 'countdown_settings';
const COUNTDOWNS_KEY = 'countdowns';

// Each channel id is unique per sound+vibration combo so Android rebuilds it.
// Android will NOT update an existing channel — you must use a new id.
const getChannelId = (ringtoneEnabled, vibrationEnabled) =>
  `countdown-r${ringtoneEnabled ? 1 : 0}-v${vibrationEnabled ? 1 : 0}`;

const VIBRATION_PATTERN = [0, 400, 200, 400, 200, 400]; // off/on/off/on/off/on

const RINGTONE_OPTIONS = [
  { label: '🔔 Default', value: 'default' },
  { label: '🎵 Melody', value: 'melody' },
  { label: '🎹 Piano', value: 'piano' },
  { label: '🔴 Alert', value: 'alert' },
  { label: '✅ Complete', value: 'complete' },
];

// ─── Sound Definitions ───────────────────────────────────────────────────────
const SOUNDS = [
  { label: '🔔 Chime', file: 'chime.wav' },
  { label: '🎵 Arpeggio', file: 'arpeggio.wav' },
  { label: '🔔 Bell', file: 'bell.wav' },
  { label: '🔴 Alert', file: 'alert.wav' },
  { label: '✅ Complete', file: 'complete.wav' },
];

// ─── Channel setup ───────────────────────────────────────────────────────────
async function ensureChannel(ringtoneEnabled, vibrationEnabled) {
  if (Platform.OS !== 'android') return;

  const channelId = getChannelId(ringtoneEnabled, vibrationEnabled);

  await Notifications.setNotificationChannelAsync(channelId, {
    name: `Countdown Alerts (sound:${ringtoneEnabled}, vib:${vibrationEnabled})`,
    importance: Notifications.AndroidImportance.MAX,
    sound: ringtoneEnabled ? 'default' : undefined,
    vibrationPattern: vibrationEnabled ? VIBRATION_PATTERN : null,
    enableVibrate: vibrationEnabled,
    enableLights: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  });

  return channelId;
}

// ─── Permissions ─────────────────────────────────────────────────────────────
async function requestPermissions() {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// ─── Schedule notification ────────────────────────────────────────────────────
async function scheduleCountdownNotification(countdown, soundEnabled, vibrationEnabled, soundIndex) {
  const channelId = await ensureChannel(soundEnabled, vibrationEnabled, soundIndex);
  const trigger = new Date(countdown.endDate);

  // On Android 13+ (API 33+), must request PLAY_SOUND permission at runtime
  const { status } = await Notifications.getPermissionsAsync();
  const canPlaySound = status === 'granted';

  await Notifications.scheduleNotificationAsync({
    content: {
      title: '⏰ Countdown Complete!',
      body: `"${countdown.name}" has finished!`,
      sound: canPlaySound && soundEnabled ? SOUNDS[soundIndex]?.file ?? 'default' : undefined,
      data: { countdownId: countdown.id },
    },
    android: {
      channelId,
      importance: Notifications.AndroidImportance.MAX,
      priority: Notifications.AndroidNotificationPriority.MAX,
      vibrate: vibrationEnabled ? VIBRATION_PATTERN : [0],
      sound: canPlaySound && soundEnabled ? SOUNDS[soundIndex]?.file ?? 'default' : undefined,
    },
    trigger,
  });
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [countdowns, setCountdowns] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [timeInput, setTimeInput] = useState('');
  const [timeUnit, setTimeUnit] = useState('days');
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedSoundIndex, setSelectedSoundIndex] = useState(0);

  // ── Init ────────────────────────────────────────────────────────────────────
  const [tick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      await configureAudio();
      await requestPermissions();
      await loadSettings();
      await loadCountdowns();
    })();
  }, []);

  // ── Tick — use ref to always access current state ───────────────────────────
  const tickRef = useRef(null);
  tickRef.current = () => {
    setCountdowns(prev => {
      let changed = false;
      const next = prev.map(c => {
        if (!c.triggered && new Date(c.endDate) <= new Date()) {
          changed = true;
          if (vibrationEnabled) Vibration.vibrate(VIBRATION_PATTERN);
          if (ringtoneEnabled) playAlarmSound();
          return { ...c, triggered: true };
        }
        return c;
      });
      if (changed) persistCountdowns(next);
      return changed ? next : prev;
    });
    setTick(t => t + 1); // always trigger re-render so UI updates
  };

  useEffect(() => {
    const interval = setInterval(() => tickRef.current(), 1000);
    return () => clearInterval(interval);
  }, []);

  // ── Persistence ─────────────────────────────────────────────────────────────
  const loadSettings = async () => {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        setVibrationEnabled(s.vibrationEnabled ?? true);
        setRingtoneEnabled(s.ringtoneEnabled ?? true);
        setSelectedRingtone(s.selectedRingtone ?? 'default');
      }
    } catch (e) {
      console.warn('loadSettings error:', e);
    }
  };

  const persistSettings = async (vib, ring, ringtone) => {
    try {
      await AsyncStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ vibrationEnabled: vib, ringtoneEnabled: ring, selectedRingtone: ringtone })
      );
      // Pre-create the channels for the new settings so they're ready
      await ensureChannel(ring, vib);
    } catch (e) {
      console.warn('persistSettings error:', e);
    }
  };

  const loadCountdowns = async () => {
    try {
      const raw = await AsyncStorage.getItem(COUNTDOWNS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setCountdowns(parsed.map(c => ({ ...c, triggered: c.triggered ?? false })));
      }
    } catch (e) {
      console.warn('loadCountdowns error:', e);
    }
  };

  const persistCountdowns = async (list) => {
    try {
      await AsyncStorage.setItem(COUNTDOWNS_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('persistCountdowns error:', e);
    }
  };

  // ── Tick ────────────────────────────────────────────────────────────────────
  const tickCountdowns = () => {
    setCountdowns(prev => {
      let changed = false;
      const next = prev.map(c => {
        if (!c.triggered && new Date(c.endDate) <= new Date()) {
          changed = true;
          // Trigger in-app vibration (separate from notification vibration)
          if (vibrationEnabled) Vibration.vibrate(VIBRATION_PATTERN);
          return { ...c, triggered: true };
        }
        return c;
      });
      // Persist silently only when something changed
      if (changed) persistCountdowns(next);
      return changed ? next : prev;
    });
  };

  // ── Add countdown ────────────────────────────────────────────────────────────
  const addCountdown = async () => {
    const timeValue = parseInt(timeInput, 10);
    if (!nameInput.trim() || isNaN(timeValue) || timeValue <= 0) {
      Alert.alert('Invalid input', 'Please enter a name and a valid time value.');
      return;
    }

    const endDate = new Date();
    if (timeUnit === 'minutes') endDate.setMinutes(endDate.getMinutes() + timeValue);
    else if (timeUnit === 'hours') endDate.setHours(endDate.getHours() + timeValue);
    else endDate.setDate(endDate.getDate() + timeValue);

    const newCountdown = {
      id: Date.now().toString(),
      name: nameInput.trim(),
      endDate: endDate.toISOString(),
      totalTime: timeValue,
      timeUnit,
      triggered: false,
    };

    await scheduleCountdownNotification(newCountdown, soundEnabled, vibrationEnabled, selectedSoundIndex);

    const updated = [...countdowns, newCountdown];
    setCountdowns(updated);
    await persistCountdowns(updated);

    setNameInput('');
    setTimeInput('');
    setTimeUnit('days');
    setModalVisible(false);
    Alert.alert('Success', `Countdown "${newCountdown.name}" started!`);
  };

  // ── Delete countdown ─────────────────────────────────────────────────────────
  const deleteCountdown = (id) => {
    Alert.alert('Delete Countdown?', 'This will remove the countdown.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const updated = countdowns.filter(c => c.id !== id);
          setCountdowns(updated);
          await persistCountdowns(updated);
        },
      },
    ]);
  };

  // ── Helpers ──────────────────────────────────────────────────────────────────
  const formatTimeRemaining = (endDate) => {
    const diff = new Date(endDate) - new Date();
    if (diff <= 0) return 'Complete!';
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    if (d > 0) return `${d}d ${h}h ${m}m ${s}s`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  const getProgress = (c) => {
    const totalMs = c.totalTime * (
      c.timeUnit === 'minutes' ? 60000 :
      c.timeUnit === 'hours'   ? 3600000 :
                                 86400000
    );
    const remaining = new Date(c.endDate) - new Date();
    return Math.min(100, Math.max(0, ((totalMs - remaining) / totalMs) * 100));
  };

  // ── Render card ──────────────────────────────────────────────────────────────
  const renderCountdown = ({ item }) => {
    const progress = getProgress(item);
    const isComplete = new Date(item.endDate) <= new Date();

    return (
      <View style={styles.countdownCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.countdownName}>{item.name}</Text>
          <TouchableOpacity onPress={() => deleteCountdown(item.id)}>
            <Text style={styles.deleteButton}>✕</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBar, { width: `${progress}%` }]} />
        </View>

        <View style={styles.timeContainer}>
          <Text style={[styles.timeText, isComplete && styles.completeText]}>
            {formatTimeRemaining(item.endDate)}
          </Text>
          {!isComplete && (
            <Text style={styles.daysLeftText}>
              {Math.ceil((new Date(item.endDate) - new Date()) / 86400000)} days left
            </Text>
          )}
        </View>

        <Text style={styles.endDateText}>
          Ends: {new Date(item.endDate).toLocaleDateString()}
        </Text>
      </View>
    );
  };

  // ── UI ───────────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>⏰ Countdown Reminder</Text>
            <Text style={styles.subtitle}>{countdowns.length} active countdowns</Text>
          </View>
          <TouchableOpacity style={styles.settingsButton} onPress={() => setSettingsModalVisible(true)}>
            <Text style={styles.settingsButtonText}>⚙️</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* List */}
      <FlatList
        data={countdowns}
        renderItem={renderCountdown}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No countdowns yet</Text>
            <Text style={styles.emptySubtext}>Tap + to create one</Text>
          </View>
        }
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* ── New Countdown Modal ── */}
      <Modal animationType="slide" transparent visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>New Countdown</Text>

            <Text style={styles.inputLabel}>Name:</Text>
            <TextInput
              style={styles.modalInput}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="e.g., Birthday, Deadline"
              maxLength={30}
            />

            <Text style={styles.inputLabel}>Time:</Text>
            <TextInput
              style={styles.modalInput}
              value={timeInput}
              onChangeText={setTimeInput}
              placeholder="e.g., 100"
              keyboardType="numeric"
              maxLength={5}
            />

            <Text style={styles.inputLabel}>Unit:</Text>
            <View style={styles.unitSelector}>
              {['minutes', 'hours', 'days'].map(unit => (
                <TouchableOpacity
                  key={unit}
                  style={[styles.unitButton, timeUnit === unit && styles.unitButtonActive]}
                  onPress={() => setTimeUnit(unit)}
                >
                  <Text style={[styles.unitButtonText, timeUnit === unit && styles.unitButtonTextActive]}>
                    {unit.charAt(0).toUpperCase() + unit.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => { setModalVisible(false); setNameInput(''); setTimeInput(''); setTimeUnit('days'); }}
              >
                <Text style={[styles.modalButtonText, { color: '#333' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.saveButton]} onPress={addCountdown}>
                <Text style={styles.modalButtonText}>Start</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Settings Modal ── */}
      <Modal animationType="slide" transparent visible={settingsModalVisible} onRequestClose={() => setSettingsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>⚙️ Settings</Text>

            {/* Vibration toggle */}
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>📳 Vibration</Text>
                <Text style={styles.settingDesc}>Vibrate when countdown ends</Text>
              </View>
              <Switch
                value={vibrationEnabled}
                onValueChange={val => {
                  setVibrationEnabled(val);
                  persistSettings(val, ringtoneEnabled, selectedRingtone);
                }}
                trackColor={{ false: '#e0e0e0', true: '#b39ddb' }}
                thumbColor={vibrationEnabled ? '#6200ee' : '#f4f4f4'}
              />
            </View>

            {/* Ringtone toggle */}
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>🔔 Ringtone</Text>
                <Text style={styles.settingDesc}>Play sound when countdown ends</Text>
              </View>
              <Switch
                value={ringtoneEnabled}
                onValueChange={val => {
                  setRingtoneEnabled(val);
                  persistSettings(vibrationEnabled, val, selectedRingtone);
                }}
                trackColor={{ false: '#e0e0e0', true: '#b39ddb' }}
                thumbColor={ringtoneEnabled ? '#6200ee' : '#f4f4f4'}
              />
            </View>

            {/* Ringtone picker */}
            {ringtoneEnabled && (
              <View style={styles.ringtoneSection}>
                <Text style={styles.inputLabel}>Select Ringtone:</Text>
                {RINGTONE_OPTIONS.map(option => (
                  <TouchableOpacity
                    key={option.value}
                    style={[styles.ringtoneOption, selectedRingtone === option.value && styles.ringtoneOptionActive]}
                    onPress={() => {
                      setSelectedRingtone(option.value);
                      persistSettings(vibrationEnabled, ringtoneEnabled, option.value);
                    }}
                  >
                    <Text style={[styles.ringtoneOptionText, selectedRingtone === option.value && styles.ringtoneOptionTextActive]}>
                      {option.label}
                    </Text>
                    {selectedRingtone === option.value && <Text style={styles.ringtoneCheck}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TouchableOpacity style={[styles.modalButton, styles.saveButton, { marginTop: 15 }]} onPress={() => setSettingsModalVisible(false)}>
              <Text style={styles.modalButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { backgroundColor: '#6200ee', padding: 25, paddingTop: 50 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: 'white', fontSize: 26, fontWeight: 'bold' },
  subtitle: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 5 },
  settingsButton: { padding: 10 },
  settingsButtonText: { fontSize: 24 },
  listContainer: { padding: 15, paddingBottom: 100 },
  countdownCard: {
    backgroundColor: 'white', borderRadius: 12, padding: 20, marginBottom: 15,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  countdownName: { fontSize: 20, fontWeight: 'bold', color: '#333', flex: 1 },
  deleteButton: { fontSize: 20, color: '#ff4444', padding: 5 },
  progressBarContainer: { height: 8, backgroundColor: '#e0e0e0', borderRadius: 4, marginBottom: 15, overflow: 'hidden' },
  progressBar: { height: '100%', backgroundColor: '#6200ee', borderRadius: 4 },
  timeContainer: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 5 },
  timeText: { fontSize: 28, fontWeight: 'bold', color: '#6200ee' },
  completeText: { color: '#4caf50' },
  daysLeftText: { fontSize: 16, color: '#666', marginLeft: 10 },
  endDateText: { fontSize: 14, color: '#999', marginTop: 5 },
  emptyState: { alignItems: 'center', marginTop: 100 },
  emptyText: { fontSize: 20, color: '#666', marginBottom: 10 },
  emptySubtext: { fontSize: 16, color: '#999' },
  fab: {
    position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 30,
    backgroundColor: '#6200ee', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 5,
  },
  fabText: { color: 'white', fontSize: 30, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: 'white', borderRadius: 16, padding: 25, width: '100%', maxWidth: 400 },
  modalTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  inputLabel: { fontSize: 16, color: '#666', marginBottom: 8 },
  modalInput: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 18, marginBottom: 15 },
  unitSelector: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  unitButton: { flex: 1, padding: 12, marginHorizontal: 5, borderWidth: 1, borderColor: '#6200ee', borderRadius: 8, backgroundColor: 'white' },
  unitButtonActive: { backgroundColor: '#6200ee' },
  unitButtonText: { textAlign: 'center', color: '#6200ee', fontSize: 14, fontWeight: 'bold' },
  unitButtonTextActive: { color: 'white' },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  modalButton: { flex: 1, padding: 15, borderRadius: 8, marginHorizontal: 5 },
  cancelButton: { backgroundColor: '#e0e0e0' },
  saveButton: { backgroundColor: '#6200ee' },
  modalButtonText: { textAlign: 'center', fontSize: 16, fontWeight: 'bold', color: 'white' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  settingInfo: { flex: 1 },
  settingLabel: { fontSize: 18, fontWeight: '600', color: '#333' },
  settingDesc: { fontSize: 14, color: '#999', marginTop: 2 },
  ringtoneSection: { marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  ringtoneOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 8, marginBottom: 8, backgroundColor: '#f5f5f5' },
  ringtoneOptionActive: { backgroundColor: '#ede7f6', borderWidth: 1, borderColor: '#6200ee' },
  ringtoneOptionText: { fontSize: 16, color: '#666' },
  ringtoneOptionTextActive: { color: '#6200ee', fontWeight: '600' },
  ringtoneCheck: { fontSize: 18, color: '#6200ee', fontWeight: 'bold' },
});
