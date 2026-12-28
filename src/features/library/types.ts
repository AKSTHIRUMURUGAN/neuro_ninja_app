export type BookStatus = 'reading' | 'want' | 'finished';
export type CoverPattern = 'waves' | 'rings' | 'leaf' | 'moon';

export interface BookHighlight {
  id: string;
  page: number;
  kind: 'highlight' | 'learned';
  text: string;
  pinned?: boolean;
  createdAt: string;
}

export interface CozyBook {
  id: string;
  title: string;
  author: string;
  coverColor: string;
  coverPattern: CoverPattern;
  coverImageUrl?: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  rating: number;
  finishBy: string;
  notes: string;
  highlights?: BookHighlight[];
  totalMinutesRead?: number;
  spineHeight: number;
  spineWidth: number;
}

export const COVER_COLORS = [
  '#5D9B93',
  '#7A5E56',
  '#5C785E',
  '#9E8235',
  '#6E94B8',
  '#8C658C',
  '#6B6399',
  '#C98A7A',
] as const;

export const COVER_PATTERNS: { id: CoverPattern; label: string }[] = [
  { id: 'waves', label: 'Waves' },
  { id: 'rings', label: 'Rings' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'moon', label: 'Moon' },
];
