export type Theme = {
  id: string;
  name: string;
  background: string;
  surface: string;
  text: string;
  accent: string;
  dark: boolean;
};

export const defaultTheme: Theme = {
  id: 'mono',
  name: 'Mono',
  background: '#000000',
  surface: '#242424',
  text: '#EEEEEE',
  accent: '#FFFFFF',
  dark: true,
};

const lavender: Theme = {
  id: 'lavender',
  name: 'Lavender',
  background: '#19191B',
  surface: '#303033',
  text: '#F7F4EE',
  accent: '#BDAEFF',
  dark: true,
};

export const themes: Theme[] = [
  defaultTheme,
  lavender,
  {
    ...lavender,
    id: 'charcoal',
    name: 'Charcoal',
    accent: '#FF9800',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    background: '#0D0226',
    surface: '#291A48',
    text: '#F3EEFF',
    accent: '#B6AAFF',
    dark: true,
  },
  {
    id: 'teal',
    name: 'Teal',
    background: '#0C262B',
    surface: '#184149',
    text: '#E5F6F4',
    accent: '#59D6C3',
    dark: true,
  },
  {
    id: 'paper',
    name: 'Paper',
    background: '#F7EFDF',
    surface: '#EADBC1',
    text: '#3E3026',
    accent: '#94461F',
    dark: false,
  },
];
