import { Entrance } from './Entrance';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { Screen } from '../components/Screen';
import { defaultTheme as theme } from '../theme/themes';

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <Screen theme={theme}>
      <View style={styles.intro}>
        <Entrance logo>
          <ArrodeReadLogo theme={theme} />
        </Entrance>
        <Text accessibilityRole="header" style={styles.title}>
          Welcome, dear reader.
        </Text>
        <Text style={styles.description}>
          ArrodeRead is your ad-free reading companion. Read EPUBs and PDFs
          offline and arrange your bookshelves your way.
        </Text>
        <Text style={styles.closing}>
          It’s a pleasure to be at your service.
        </Text>
      </View>
      <ActionButton theme={theme} label="Get Started" onPress={onStart} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 28,
  },
  title: {
    color: theme.accent,
    fontSize: 27,
    fontWeight: 'bold',
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  description: {
    color: theme.text,
    fontSize: 17,
    lineHeight: 26,
    opacity: 0.8,
    textAlign: 'center',
    maxWidth: 330,
    marginTop: 18,
  },
  closing: {
    color: theme.text,
    fontFamily: 'serif',
    fontSize: 18,
    fontStyle: 'italic',
    lineHeight: 26,
    marginTop: 24,
    textAlign: 'center',
  },
});
