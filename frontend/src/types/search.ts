export interface SearchProduct {
  id: string
  name: string
  slug: string
  price: number
  discounted_price: number | null
  stock: number
  brand: string
  image: string | null
  rating: number
  vendor_name: string
  vendor_slug: string
  county: string
  town: string
  category_name: string
  category_slug: string
  total_count?: number
}

export interface SearchCategory {
  id: string
  name: string
  name_sw: string
  slug: string
  icon: string
}

export interface SearchVendor {
  id: string
  name: string
  slug: string
  logo: string | null
  county: string
  town: string
  rating: number
}

export interface AutocompleteResults {
  terms: string[]
  products: SearchProduct[]
  categories: SearchCategory[]
  vendors: SearchVendor[]
}
