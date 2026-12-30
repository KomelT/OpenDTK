import type { ControlPosition, IControl, Map as MapLibreMap } from "maplibre-gl";

const CSS_PIXELS_PER_CM = 96 / 2.54;
const PRESETS = [5_000, 10_000, 25_000, 50_000];

/** Nominal screen scale control, adapted for native MapLibre GL. */
export class TopoScale implements IControl {
	private map?: MapLibreMap;
	private container?: HTMLElement;
	private scaleLabel?: HTMLElement;
	private ruler?: SVGSVGElement;
	private equivalence?: HTMLElement;
	private select?: HTMLSelectElement;

	getDefaultPosition(): ControlPosition {
		return "bottom-right";
	}

	private onMove = () => this.update();

	onAdd(map: MapLibreMap): HTMLElement {
		this.map = map;
		const container = document.createElement("section");
		container.className = "maplibregl-ctrl topo-scale";
		container.setAttribute("aria-label", "Merilo zemljevida");

		this.scaleLabel = document.createElement("strong");
		this.scaleLabel.className = "topo-scale__nominal";
		container.append(this.scaleLabel);

		this.ruler = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		this.ruler.classList.add("topo-scale__ruler");
		this.ruler.setAttribute("viewBox", "0 0 280 48");
		this.ruler.setAttribute("role", "img");
		this.ruler.setAttribute("aria-label", "Štiricentimetrsko merilo z delitvami");
		container.append(this.ruler);

		this.equivalence = document.createElement("p");
		this.equivalence.className = "topo-scale__equivalence";
		container.append(this.equivalence);

		const label = document.createElement("label");
		label.className = "topo-scale__selector";
		label.textContent = "Izberi merilo ";
		this.select = document.createElement("select");
		this.select.setAttribute("aria-label", "Izberi merilo");
		const placeholder = new Option("Izberi merilo", "");
		this.select.add(placeholder);
		for (const preset of PRESETS) {
			this.select.add(new Option(`1 : ${preset.toLocaleString("sl-SI")}`, String(preset)));
		}
		this.select.addEventListener("change", this.onSelect);
		label.append(this.select);
		container.append(label);

		this.container = container;
		map.on("move", this.onMove);
		this.update();
		return container;
	}

	onRemove(): void {
		this.map?.off("move", this.onMove);
		this.select?.removeEventListener("change", this.onSelect);
		this.container?.remove();
		this.map = undefined;
	}

	private metersPerCm(): number {
		const map = this.map;
		if (!map) return 0;
		const { x, y } = map.project(map.getCenter());
		const left = map.unproject([x - CSS_PIXELS_PER_CM / 2, y]);
		const right = map.unproject([x + CSS_PIXELS_PER_CM / 2, y]);
		return left.distanceTo(right);
	}

	private onSelect = () => {
		const denominator = Number(this.select?.value);
		const map = this.map;
		if (map && denominator > 0) {
			const currentGroundMetersPerCm = this.metersPerCm();
			const targetGroundMetersPerCm = denominator / 100;
			if (currentGroundMetersPerCm > 0) {
				map.setZoom(map.getZoom() + Math.log2(currentGroundMetersPerCm / targetGroundMetersPerCm));
			}
		}
		if (this.select) this.select.value = "";
	};

	private update(): void {
		if (!this.map || !this.scaleLabel || !this.ruler || !this.equivalence) return;
		const meters = this.metersPerCm();
		const denominator = Math.round(meters * 100);
		this.scaleLabel.textContent = `Merilo 1 : ${denominator.toLocaleString("sl-SI")}`;
		const metersLabel = meters < 10 ? Number(meters.toFixed(2)) : Math.round(meters);
		this.equivalence.textContent = `1 cm na karti je v naravi ${metersLabel} m`;

		const svg = this.ruler;
		svg.replaceChildren();
		const width = 4 * CSS_PIXELS_PER_CM;
		const x0 = 5;
		const baseline = 35;
		const add = (name: string, attrs: Record<string, string>) => {
			const el = document.createElementNS(svg.namespaceURI, name);
			for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
			svg.append(el);
			return el;
		};
		add("path", { d: `M${x0} ${baseline}H${x0 + width}`, class: "topo-scale__line" });
		for (let i = 0; i <= 40; i++) {
			const x = x0 + width * i / 40;
			const tickHeight = i % 10 === 0 ? 13 : i % 5 === 0 ? 9 : 5;
			add("path", { d: `M${x} ${baseline - tickHeight}V${baseline}`, class: "topo-scale__tick" });
		}
		for (let i = 0; i <= 4; i++) {
			const text = add("text", { x: String(x0 + width * i / 4), y: "17", "text-anchor": i === 0 ? "start" : "middle", class: "topo-scale__ground-label" });
			text.textContent = `${metersLabel * i} m`;
		}
	}
}
