import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
	plugins: [react()],
	server: {
		ws: false,
		hmr: false,
		host: "0.0.0.0",
		proxy: {
			// The mirror lacks CORS; production uses the same path via Nginx.
			"^/dtk25-reference/(?:[7-9]|1[0-4])/\\d{1,5}/\\d{1,5}\\.png$": {
				target: "https://gis.komelt.dev",
				changeOrigin: true,
				rewrite: (path) => path.replace("/dtk25-reference/", "/static/dtk25/tiles/"),
			},
		},
	},
});
