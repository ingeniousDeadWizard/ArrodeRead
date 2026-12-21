import { useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { QuickPress } from '../components/QuickPress';
import { Screen } from '../components/Screen';
import {
  defaults,
  saveReadingStyle,
  type ReadingStyle,
} from '../reader/preferences';
import type { Preferences } from '../settings/preferences';
import { ThemePicker } from '../theme/ThemePicker';
import { defaultTheme } from '../theme/themes';
import { addFirstBook } from './addFirstBook';
import { Entrance } from './Entrance';
import { ReadingPreview } from './ReadingPreview';
import { WelcomeScreen } from './WelcomeScreen';

const steps = ['welcome', 'theme', 'reading', 'library'] as const;
type Step = (typeof steps)[number];
const titles = {
  theme: 'Make it yours',
  reading: 'Find your reading comfort',
  library: 'Your library awaits',
};
type Props = { onFinish: (preferences: Preferences) => Promise<void> };

export function Onboarding({ onFinish }: Props) {
  const [step, setStep] = useState<Step>('welcome');
  const [theme, setTheme] = useState(defaultTheme);
  const [reading, setReading] = useState<ReadingStyle>({
    size: defaults.size,
    font: defaults.font,
    palette: defaults.palette,
  });
  const [skipped, setSkipped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function navigate(next: Step) {
    setDragging(false);
    setError('');
    setStep(next);
  }

  useEffect(() => {
    if (step === 'welcome') return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) navigate(steps[steps.indexOf(step) - 1]);
      return true;
    });
    return () => handler.remove();
  }, [step, busy]);

  async function finish(addBook: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    if (addBook) {
      const result = await addFirstBook();
      if (!result.added) {
        setError(result.message);
        setBusy(false);
        return;
      }
    }
    if (!skipped) {
      try {
        await saveReadingStyle(reading);
      } catch {
        Alert.alert(
          'Couldn’t save reading preferences',
          'You can adjust them in Reading settings after opening a book.',
        );
      }
    }
    await onFinish({ theme, layout: 'focus' });
  }

  if (step === 'welcome')
    return <WelcomeScreen onStart={() => navigate('theme')} />;

  const text = { color: theme.text };
  const accent = { color: theme.accent };
  const index = steps.indexOf(step);
  return (
    <Screen key={step} theme={theme} scrollEnabled={!dragging}>
      <View style={styles.nav}>
        <QuickPress
          accessibilityLabel="Back"
          accessibilityRole="button"
          disabled={busy}
          onPress={() => navigate(steps[index - 1])}
          style={styles.link}
        >
          <AppIcon name="back" theme={theme} />
        </QuickPress>
        <View
          accessible
          accessibilityLabel={'Step ' + (index + 1) + ' of ' + steps.length}
          style={styles.dots}
        >
          {steps.map(item => (
            <View
              key={item}
              style={[
                styles.dot,
                {
                  backgroundColor: item === step ? theme.accent : theme.surface,
                },
                item === step && styles.activeDot,
              ]}
            />
          ))}
        </View>
        <View style={styles.link}>
          {step === 'reading' && (
            <QuickPress
              accessibilityRole="button"
              accessibilityLabel="Skip"
              style={styles.skip}
              onPress={() => {
                setSkipped(true);
                navigate('library');
              }}
            >
              <Text style={[styles.skipLabel, accent]}>Skip</Text>
            </QuickPress>
          )}
        </View>
      </View>
      <Entrance>
        <View style={styles.body}>
          {step === 'theme' && <ArrodeReadLogo theme={theme} />}
          {step === 'library' && (
            <View style={[styles.badge, { backgroundColor: theme.surface }]}>
              <AppIcon name="library" theme={theme} size={48} />
            </View>
          )}
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={[styles.title, text]}
          >
            {titles[step]}
          </Text>
          {step === 'theme' && (
            <ThemePicker theme={theme} onSelect={setTheme} />
          )}
          {step === 'reading' && (
            <ReadingPreview
              theme={theme}
              value={reading}
              change={setReading}
              lock={setDragging}
            />
          )}
          {step === 'library' && (
            <Text style={[styles.description, text]}>
              Choose a book from your device or add one later from All
              Documents. Your original file stays where it is.
            </Text>
          )}
        </View>
        {step === 'library' ? (
          <View style={styles.actions}>
            {!!error && (
              <Text
                accessibilityRole="alert"
                style={[styles.description, text]}
              >
                {error}
              </Text>
            )}
            <ActionButton
              theme={theme}
              label={busy ? 'Please wait…' : 'Add your first book'}
              disabled={busy}
              onPress={() => finish(true)}
            />
            <ActionButton
              theme={theme}
              label="Explore Library"
              secondary
              disabled={busy}
              onPress={() => finish(false)}
            />
          </View>
        ) : (
          <ActionButton
            theme={theme}
            label="Continue"
            onPress={() => {
              if (step === 'reading') setSkipped(false);
              navigate(step === 'theme' ? 'reading' : 'library');
            }}
          />
        )}
      </Entrance>
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  link: { minWidth: 56, minHeight: 48, justifyContent: 'center' },
  skip: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  skipLabel: { fontWeight: '600', fontSize: 16 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  activeDot: { width: 22 },
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 16,
  },
  badge: { padding: 24, borderRadius: 48, marginBottom: 24 },
  description: {
    alignSelf: 'center',
    fontSize: 17,
    lineHeight: 26,
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: { gap: 12 },
});
