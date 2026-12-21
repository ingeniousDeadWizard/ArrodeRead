import type { ImageSourcePropType } from 'react-native';

export type Book = {
  id: string;
  title: string;
  author: string;
  cover: ImageSourcePropType;
  progress: number;
};

export type Shelf = {
  name: string;
  books: Book[];
};

const timeMachine: Book = {
  id: 'time-machine',
  title: 'The Time Machine',
  author: 'H. G. Wells',
  cover: require('../../assets/images/time-machine.png'),
  progress: 42,
};

const secretGarden: Book = {
  id: 'secret-garden',
  title: 'The Secret Garden',
  author: 'Frances Hodgson Burnett',
  cover: require('../../assets/images/secret-garden.png'),
  progress: 18,
};

const mobyDick: Book = {
  id: 'moby-dick',
  title: 'Moby-Dick',
  author: 'Herman Melville',
  cover: require('../../assets/images/moby-dick.png'),
  progress: 67,
};

export const sampleRecentBooks = [timeMachine, secretGarden, mobyDick];

export const sampleShelves: Shelf[] = [
  {
    name: 'Favorites',
    books: [
      secretGarden,
      mobyDick,
      {
        id: 'moonstone',
        title: 'The Moonstone',
        author: 'Wilkie Collins',
        cover: require('../../assets/images/moonstone.png'),
        progress: 0,
      },
      {
        id: 'jane-eyre',
        title: 'Jane Eyre',
        author: 'Charlotte Brontë',
        cover: require('../../assets/images/jane-eyre.png'),
        progress: 0,
      },
    ],
  },
  {
    name: 'Classics',
    books: [
      timeMachine,
      {
        id: 'odyssey',
        title: 'The Odyssey',
        author: 'Homer',
        cover: require('../../assets/images/odyssey.png'),
        progress: 0,
      },
    ],
  },
];

// Sample books have no reader yet. Simulate starting on the first page.
export function selectSampleBook(recent: Book[], book: Book): Book[] {
  const selected = book.progress ? book : { ...book, progress: 1 };
  return [selected, ...recent.filter(item => item.id !== book.id)].slice(0, 3);
}
