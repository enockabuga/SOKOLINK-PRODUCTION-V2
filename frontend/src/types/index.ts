export type Role = 'CUSTOMER' | 'VENDOR' | 'RIDER' | 'ADMIN' | 'SUPER_ADMIN'

export interface Product {
  id: string
  name: string
  slug: string
  price: number
  category: string
  vendor: string
  location: string
  stock: number
  image: string
  rating: number
}

export interface CartItem {
  product: Product
  quantity: number
}
