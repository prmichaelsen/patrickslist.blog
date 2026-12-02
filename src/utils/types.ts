export interface Recommendation {
  id: string
  name: string
  slug: string
  category: 'food' | 'drink' | 'coffee' | 'shopping' | 'services' | 'entertainment' | 'outdoors' | 'other'
  body_md: string
  excerpt: string | null
  address: string | null
  lat: number | null
  lng: number | null
  external_url: string | null
  hours_json: string | null
  photo_url: string | null
  status: 'draft' | 'published' | 'archived'
  published_at: number | null
  created_at: number
  updated_at: number
  tags?: string[]
}

export const CATEGORIES = [
  'food',
  'drink',
  'coffee',
  'shopping',
  'services',
  'entertainment',
  'outdoors',
  'other',
] as const

export const CATEGORY_LABELS: Record<string, string> = {
  food:          'Food',
  drink:         'Drink',
  coffee:        'Coffee',
  shopping:      'Shopping',
  services:      'Services',
  entertainment: 'Entertainment',
  outdoors:      'Outdoors',
  other:         'Other',
}
