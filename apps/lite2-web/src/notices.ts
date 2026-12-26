export type NoticeId = 'meter' | 'day' | 'week';
export interface Notice {
  id: NoticeId;
  /** Ne zaman, ms. */
  at: number;
  title: string;
  body: string;
}
