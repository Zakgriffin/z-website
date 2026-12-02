import { defineConfig } from 'vite'

// Sharing the dev server through a tunnel (e.g. `tailscale funnel 5173`): Vite only answers
// hostnames it knows, so the tunnel's is passed in, kept out of the (public) repo:
//   TUNNEL_HOST=machine.tailnet.ts.net npm run dev
export default defineConfig({
  server: {
    allowedHosts: process.env.TUNNEL_HOST ? [process.env.TUNNEL_HOST] : [],
  },
})
