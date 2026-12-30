import type { StyleSpecification } from "react-map-gl/maplibre";

// Reference only: the provider stores XYZ tiles in z/y/x path order.
export const dtk25Reference: StyleSpecification = {
  version: 8,
  name: "DTK 25 (GURS)",
  sources: {
    dtk25: {
      type: "raster",
      tiles: [`${window.location.origin}/dtk25-reference/{z}/{y}/{x}.png`],
      tileSize: 256,
      minzoom: 7,
      maxzoom: 14,
      attribution: '© <a href="https://www.e-prostor.gov.si/">GURS – DTK 25</a>',
    },
  },
  layers: [{ id: "dtk25", type: "raster", source: "dtk25" }],
};
