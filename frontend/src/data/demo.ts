import type { Product } from '../types'

export const demoProducts: Product[] = [
  { id: '1', name: 'Kisii Soapstone Bowl', slug: 'kisii-soapstone-bowl', price: 1850, category: 'Handmade', vendor: 'Kisii Crafts Co.', location: 'Nairobi', stock: 18, image: 'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=800&q=80', rating: 4.8 },
  { id: '2', name: 'Fresh Hass Avocados', slug: 'fresh-hass-avocados', price: 420, category: 'Food & Groceries', vendor: 'Green Basket Kenya', location: 'Murang’a', stock: 42, image: 'https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=800&q=80', rating: 4.7 },
  { id: '3', name: 'Beaded Kitenge Tote', slug: 'beaded-kitenge-tote', price: 2400, category: 'Fashion', vendor: 'Maasai Threads', location: 'Kajiado', stock: 12, image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80', rating: 4.9 },
  { id: '4', name: 'Barista Coffee Beans', slug: 'barista-coffee-beans', price: 950, category: 'Food & Groceries', vendor: 'Mount Kenya Coffee', location: 'Nyeri', stock: 30, image: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=800&q=80', rating: 4.6 },
]

export const categories = ['Food & Groceries', 'Fashion', 'Handmade', 'Electronics', 'Home & Living', 'Health & Beauty']
