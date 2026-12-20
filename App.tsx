import { useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ThemePicker } from './src/ThemePicker';
import { defaultTheme } from './src/themes';

function App() {
  const [theme, setTheme] = useState(defaultTheme);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView
        style={[styles.screen, { backgroundColor: theme.background }]}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.accent }]}
          >
            ArrodeRead
          </Text>
          <ThemePicker theme={theme} onSelect={setTheme} />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 36,
  },
});

export default App;
