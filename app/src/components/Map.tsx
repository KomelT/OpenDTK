import { useCallback, useEffect, useMemo, useState } from 'react';

import MapLibre, { type ViewStateChangeEvent, NavigationControl, GeolocateControl, useControl } from 'react-map-gl/maplibre';

import { Popup } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import MaplibreInspect from '@maplibre/maplibre-gl-inspect';
import '@maplibre/maplibre-gl-inspect/dist/maplibre-gl-inspect.css';

import { ButtonControl } from "../ButtonControl";

import { openDTK } from "../styles/openDTK";
import { dtk25Reference } from "../styles/dtk25Reference";
import { getBooleanSearchParam, getCordsFromSearchParam } from '../tools';
import { renderInspectPopup, renderRawInspectPopup } from './inspectPopup';
import './inspectPopup.css';

import { TopoScale } from "../TopoScale/topoScale";
import "../TopoScale/style.css";

function TopoScaleControl() {
  useControl(() => new TopoScale());
  return null;
}

function InspectControl() {
  useControl(() => new MaplibreInspect({
    popup: new Popup({ closeOnClick: false }),
    showInspectMap: true,
    showInspectButton: false,
    renderPopup: renderRawInspectPopup,
  }));
  return null;
}

function MainInspectControl() {
  const popup = useMemo(() => new Popup({
    closeButton: false, closeOnClick: false, closeOnMove: true,
    className: 'dtk-inspect-popup-container', maxWidth: '290px',
  }), []);
  const closePopup = useCallback(() => popup.remove(), [popup]);
  useControl(
    () => new MaplibreInspect({
      popup,
      showInspectButton: false,
      showMapPopup: true,
      showInspectMapPopup: false,
      useInspectStyle: false,
      sources: { opendtk: [] }, // No need to discover tile layers or build an inspect style.
      renderPopup: renderInspectPopup,
      selectThreshold: 2,
    }),
    ({ map }) => map.on('mouseout', closePopup),
    ({ map }) => {
      map.off('mouseout', closePopup);
      closePopup();
    },
  );
  return null;
}

export function MapC() {
  const [viewState, setViewState] = useState(() => getCordsFromSearchParam(13.733635, 45.842433, 14));
  const [tandem, setTandem] = useState(() => getBooleanSearchParam('tandem'));
  const [reference, setReference] = useState(() => import.meta.env.DEV && getBooleanSearchParam('dtk25'));

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('tandem', String(tandem));
    if (import.meta.env.DEV) url.searchParams.set('dtk25', String(reference));
    window.history.replaceState(null, '', url.toString());
  }, [tandem, reference]);

  const onMove = useCallback((evt: ViewStateChangeEvent) => {
    setViewState(evt.viewState)

    const { longitude, latitude, zoom } = evt.viewState;
    const url = new URL(window.location.href);
    url.searchParams.set('lon', longitude.toFixed(6));
    url.searchParams.set('lat', latitude.toFixed(6));
    url.searchParams.set('zoom', zoom.toFixed(2));
    window.history.replaceState(null, '', url.toString());
  }, []);

  return (
    <div style={{ display: "flex", height: '100%' }}>
      <MapLibre
        {...viewState}
        onMove={onMove}
        style={{ width: tandem ? "50vw" : "100vw", height: "100vh" }}
        mapStyle={openDTK}
      >
        <MainInspectControl />
        <ButtonControl action={() => setTandem((shown) => !shown)} />
        <NavigationControl />
        <GeolocateControl />
        <TopoScaleControl />
      </MapLibre>
      {tandem && (
        <section aria-label="Primerjava zemljevidov" style={{ position: "relative", width: "50vw" }}>
          <MapLibre
            key={reference ? 'dtk25' : 'inspect'}
            {...viewState}
            onMove={onMove}
            style={{ width: "100%", height: "100vh" }}
            mapStyle={reference ? dtk25Reference : `${import.meta.env.VITE_TILEMAKER_SERVER_URL}/style.json`}
          >
            <NavigationControl />
            <GeolocateControl />
            {!reference && <InspectControl />}
          </MapLibre>
          {import.meta.env.DEV && (
            <label style={{ position: "absolute", top: 10, left: 10, background: "white", color: "black", padding: 6 }}>
              Primerjava: {" "}
              <select value={reference ? 'dtk25' : 'inspect'} onChange={(event) => setReference(event.target.value === 'dtk25')}>
                <option value="inspect">Pregled vektorskih tajlov</option>
                <option value="dtk25">Original DTK 25 (GURS)</option>
              </select>
            </label>
          )}
        </section>
      )}
    </div>
  );
}
