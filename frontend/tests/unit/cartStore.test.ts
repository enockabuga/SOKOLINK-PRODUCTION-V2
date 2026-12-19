import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../../src/stores/appStore'
import { demoProducts } from '../../src/data/demo'

describe('cart store', () => {
  beforeEach(() => {
    useAppStore.setState({ cart: [] })
  })

  it('adds one quantity to a new product', () => {
    useAppStore.getState().addToCart(demoProducts[0])
    expect(useAppStore.getState().cartCount()).toBe(1)
  })

  it('increments an existing product and removes it', () => {
    useAppStore.getState().addToCart(demoProducts[0])
    useAppStore.getState().addToCart(demoProducts[0])
    expect(useAppStore.getState().cart[0].quantity).toBe(2)
    useAppStore.getState().removeFromCart(demoProducts[0].id)
    expect(useAppStore.getState().cartCount()).toBe(0)
  })

  it('keeps cart quantity within available stock', () => {
    const product = { ...demoProducts[0], stock: 2 }
    useAppStore.getState().addToCart(product, 4)
    expect(useAppStore.getState().cart[0].quantity).toBe(2)
    useAppStore.getState().setCartQuantity(product.id, 8)
    expect(useAppStore.getState().cart[0].quantity).toBe(2)
  })

  it('removes an item when its quantity is reduced below one', () => {
    useAppStore.getState().addToCart(demoProducts[0])
    useAppStore.getState().setCartQuantity(demoProducts[0].id, 0)
    expect(useAppStore.getState().cart).toEqual([])
  })

  it('persists cart changes in browser storage', () => {
    useAppStore.getState().addToCart(demoProducts[0])
    const saved = JSON.parse(window.localStorage.getItem('sokolink-app-state-v1') ?? '{}')
    expect(saved.state.cart).toHaveLength(1)
  })
})
