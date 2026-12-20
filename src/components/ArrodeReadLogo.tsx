import { Image, StyleSheet } from 'react-native';
import type { Theme } from '../theme/themes';

export function ArrodeReadLogo({ theme }: { theme: Theme }) {
  return (
    <Image
      accessibilityLabel="ArrodeRead"
      source={require('../../assets/logos/ArrodeReadMark.png')}
      resizeMode="contain"
      style={[styles.logo, { tintColor: theme.accent }]}
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    alignSelf: 'center',
    width: 156,
    height: 104,
    maxWidth: '100%',
    marginBottom: 20,
  },
});
