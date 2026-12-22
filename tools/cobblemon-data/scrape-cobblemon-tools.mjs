#!/usr/bin/env node
/**
 * Relève les attaques de chaque Pokémon et de chaque forme sur https://cobblemon.tools/pokedex/
 * (onglets niveau, CT, œuf et tuteur), pour que build-mod.mjs les reprenne telles quelles.
 *
 * Chaque forme a sa propre page (slowbro, slowbro-galar, ursaluna-bloodmoon...) : les formes
 * qui n'ont pas les mêmes attaques que leur forme de base sont donc bien séparées.
 *
 * Usage : node tools/cobblemon-data/scrape-cobblemon-tools.mjs
 * Sortie : tools/cobblemon-data/cobblemon-tools-moves.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://cobblemon.tools';
/** Pages ignorées : variantes d'apparition (-bias), Gigamax, méga-évolutions, Éthernatos Infinimax. */
const SKIP = /-bias$|-gmax$|-mega(-[xyz])?$|^eternatus-eternamax$/;

const search = await fetch(`${SITE}/api/v1/pokedex/search`, {
	method: 'POST',
	headers: { 'Content-Type': 'application/json' },
	body: JSON.stringify({
		species: '', implemented: true, form: 'all', types: ['all'], generations: ['all'], ev_yields: ['all'], riding: 'all',
	}),
}).then(r => r.json());

const pages = search.results.map(p => p.url).filter(url => !SKIP.test(url.split('/').pop()));
console.log(`${pages.length} pages à relever...`);

function parseTab(html, id) {
	const start = html.indexOf(`id="${id}"`);
	if (start < 0) return [];
	const end = html.indexOf('</table>', start);
	const rows = html.slice(start, end).split('<tr>').slice(2);
	return rows.map(row => {
		const move = /href="\/pokedex\/moves\/([^"]+)"/.exec(row)?.[1];
		if (!move) throw new Error(`Ligne sans attaque (${id}) : ${row.slice(0, 200)}`);
		if (id !== 'levelup') return move;
		return [Number(/<td>\s*(\d+)\s*<\/td>/.exec(row)[1]), move];
	});
}

const out = {};
let next = 0;
async function worker() {
	while (next < pages.length) {
		const url = pages[next++];
		const html = await fetch(SITE + url).then(r => {
			if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
			return r.text();
		});
		out[decodeURIComponent(url.split('/').pop())] = {
			L: parseTab(html, 'levelup'), tm: parseTab(html, 'tm'), egg: parseTab(html, 'egg'), tutor: parseTab(html, 'tutor'),
		};
	}
}
await Promise.all(Array.from({ length: 6 }, worker));

const lines = Object.keys(out).sort().map(slug => `${JSON.stringify(slug)}: ${JSON.stringify(out[slug])}`);
fs.writeFileSync(path.join(HERE, 'cobblemon-tools-moves.json'), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} pages enregistrées dans cobblemon-tools-moves.json`);
