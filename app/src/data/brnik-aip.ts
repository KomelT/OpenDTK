// AIP Slovenija, AD 2 LJLJ-3, AD 2.8, točka 2. Preverjeno 30. 12. 2026.
// Od tu vzamemo samo objavljene širine; osi in oznake odsekov so iz OSM.
export const brnikAip = {
	issuer: "Slovenia Control / Kontrola zračnega prometa Slovenije",
	title: "AIP Slovenija – Ljubljana/Brnik (LJLJ)",
	url: "https://aim.sloveniacontrol.si/aim/AIP/LJ_AD_2_LJLJ_en.pdf",
	section: "AD 2.8, točka 2 (str. AD 2 LJLJ-3)",
	edition: "AIRAC AMDT 09/2026, 2026-10-01",
	checked: "2026-12-30",
	widthsMetres: {
		A: 23, B: 30, C: 30, F: 23, G: 23, J: 30, K: 23,
		M: 40, N: 40, P: 35, Q: 23, T: 15, Y: 12,
	},
} as const;

export const brnikTaxiwayOutlineLayers = ["vozna_steza_brnik_rob", "vozna_steza_brnik"] as const;

export function brnikTaxiwayWidth(ref: unknown): number | undefined {
	if (typeof ref !== "string" || !Object.prototype.hasOwnProperty.call(brnikAip.widthsMetres, ref)) return undefined;
	return brnikAip.widthsMetres[ref as keyof typeof brnikAip.widthsMetres];
}
