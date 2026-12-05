import { defineConfig } from 'vite'
import { checkoutMock } from './mock/checkout.mjs'

export default defineConfig({
  plugins: [checkoutMock()],
  build: {
    rollupOptions: {
      input: ['index.html', 'checkout/jazzcash/index.html', 'checkout/easypaisa/index.html'],
    },
  },
})
