import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CartItem, Product, Role } from '../types'

interface AppState {
  role: Role
  cart: CartItem[]
  locale: 'en' | 'sw'
  setRole: (role: Role) => void
  setLocale: (locale: 'en' | 'sw') => void
  addToCart: (product: Product, quantity?: number) => void
  setCartQuantity: (productId: string, quantity: number) => void
  removeFromCart: (productId: string) => void
  clearCart: () => void
  cartCount: () => number
}

export const useAppStore = create<AppState>()(persist(
  (set, get) => ({
    role: 'CUSTOMER',
    cart: [],
    locale: 'en',
    setRole: (role) => set({ role }),
    setLocale: (locale) => set({ locale }),
    addToCart: (product, quantity = 1) => set((state) => {
      if (product.stock < 1 || quantity < 1) return state
      const found = state.cart.find((item) => item.product.id === product.id)
      return found
        ? { cart: state.cart.map((item) => item.product.id === product.id ? { ...item, quantity: Math.min(product.stock, item.quantity + quantity) } : item) }
        : { cart: [...state.cart, { product, quantity: Math.min(product.stock, quantity) }] }
    }),
    setCartQuantity: (productId, quantity) => set((state) => ({
      cart: quantity < 1
        ? state.cart.filter((item) => item.product.id !== productId)
        : state.cart.map((item) => item.product.id === productId
          ? { ...item, quantity: Math.min(item.product.stock, quantity) }
          : item),
    })),
    removeFromCart: (productId) => set((state) => ({ cart: state.cart.filter((item) => item.product.id !== productId) })),
    clearCart: () => set({ cart: [] }),
    cartCount: () => get().cart.reduce((sum, item) => sum + item.quantity, 0),
  }),
  {
    name: 'sokolink-app-state-v1',
    partialize: (state) => ({ cart: state.cart, locale: state.locale }),
  },
))
