import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  ScrollView,
  FlatList,
  Modal,
  Vibration,
  Switch,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldBeSilent: false,
  }),
});

const SETTINGS_KEY = 'countdown_settings';
const CHANNEL_ID = 'countdown-alerts-v2';

async function setupNotificationChannel() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Countdown Alerts',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 500, 500, 500, 500, 500],
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  });
}

async function requestPermissions() {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    console.log('Notification permission not granted');
    return false;
  }
  await setupNotificationChannel();
  return true;
}

async function scheduleNotification(countdown, settings) {
  const { ringtoneEnabled, vibrationEnabled } = settings;
  const trigger = new Date(countdown.endDate);

  const androidConfig = {
    channelId: CHANNEL_ID,
    vibrationPattern: vibrationEnabled ? [0, 500, 500, 500, 500, 500] : null,
    priority: Notifications.AndroidNotificationPriority.HIGH,
    sound: ringtoneEnabled ? 'default' : undefined,
    invokeApp: false,
  };

  await Notifications.scheduleNotificationAsync({
    content: {
      title: '⏰ Countdown Complete!',
      body: `"${countdown.name}" has finished!`,
      sound: ringtoneEnabled ? 'default' : undefined,
      data: { countdownId: countdown.id },
      android: androidConfig,
    },
    trigger,
  });
}

const RINGTONE_OPTIONS = [
  { label: '🔔 Default', value: 'default' },
  { label: '🎵 Melody', value: 'melody' },
  { label: '🎹 Piano', value: 'piano' },
  { label: '🔴 Alert', value: 'alert' },
  { label: '✅ Complete', value: 'complete' },
];

export default function App() {
  const [countdowns, setCountdowns] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [timeInput, setTimeInput] = useState('');
  const [timeUnit, setTimeUnit] = useState('days');
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [ringtoneEnabled, setRingtoneEnabled] = useState(true);
  const [selectedRingtone, setSelectedRingtone] = useState('default');

  useEffect(() => {
    requestPermissions();
    loadCountdowns();
    loadSettings();
    const interval = setInterval(updateAllCountdowns, 1000);
    return () => clearInterval(interval);
  }, []);

  const loadSettings = async () => {
    try {
      const saved = await AsyncStorage.getItem(SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setVibrationEnabled(parsed.vibrationEnabled ?? true);
        setRingtoneEnabled(parsed.ringtoneEnabled ?? true);
        setSelectedRingtone(parsed.selectedRingtone ?? 'default');
      }
    } catch (error) {
      console.log('Load settings error:', error);
    }
  };

  const saveSettings = async (vib, ring, ringtone) => {
    try {
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({
        vibrationEnabled: vib,
        ringtoneEnabled: ring,
        selectedRingtone: ringtone,
      }));
    } catch (error) {
      console.log('Save settings error:', error);
    }
  };

  const loadCountdowns = async () => {
    try {
      const saved = await AsyncStorage.getItem('countdowns');
      if (saved) {
        const parsed = JSON.parse(saved);
        setCountdowns(parsed.map(c => ({ ...c, triggered: c.triggered || false })));
      }
    } catch (error) {
      console.log('Load error:', error);
      setCountdowns([]);
    }
  };

  const saveCountdowns = async (newCountdowns) => {
    try {
      await AsyncStorage.setItem('countdowns', JSON.stringify(newCountdowns));
    } catch (error) {
      console.log('Save error:', error);
    }
  };

  const calculateDaysRemaining = (endDate) => {
    const end = new Date(endDate);
    const now = new Date();
    const diff = end - now;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const updateAllCountdowns = () => {
    setCountdowns(current => {
      const updated = [...current];
      updated.forEach(c => {
        if (!c.triggered && new Date(c.endDate) <= new Date()) {
          // Notification handles sound/vibration when app is closed
          // Only trigger in-app alert here if needed
          c.triggered = true;
        }
      });
      return updated;
    });
  };

  const addCountdown = async () => {
    const timeValue = parseInt(timeInput);
    if (!nameInput.trim() || isNaN(timeValue) || timeValue <= 0) {
      Alert.alert('Invalid input', 'Please enter a name and valid time value.');
      return;
    }

    const endDate = new Date();
    
    switch(timeUnit) {
      case 'minutes':
        endDate.setMinutes(endDate.getMinutes() + timeValue);
        break;
      case 'hours':
        endDate.setHours(endDate.getHours() + timeValue);
        break;
      case 'days':
      default:
        endDate.setDate(endDate.getDate() + timeValue);
        break;
    }

    const newCountdown = {
      id: Date.now().toString(),
      name: nameInput.trim(),
      endDate: endDate.toISOString(),
      totalTime: timeValue,
      timeUnit: timeUnit,
      triggered: false,
    };

    await scheduleNotification(newCountdown, { ringtoneEnabled, vibrationEnabled });

    const updated = [...countdowns, newCountdown];
    setCountdowns(updated);
    await saveCountdowns(updated);

    setNameInput('');
    setTimeInput('');
    setTimeUnit('days');
    setModalVisible(false);
    Alert.alert('Success', `Countdown "${newCountdown.name}" started!`);
  };

  const deleteCountdown = async (id) => {
    Alert.alert(
      'Delete Countdown?',
      'This will remove the countdown.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const updated = countdowns.filter(c => c.id !== id);
            setCountdowns(updated);
            await saveCountdowns(updated);
          },
        },
      ]
    );
  };

  const formatTimeRemaining = (endDate) => {
    const end = new Date(endDate);
    const now = new Date();
    const diff = end - now;

    if (diff <= 0) return 'Complete!';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    if (days > 0) return `${days}d ${hours}h ${minutes}m ${seconds}s`;
    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  };

  const getProgress = (countdown) => {
    const total = countdown.totalTime * (
      countdown.timeUnit === 'minutes' ? 60 * 1000 :
      countdown.timeUnit === 'hours' ? 60 * 60 * 1000 :
      24 * 60 * 60 * 1000
    );
    const remaining = new Date(countdown.endDate) - new Date();
    const elapsed = total - remaining;
    return Math.min(100, Math.max(0, (elapsed / total) * 100));
  };

  const renderCountdown = ({ item }) => {
    const daysLeft = calculateDaysRemaining(item.endDate);
    const progress = getProgress(item);
    const isComplete = daysLeft <= 0;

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
          <Text style={styles.daysLeftText}>
            {isComplete ? 'Done!' : `${daysLeft} days left`}
          </Text>
        </View>

        <Text style={styles.endDateText}>
          Ends: {new Date(item.endDate).toLocaleDateString()}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>⏰ Countdown Reminder</Text>
            <Text style={styles.subtitle}>{countdowns.length} active countdowns</Text>
          </View>
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => setSettingsModalVisible(true)}
          >
            <Text style={styles.settingsButtonText}>⚙️</Text>
          </TouchableOpacity>
        </View>
      </View>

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

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setModalVisible(true)}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* New Countdown Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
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
              {['minutes', 'hours', 'days'].map((unit) => (
                <TouchableOpacity
                  key={unit}
                  style={[
                    styles.unitButton,
                    timeUnit === unit && styles.unitButtonActive
                  ]}
                  onPress={() => setTimeUnit(unit)}
                >
                  <Text style={[
                    styles.unitButtonText,
                    timeUnit === unit && styles.unitButtonTextActive
                  ]}>
                    {unit.charAt(0).toUpperCase() + unit.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setModalVisible(false);
                  setNameInput('');
                  setTimeInput('');
                  setTimeUnit('days');
                }}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={addCountdown}
              >
                <Text style={styles.modalButtonText}>Start</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={settingsModalVisible}
        onRequestClose={() => setSettingsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>⚙️ Settings</Text>

            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>📳 Vibration</Text>
                <Text style={styles.settingDesc}>Vibrate when countdown ends</Text>
              </View>
              <Switch
                value={vibrationEnabled}
                onValueChange={(val) => {
                  setVibrationEnabled(val);
                  saveSettings(val, ringtoneEnabled, selectedRingtone);
                }}
                trackColor={{ false: '#e0e0e0', true: '#b39ddb' }}
                thumbColor={vibrationEnabled ? '#6200ee' : '#f4f4f4'}
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>🔔 Ringtone</Text>
                <Text style={styles.settingDesc}>Play sound when countdown ends</Text>
              </View>
              <Switch
                value={ringtoneEnabled}
                onValueChange={(val) => {
                  setRingtoneEnabled(val);
                  saveSettings(vibrationEnabled, val, selectedRingtone);
                }}
                trackColor={{ false: '#e0e0e0', true: '#b39ddb' }}
                thumbColor={ringtoneEnabled ? '#6200ee' : '#f4f4f4'}
              />
            </View>

            {ringtoneEnabled && (
              <View style={styles.ringtoneSection}>
                <Text style={styles.inputLabel}>Select Ringtone:</Text>
                {RINGTONE_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.ringtoneOption,
                      selectedRingtone === option.value && styles.ringtoneOptionActive,
                    ]}
                    onPress={() => {
                      setSelectedRingtone(option.value);
                      saveSettings(vibrationEnabled, ringtoneEnabled, option.value);
                    }}
                  >
                    <Text
                      style={[
                        styles.ringtoneOptionText,
                        selectedRingtone === option.value && styles.ringtoneOptionTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                    {selectedRingtone === option.value && (
                      <Text style={styles.ringtoneCheck}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={[styles.modalButton, styles.saveButton]}
              onPress={() => setSettingsModalVisible(false)}
            >
              <Text style={styles.modalButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#6200ee',
    padding: 25,
    paddingTop: 50,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: 'white',
    fontSize: 26,
    fontWeight: 'bold',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    marginTop: 5,
  },
  settingsButton: {
    padding: 10,
  },
  settingsButtonText: {
    fontSize: 24,
  },
  listContainer: {
    padding: 15,
    paddingBottom: 100,
  },
  countdownCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  countdownName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  deleteButton: {
    fontSize: 20,
    color: '#ff4444',
    padding: 5,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginBottom: 15,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#6200ee',
    borderRadius: 4,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 5,
  },
  timeText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#6200ee',
  },
  completeText: {
    color: '#4caf50',
  },
  daysLeftText: {
    fontSize: 16,
    color: '#666',
    marginLeft: 10,
  },
  endDateText: {
    fontSize: 14,
    color: '#999',
    marginTop: 5,
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 100,
  },
  emptyText: {
    fontSize: 20,
    color: '#666',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#999',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#6200ee',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  fabText: {
    color: 'white',
    fontSize: 30,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 25,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 16,
    color: '#666',
    marginBottom: 8,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 18,
    marginBottom: 15,
  },
  unitSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  unitButton: {
    flex: 1,
    padding: 12,
    marginHorizontal: 5,
    borderWidth: 1,
    borderColor: '#6200ee',
    borderRadius: 8,
    backgroundColor: 'white',
  },
  unitButtonActive: {
    backgroundColor: '#6200ee',
  },
  unitButtonText: {
    textAlign: 'center',
    color: '#6200ee',
    fontSize: 14,
    fontWeight: 'bold',
  },
  unitButtonTextActive: {
    color: 'white',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  modalButton: {
    flex: 1,
    padding: 15,
    borderRadius: 8,
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#e0e0e0',
  },
  saveButton: {
    backgroundColor: '#6200ee',
  },
  modalButtonText: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  settingInfo: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  settingDesc: {
    fontSize: 14,
    color: '#999',
    marginTop: 2,
  },
  ringtoneSection: {
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  ringtoneOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#f5f5f5',
  },
  ringtoneOptionActive: {
    backgroundColor: '#ede7f6',
    borderWidth: 1,
    borderColor: '#6200ee',
  },
  ringtoneOptionText: {
    fontSize: 16,
    color: '#666',
  },
  ringtoneOptionTextActive: {
    color: '#6200ee',
    fontWeight: '600',
  },
  ringtoneCheck: {
    fontSize: 18,
    color: '#6200ee',
    fontWeight: 'bold',
  },
});
