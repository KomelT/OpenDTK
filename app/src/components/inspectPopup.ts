import type { GeoJSONFeatureWithSourceLayer } from '@maplibre/maplibre-gl-inspect';
import { brnikTaxiwayOutlineLayers, brnikTaxiwayWidth } from '../data/brnik-aip.ts';

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);

const own = (properties: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(properties, key) ? properties[key] : undefined;

const typeNames = new Map(Object.entries({
  motorway: 'Avtocesta', trunk: 'Hitra cesta', primary: 'Glavna cesta',
  secondary: 'Regionalna cesta', tertiary: 'Regionalna cesta', minor: 'Lokalna cesta',
  service: 'Dostopna cesta', path: 'Steza', track: 'Kolovoz',
  rail: 'Železniška proga', narrow_gauge: 'Ozkotirna proga', preserved: 'Muzejska proga',
  tram: 'Tramvajska proga', funicular: 'Vzpenjača', aerialway: 'Žičnica',
  river: 'Reka', stream: 'Potok', canal: 'Kanal', lake: 'Jezero',
  taxiway: 'Vozna steza', apron: 'Letališka ploščad', runway: 'Letališka steza',
  town: 'Mesto', city: 'Mesto', village: 'Vas', hamlet: 'Zaselek',
  station: 'Železniška postaja', halt: 'Železniško postajališče',
}));

const layerNames = new Map(Object.entries({
  transportation: 'Prometnica', transportation_name: 'Prometnica',
  building: 'Zgradba', waterway: 'Vodotok', water: 'Vodna površina', water_name: 'Vodna površina',
  landcover: 'Pokrovnost tal', landuse: 'Raba tal', place: 'Naselje', coastline: 'Obala',
  koordinatna_mreza: 'Koordinatna mreža', contour: 'Plastnica',
  mountain_peak: 'Vrh', visinske_tocke: 'Višinska točka',
  aerodrome_label: 'Letališče', letaliske_steze: 'Letališka steza',
  cestni_portali: 'Portal cestnega predora', cestni_mostovi: 'Oznaka cestnega mostu',
  elektrificirane_proge: 'Elektrificirana železniška proga',
  zelezniska_gradnja: 'Železniška proga v gradnji', zelezniske_postaje: 'Železniška postaja',
}));

const sourceKind = (feature: GeoJSONFeatureWithSourceLayer) => feature.layer['source-layer'] || feature.layer.source;
const property = (feature: GeoJSONFeatureWithSourceLayer, key: string) => own(feature.properties, key);

function describe(feature: GeoJSONFeatureWithSourceLayer) {
  const layer = sourceKind(feature);
  if (layer === 'contour') {
    const elevation = property(feature, 'z');
    return typeof elevation === 'number' ? `Plastnica ${elevation} m` : 'Plastnica';
  }
  if (layer === 'visinske_tocke') {
    const kind = property(feature, 'vrsta');
    if (kind === 'kota') return 'Kota';
    if (kind === 'sedlo') return 'Prelaz ali sedlo';
    if (kind === 'trigonometricna_tocka') return 'Trigonometrična točka';
  }
  if (layer === 'landcover' && property(feature, 'class') === 'wood') return 'Gozd';
  if (feature.layer.id === 'slabsi_kolovoz' || feature.layer.id.startsWith('slabsi_kolovoz_')) return 'Slabši kolovoz';
  if (feature.layer.id === 'pespot' || feature.layer.id.startsWith('pespot_')) return 'Pešpot';
  for (const key of ['kind', 'subclass', 'class']) {
    const value = property(feature, key);
    if (typeof value === 'string' && typeNames.has(value) && !['elektrificirane_proge', 'zelezniska_gradnja'].includes(layer)) {
      const name = typeNames.get(value)!;
      if (layer.startsWith('transportation')) {
        const deck = property(feature, 'brunnel');
        if (deck === 'bridge') return `${name} na mostu`;
        if (deck === 'tunnel') return `${name} v predoru`;
      }
      return name;
    }
  }
  return layerNames.get(layer) ?? 'Element zemljevida';
}

function featureName(feature: GeoJSONFeatureWithSourceLayer) {
  for (const key of ['name:sl', 'name:latin', 'name']) {
    const name = property(feature, key);
    if (typeof name === 'string' && name.trim()) return name;
  }
  return undefined;
}

function priority(feature: GeoJSONFeatureWithSourceLayer) {
  switch (sourceKind(feature)) {
    case 'landcover': case 'landuse': case 'koordinatna_mreza': return 2;
    case 'contour': return 1;
    default: return 0;
  }
}

const heightFormat = new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 2 });
const heightSources = new Map(Object.entries({
  gurs_dmr1: 'GURS DMR 1 m', gurs_dtm: 'GURS DTM', gurs_geodetske_tocke: 'GURS – zbirka geodetskih točk',
}));

const detailKeys = new Map(Object.entries({
  ref: 'Oznaka', width: 'Širina', surface: 'Podlaga', tracktype: 'Tip kolovoza',
  intermittent: 'Občasen', service: 'Servisni tir', tracks: 'Število tirov',
  electrified: 'Elektrificirana', equidistance: 'Razmik plastnic', koordinata: 'Koordinata', os: 'Os',
}));
const detailValues = new Map<unknown, string>([ ['paved', 'utrjena'], ['unpaved', 'neutrjena'],
  ['siding', 'stranski'], ['spur', 'industrijski'], ['yard', 'postajni'], [true, 'da'], [false, 'ne'] ]);

export function renderInspectPopup(features: GeoJSONFeatureWithSourceLayer[]) {
  const seen = new Set<string>();
  const entries = [];
  for (const feature of [...features].sort((a, b) => priority(a) - priority(b))) {
    if (!feature.properties) continue;
    const layer = sourceKind(feature);
    const kind = describe(feature);
    const name = featureName(feature);
    // Casings, ticks, and segmented copies can all represent the same feature.
    const key = JSON.stringify([layer, feature.id ?? null, kind, name, property(feature, 'ref')]);
    if (seen.has(key)) continue;
    seen.add(key);
    const details = [];
    if (layer === 'visinske_tocke') {
      const height = property(feature, 'visina');
      const source = heightSources.get(String(property(feature, 'vir')));
      const date = property(feature, 'stanje');
      if (typeof height === 'number' && Number.isFinite(height)) {
        details.push(`<span><b>Nadmorska višina:</b> ${escapeHtml(heightFormat.format(height))} m</span>`);
      }
      if (source) details.push(`<span><b>Vir:</b> ${escapeHtml(source)}${date ? ` · ${escapeHtml(date)}` : ''}</span>`);
    }
    const aipWidth = brnikTaxiwayOutlineLayers.some((layer) => layer === feature.layer.id)
      ? brnikTaxiwayWidth(property(feature, 'ref')) : undefined;
    for (const [key, label] of detailKeys) {
      const value = key === 'width' && aipWidth !== undefined ? aipWidth : property(feature, key);
      if (value == null || value === '') continue;
      const formatted = key === 'intermittent' ? (value === 1 ? 'da' : 'ne') :
        key === 'width' && typeof value === 'number' ? `${value} m` : detailValues.get(value) ?? value;
      details.push(`<span><b>${key === 'width' && aipWidth !== undefined ? 'Širina (AIP)' : label}:</b> ${escapeHtml(formatted)}</span>`);
      if (details.length === 2) break;
    }
    entries.push(`<section class="dtk-inspect-feature"><strong>${escapeHtml(name ?? kind)}</strong><small>${escapeHtml(name ? `${kind} · ${feature.layer.id}` : feature.layer.id)}</small>${details.join('')}</section>`);
    if (entries.length === 3) break;
  }
  return `<div class="dtk-inspect-popup">${entries.join('')}</div>`;
}

// Keep the full set of attributes in the separate technical comparison mode;
// do not pass untrusted tile attributes to the plugin's default HTML renderer.
export function renderRawInspectPopup(features: GeoJSONFeatureWithSourceLayer[]) {
  const row = (key: string, value: unknown) => `<div class="maplibregl-inspect_property"><div class="maplibregl-inspect_property-name">${escapeHtml(key)}</div><div class="maplibregl-inspect_property-value">${escapeHtml(value)}</div></div>`;
  return `<div class="maplibregl-inspect_popup">${features.map((feature) =>
    `<div class="maplibregl-inspect_feature"><div class="maplibregl-inspect_layer">${escapeHtml(sourceKind(feature))}</div>${row('$id', feature.id)}${row('$type', feature.geometry.type)}${Object.entries(feature.properties ?? {}).map(([key, value]) => row(key, value)).join('')}</div>`,
  ).join('')}</div>`;
}
