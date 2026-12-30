import assert from 'node:assert/strict';
import test from 'node:test';
import { renderInspectPopup, renderRawInspectPopup } from '../src/components/inspectPopup.ts';

function feature(id, layer, sourceLayer, properties) {
  return { id, layer: { id: layer, 'source-layer': sourceLayer, source: 'opendtk' }, properties, geometry: { type: 'LineString' } };
}

test('inspect identifies the foreground, deduplicates stroke layers and localizes contours', () => {
  const popup = renderInspectPopup([
    feature(1, 'gozd', 'landcover', { class: 'wood' }),
    feature(2, 'plastnica', 'contour', { z: 450 }),
    feature(3, 'enotirna_oznaka', 'transportation', { class: 'rail', subclass: 'rail' }),
    feature(3, 'zelezniska_proga', 'transportation', { class: 'rail', subclass: 'rail' }),
  ]);
  assert.equal(popup.match(/Železniška proga/g).length, 1);
  assert.ok(popup.indexOf('Železniška proga') < popup.indexOf('Plastnica 450 m'));
  assert.ok(popup.indexOf('Plastnica 450 m') < popup.indexOf('Gozd'));
});

test('inspect safely escapes external names and keys in both modes', () => {
  const mock = feature(1, 'avto_cesta', 'transportation', { name: '<i>Most</i>', '<label>': 'A & B' });
  assert.match(renderInspectPopup([mock]), /&lt;i&gt;Most&lt;\/i&gt;/);
  const rawPopup = renderRawInspectPopup([mock]);
  assert.match(rawPopup, /&lt;label&gt;/);
  assert.match(rawPopup, /A &amp; B/);
  assert.doesNotMatch(rawPopup, /<i>Most<\/i>/);
});


test('inspect attributes the Brnik widths to AIP and does not apply them outside the styled layer', () => {
  const properties = { class: 'taxiway', ref: 'P' };
  assert.match(renderInspectPopup([feature(1, 'vozna_steza_brnik', 'aeroway', properties)]), /Širina \(AIP\):<\/b> 35 m/);
  assert.doesNotMatch(renderInspectPopup([feature(1, 'vozna_steza', 'aeroway', properties)]), /35 m/);
});


test('inspect separates terrain heights from trigonometric heights and names their sources', () => {
  const heightFeature = (id, properties) => ({
    ...feature(id, properties.vrsta, null, properties),
    layer: { source: 'visinske_tocke', id: properties.vrsta },
  });
  const popup = renderInspectPopup([
    heightFeature('kota-1', { vrsta: 'kota', visina: 629.4375, vir: 'gurs_dmr1' }),
    heightFeature('dtm:30', { vrsta: 'trigonometricna_tocka', visina: 532.6, vir: 'gurs_dtm', stanje: '2020-12-14' }),
  ]);
  assert.match(popup, /Kota<\/strong>.*629,44 m.*GURS DMR 1 m/);
  assert.match(popup, /Trigonometrična točka<\/strong>.*532,6 m.*GURS DTM · 2020-12-14/);
});
