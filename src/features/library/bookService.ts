import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CozyBook } from './types';

const STORAGE_KEY = '@nn_mobile_bookshelf_v1';

export const DEFAULT_MOBILE_BOOKS: CozyBook[] = [
  {
    id: 'bk-lantern',
    title: 'The Lantern Year',
    author: 'Ira Menon',
    coverColor: '#5D9B93',
    coverPattern: 'waves',
    totalPages: 312,
    currentPage: 186,
    status: 'reading',
    rating: 4,
    finishBy: '2027-01-04',
    notes: 'Slow down mornings before opening any feed.',
    spineHeight: 118,
    spineWidth: 30,
  },
  {
    id: 'bk-rooms',
    title: 'Small Rooms, Wide Skies',
    author: 'Aravind Rao',
    coverColor: '#7A5E56',
    coverPattern: 'rings',
    totalPages: 224,
    currentPage: 48,
    status: 'reading',
    rating: 0,
    finishBy: '2027-01-18',
    notes: 'Keep physical spaces uncluttered to quiet the mind.',
    spineHeight: 112,
    spineWidth: 26,
  },
  {
    id: 'bk-1',
    title: 'Atomic Habits',
    author: 'James Clear',
    coverColor: '#9E8235',
    coverPattern: 'leaf',
    totalPages: 320,
    currentPage: 320,
    status: 'finished',
    rating: 5,
    finishBy: '2026-12-10',
    notes: '1% better every day compounds quietly.',
    spineHeight: 120,
    spineWidth: 28,
  },
  {
    id: 'bk-2',
    title: 'Salt and Cedar',
    author: 'Mira Sen',
    coverColor: '#5C785E',
    coverPattern: 'leaf',
    totalPages: 240,
    currentPage: 0,
    status: 'want',
    rating: 0,
    finishBy: '2027-02-01',
    notes: '',
    spineHeight: 114,
    spineWidth: 28,
  },
  {
    id: 'bk-3',
    title: 'Bread for Two',
    author: 'Lena Fischer',
    coverColor: '#7A5E56',
    coverPattern: 'moon',
    totalPages: 196,
    currentPage: 0,
    status: 'want',
    rating: 0,
    finishBy: '2027-02-15',
    notes: '',
    spineHeight: 108,
    spineWidth: 25,
  },
  {
    id: 'bk-4',
    title: 'Night Trains',
    author: 'Kenji Sato',
    coverColor: '#6B6399',
    coverPattern: 'rings',
    totalPages: 260,
    currentPage: 260,
    status: 'finished',
    rating: 4,
    finishBy: '2026-11-28',
    notes: '',
    spineHeight: 104,
    spineWidth: 26,
  },
];

export async function loadBooks(): Promise<CozyBook[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MOBILE_BOOKS;
    const parsed = JSON.parse(raw) as CozyBook[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MOBILE_BOOKS;
  } catch {
    return DEFAULT_MOBILE_BOOKS;
  }
}

export async function saveBooks(books: CozyBook[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  } catch {}
}
