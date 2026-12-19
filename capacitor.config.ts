import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'co.ke.sokolink.marketplace',
  appName: 'SokoLink',
  webDir: 'frontend/dist',
  server: { androidScheme: 'https' },
}

export default config
