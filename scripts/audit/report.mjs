// Turns the measurements of scripts/audit/run.mjs into build/audit/report.md: a table per theme,
// and Armada Light against Armada state by state.
import { writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// A state's strength in Armada Light is flagged when it is more than this many steps of the gray
// ramp away from its strength in Armada. Three quarters of a step: Orca's recipes that take no
// color from the theme, a few % of the text color over the frame (the icon rail, the left
// sidebar's search box), land up to 0.6 of a step apart in the two themes, only because the light
// ramp is spaced unlike the dark one. A difference past that is a choice one of the themes made.
// AUDIT_STEP_THRESHOLD changes it.
const DEFAULT_THRESHOLD = 0.75;
const J = JSON.stringify;

const THEMES = {
  dark: { title: "Armada", file: "armada.ts" },
  light: { title: "Armada Light", file: "armada-light.ts" },
};

// The theme sources, found as scripts/build-theme.mjs finds them
function sources(root, buildArgs) {
  const dark = resolve(buildArgs[0] ?? resolve(root, "../tachi-code/src/entrypoints/code/shiki/themes/armada.ts"));
  return { dark, light: resolve(buildArgs[1] ?? resolve(dirname(dark), "armada-light.ts")) };
}

/** The threshold for the comparison, from AUDIT_STEP_THRESHOLD if it is set. */
export function stepThreshold() {
  const threshold = Number(process.env.AUDIT_STEP_THRESHOLD ?? DEFAULT_THRESHOLD);
  if (!(threshold > 0) || !Number.isFinite(threshold)) {
    throw new Error(`AUDIT_STEP_THRESHOLD is ${J(process.env.AUDIT_STEP_THRESHOLD)}; it takes a number of steps above 0, such as 0.5`);
  }
  return threshold;
}

/** The theme's named palette, from its Tachi Code source, as plain name: color pairs. */
export async function readPalette(root, buildArgs, name) {
  const { palette } = await import(pathToFileURL(sources(root, buildArgs)[name]).href);
  return Object.fromEntries(Object.entries(palette).filter(([, value]) => typeof value === "string"));
}

function rgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function luminance(hex) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A theme's gray ramp: white and its neutralNN colors, darkest first. Each is a step. A color's
 * place on it is counted in steps, between two of them by contrast (the log of luminance + 0.05,
 * which is what a contrast ratio divides), and past either end by the nearest step's spacing.
 */
export function rampOf(palette) {
  const seen = new Map();
  for (const [name, value] of Object.entries(palette)) {
    if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) continue;
    if (name !== "white" && !/^neutral\d+$/.test(name)) continue;
    const hex = value.toUpperCase();
    if (!seen.has(hex)) seen.set(hex, name);
  }
  const steps = [...seen].map(([hex, name]) => ({ hex, name, t: Math.log(luminance(hex) + 0.05) }));
  steps.sort((a, b) => a.t - b.t);
  return steps;
}

export function placeOnRamp(ramp, hex) {
  const t = Math.log(luminance(hex) + 0.05);
  const last = ramp.length - 1;
  let i = 0;
  while (i < last - 1 && t > ramp[i + 1].t) i++;
  const [a, b] = [ramp[i], ramp[i + 1]];
  return i + (t - a.t) / (b.t - a.t);
}

function namesOf(palette) {
  const names = new Map();
  for (const [name, value] of Object.entries(palette)) {
    if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) continue;
    const hex = value.toUpperCase();
    // The ramp's name first, where a gray has two
    if (!names.has(hex) || /^neutral\d+$|^white$/.test(name)) names.set(hex, name);
  }
  return names;
}

/** Each result with its contrast, its distance on the ramp, and palette names. */
function analyse(run, palette) {
  const ramp = rampOf(palette);
  const names = namesOf(palette);
  const rampIndex = new Map(ramp.map((step, index) => [step.hex, index]));
  return run.results.map((result) => {
    if (result.error) return result;
    const ratio = contrast(result.fill, result.base);
    const both = rampIndex.has(result.fill) && rampIndex.has(result.base);
    return {
      ...result,
      ratio,
      steps: both ? Math.abs(rampIndex.get(result.fill) - rampIndex.get(result.base)) : null,
      stepsApprox: Math.abs(placeOnRamp(ramp, result.fill) - placeOnRamp(ramp, result.base)),
      fillName: names.get(result.fill) ?? null,
      baseName: names.get(result.base) ?? null,
      // Under half the region in one color: a gradient, a pattern or text read as the fill
      uncertain: result.fillShare < 0.5 || result.baseShare < 0.5,
    };
  });
}

const fixed = (value, digits = 2) => value.toFixed(digits);
const color = (hex, name) => (name ? `\`${hex}\` ${name}` : `\`${hex}\``);
const cell = (text) => String(text).replace(/\|/g, "\\|");

function themeTable(rows, outDir, reportDir) {
  const lines = [
    "| # | State | Kind | On | Painted fill | Surface | Contrast | Steps |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  rows.forEach((row, index) => {
    const shot = row.shot ? `[${index + 1}](${relative(reportDir, join(outDir, row.shot))})` : String(index + 1);
    if (row.error) {
      lines.push(`| ${shot} | ${cell(row.name)} | ${row.kind} | ${cell(row.on)} | ${row.skipped ? "skipped" : "not measured"}: ${cell(row.error)} | | | |`);
      return;
    }
    const steps = row.steps !== null ? String(row.steps) : `≈${fixed(row.stepsApprox, 1)}`;
    const mark = row.uncertain ? " (?)" : "";
    lines.push(
      `| ${shot} | ${cell(row.name)} | ${row.kind} | ${cell(row.on)} | ${color(row.fill, row.fillName)}${mark} | ${color(row.base, row.baseName)} | ${fixed(row.ratio)}:1 | ${steps} |`,
    );
  });
  return lines.join("\n");
}

function comparison(dark, light, threshold) {
  const byName = new Map(dark.map((row) => [row.name, row]));
  const lines = [
    "| State | Kind | Armada | Armada Light | Steps, dark → light | |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  const flagged = [];
  for (const row of light) {
    const other = byName.get(row.name);
    if (!other || other.error || row.error) {
      lines.push(`| ${cell(row.name)} | ${row.kind} | ${other && !other.error ? `${fixed(other.ratio)}:1` : "—"} | ${row.error ? "—" : `${fixed(row.ratio)}:1`} | | not compared |`);
      continue;
    }
    const delta = row.stepsApprox - other.stepsApprox;
    const flag = Math.abs(delta) > threshold;
    if (flag) flagged.push({ name: row.name, delta });
    const direction = delta > 0 ? "stronger" : "weaker";
    lines.push(
      `| ${cell(row.name)} | ${row.kind} | ${fixed(other.ratio)}:1 | ${fixed(row.ratio)}:1 | ${fixed(other.stepsApprox, 1)} → ${fixed(row.stepsApprox, 1)} | ${flag ? `**${direction} by ${fixed(Math.abs(delta), 1)}**` : ""} |`,
    );
  }
  return { table: lines.join("\n"), flagged };
}

export async function writeReport({ root, outDir, runs, measured, buildArgs }) {
  const threshold = stepThreshold();
  const analysed = {};
  for (const [name, run] of Object.entries(runs)) {
    // Each run with the palette it was measured with (a run from before that was kept: today's)
    run.palette ??= await readPalette(root, buildArgs, name);
    analysed[name] = analyse(run, run.palette);
  }

  const reportPath = join(outDir, "report.md");
  const reportDir = dirname(reportPath);
  const out = ["# State audit", ""];
  for (const name of Object.keys(THEMES)) {
    const run = runs[name];
    if (!run) continue;
    const when = measured.includes(name) ? "this run" : "an earlier run";
    out.push(`- ${THEMES[name].title}: ${when}, ${run.date}; Orca ${run.orca}; plugin ${run.plugin} at ${run.commit}.`);
  }
  out.push(
    "",
    "Each state's fill and the surface under it are the colors most pixels of each region have, in a screenshot of a hidden Orca. " +
      "Contrast is WCAG's. Steps is the distance on the theme's gray ramp (white and its `neutral` colors): a whole number where both colors are on it, " +
      "and ≈ a fraction where either is not, placed between the two ramp colors it falls between by contrast. " +
      "(?) marks a reading where under half the region was one color. The numbers link to the screenshots.",
    "",
  );

  if (analysed.dark && analysed.light) {
    const { table, flagged } = comparison(analysed.dark, analysed.light, threshold);
    out.push(
      "## Armada Light against Armada",
      "",
      `A state is flagged when its distance on the ramp in Armada Light differs from Armada's by more than ${threshold} of a step. ` +
        "Light grays sit closer together in contrast than dark ones, so a ratio in Armada Light runs lower than Armada's for the same number of steps; the steps are what is compared.",
      "",
      flagged.length > 0
        ? `${flagged.length} flagged, largest first: ${flagged
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
            .map(({ name, delta }) => `${name} (${delta > 0 ? "+" : "−"}${fixed(Math.abs(delta), 1)})`)
            .join("; ")}.`
        : "None flagged.",
      "",
      table,
      "",
    );
  }

  for (const name of Object.keys(THEMES)) {
    if (!analysed[name]) continue;
    const ramp = rampOf(runs[name].palette);
    out.push(
      `## ${THEMES[name].title}`,
      "",
      `Ramp, darkest first: ${ramp.map((step) => `${step.name} \`${step.hex}\``).join(", ")}.`,
      "",
      themeTable(analysed[name], outDir, reportDir),
      "",
    );
  }

  await writeFile(reportPath, out.join("\n"));
  return reportPath;
}
