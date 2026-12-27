import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_400Regular } from '@expo-google-fonts/fraunces/400Regular';
import { Fraunces_500Medium } from '@expo-google-fonts/fraunces/500Medium';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { AddLabSheet } from './src/components/AddLabSheet';
import { ImportLabSheet } from './src/components/ImportLabSheet';
import { LogBleedSheet } from './src/components/LogBleedSheet';
import { PhoneFrame, usePhoneFrameInsets } from './src/components/PhoneFrame';
import { SettingsModal } from './src/components/SettingsModal';
import { TabBar } from './src/components/TabBar';
import { Toast } from './src/components/Toast';
import { AppStateProvider, useAppState } from './src/context/AppStateContext';
import { CycleScreen } from './src/screens/CycleScreen';
import { InsightsScreen } from './src/screens/InsightsScreen';
import { LabsScreen } from './src/screens/LabsScreen';
import { LockScreen } from './src/screens/LockScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { ReportScreen } from './src/screens/ReportScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { COLORS } from './src/theme/tokens';
import { LabMarkerKey, LabResult, TabKey } from './src/types/models';
import { getTodayIso } from './src/utils/dates';

function LindenShell() {
  const insets = useSafeAreaInsets();
  const frameInsets = usePhoneFrameInsets();
  const topPad = frameInsets.inFrame ? frameInsets.top : 0;
  const bottomInset = frameInsets.inFrame ? frameInsets.bottom : insets.bottom;
  const {
    state,
    ready,
    locked,
    toastMessage,
    unlockApp,
    completeOnboarding,
    upsertCycleEvent,
    addLabResult,
    addLabResultsBatch,
    updateLabResult,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cycleSheetDate, setCycleSheetDate] = useState<string | null>(null);
  const [labSheetOpen, setLabSheetOpen] = useState(false);
  const [labSheetMarker, setLabSheetMarker] = useState<LabMarkerKey | undefined>(
    undefined,
  );
  const [editingLab, setEditingLab] = useState<LabResult | null>(null);
  const [importLabOpen, setImportLabOpen] = useState(false);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.sage} size="large" />
      </View>
    );
  }

  if (locked) {
    return (
      <SafeAreaView style={[styles.root, { paddingTop: topPad, paddingBottom: frameInsets.inFrame ? frameInsets.bottom : 0 }]} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <LockScreen
          pinHash={state.preferences.pinHash}
          pinSalt={state.preferences.pinSalt}
          biometricsEnabled={state.preferences.biometricsEnabled}
          onUnlock={unlockApp}
        />
      </SafeAreaView>
    );
  }

  if (!state.preferences.onboardingCompleted) {
    return (
      <SafeAreaView style={[styles.root, { paddingTop: topPad, paddingBottom: frameInsets.inFrame ? frameInsets.bottom : 0 }]} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <OnboardingScreen onComplete={completeOnboarding} />
      </SafeAreaView>
    );
  }

  const openAddLab = (marker?: LabMarkerKey) => {
    setEditingLab(null);
    setLabSheetMarker(marker);
    setLabSheetOpen(true);
  };

  const openEditLab = (entry: LabResult) => {
    setEditingLab(entry);
    setLabSheetMarker(entry.marker);
    setLabSheetOpen(true);
  };

  const handleOpenCheckInDate = (iso: string) => {
    setSelectedDate(iso);
    setActiveTab('today');
  };

  return (
    <SafeAreaView style={[styles.root, { paddingTop: topPad }]} edges={['top']}>
      <StatusBar style="dark" />
      <Toast message={toastMessage} />

      <View style={styles.screenWrap}>
        {activeTab === 'today' && (
          <TodayScreen
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenCycleLog={(date) => setCycleSheetDate(date)}
          />
        )}
        {activeTab === 'cycle' && (
          <CycleScreen
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenCycleLog={(date) => setCycleSheetDate(date)}
          />
        )}
        {activeTab === 'labs' && (
          <LabsScreen
            onOpenSettings={() => setSettingsOpen(true)}
            onAddLab={openAddLab}
            onEditLab={openEditLab}
            onImportLab={() => setImportLabOpen(true)}
          />
        )}
        {activeTab === 'insights' && (
          <InsightsScreen onOpenSettings={() => setSettingsOpen(true)} />
        )}
        {activeTab === 'report' && (
          <ReportScreen onOpenSettings={() => setSettingsOpen(true)} />
        )}
      </View>

      <TabBar
        activeTab={activeTab}
        onSelect={setActiveTab}
        bottomInset={bottomInset}
      />

      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      <LogBleedSheet
        visible={cycleSheetDate !== null}
        date={cycleSheetDate ?? getTodayIso()}
        existing={
          cycleSheetDate ? state.cycleEvents[cycleSheetDate] : undefined
        }
        showTtcFields={!state.preferences.hideTtcFields}
        tempUnit={state.preferences.tempUnit}
        onSave={upsertCycleEvent}
        onOpenCheckIn={handleOpenCheckInDate}
        onClose={() => setCycleSheetDate(null)}
      />

      <AddLabSheet
        visible={labSheetOpen}
        initialMarker={labSheetMarker}
        editingEntry={editingLab}
        existingLabs={state.labResults}
        onSave={(entry, isEdit) => {
          if (isEdit) updateLabResult(entry);
          else addLabResult(entry);
        }}
        onClose={() => {
          setLabSheetOpen(false);
          setEditingLab(null);
        }}
      />

      <ImportLabSheet
        visible={importLabOpen}
        onImport={addLabResultsBatch}
        onClose={() => setImportLabOpen(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Fraunces_400Regular,
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.sage} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PhoneFrame>
        <AppStateProvider>
          <LindenShell />
        </AppStateProvider>
      </PhoneFrame>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  screenWrap: {
    flex: 1,
  },
  loading: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
