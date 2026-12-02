import type { Hero, Resources } from './types.ts';

export type ResourceField = keyof Resources;

/** Display names — the field keys are camelCase and leak badly into UI
 * ("ShadowPoints"), so every surface reads them from here. */
export const RESOURCE_FIELD_LABEL: Record<ResourceField, string> = {
  endurance: 'Endurance',
  hope: 'Hope',
  enduranceMax: 'Maximum Endurance',
  hopeMax: 'Maximum Hope',
  fatigue: 'Fatigue',
  shadow: 'Shadow',
  shadowPoints: 'Shadow points',
  shadowScars: 'Shadow scars',
};

/** Current Endurance and Hope can't rise past their maximum (when one
 * is set); nothing goes below zero. */
function bounded(hero: Hero, field: ResourceField, value: number): number {
  const floor = Math.max(0, value);
  if (field === 'endurance' && hero.resources.enduranceMax > 0) return Math.min(floor, hero.resources.enduranceMax);
  if (field === 'hope' && hero.resources.hopeMax > 0) return Math.min(floor, hero.resources.hopeMax);
  return floor;
}

export function applyResourceDelta(hero: Hero, field: ResourceField, delta: number): Hero {
  return { ...hero, resources: { ...hero.resources, [field]: bounded(hero, field, hero.resources[field] + delta) } };
}

export function setResourceValue(hero: Hero, field: ResourceField, value: number): Hero {
  return { ...hero, resources: { ...hero.resources, [field]: bounded(hero, field, value) } };
}
