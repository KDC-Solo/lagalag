import { describe, expect, it } from 'vitest';
import examplePackRaw from '../../examples/landmark-pack.example.json?raw';
import { landmarkSketch, startVisit, validateLandmark } from './landmark.ts';
import { chooseWorldMap, clampPoint, validateMapPoint, validateWorldMap } from './worldMap.ts';

const raw = () => JSON.parse(examplePackRaw).landmarks[0];
const landmark = validateLandmark(raw());

describe('world maps', () => {
  const ok = { id: 'm', name: 'A map', image: 'data:image/jpeg;base64,AAAA', width: 400, height: 300 };

  it('accepts an embedded image', () => {
    expect(validateWorldMap(ok).width).toBe(400);
  });

  it('refuses a link: nothing is fetched from elsewhere', () => {
    expect(() => validateWorldMap({ ...ok, image: 'https://example.com/map.jpg' })).toThrow(/data: URL/);
    expect(() => validateWorldMap({ ...ok, image: 'data:image/svg+xml;base64,AAAA' })).toThrow();
  });

  it('needs a size', () => {
    expect(() => validateWorldMap({ ...ok, width: 0 })).toThrow(/width/);
  });

  it('keeps points on the map', () => {
    expect(() => validateMapPoint({ map: 'm', x: 1.2, y: 0.5 }, 'X')).toThrow(/between 0 and 1/);
    expect(clampPoint('m', -0.1, 1.4)).toEqual({ map: 'm', x: 0, y: 1 });
  });

  it('a landmark can name its own map for the sketch', () => {
    expect(validateLandmark({ ...raw(), sketchMap: 'm' }).sketchMap).toBe('m');
    expect(() => validateLandmark({ ...raw(), sketchMap: 7 })).toThrow();
  });

  it('a landmark can say where it lies', () => {
    const l = validateLandmark({ ...raw(), mapPosition: { map: 'm', x: 0.5, y: 0.25 } });
    expect(l.mapPosition).toEqual({ map: 'm', x: 0.5, y: 0.25 });
    expect(() => validateLandmark({ ...raw(), mapPosition: { map: 'm', x: 2, y: 0 } })).toThrow();
  });
});

describe('landmark sketch', () => {
  it('shows only where the company has been, never what is hidden', () => {
    const visit = startVisit(landmark);
    const { nodes, paths } = landmarkSketch(landmark, visit);
    // The way down is behind a flag: not drawn, not even as a "?".
    expect(nodes.map((n) => n.id)).toEqual(['yard']);
    expect(nodes[0].state).toBe('here');
    expect(paths).toEqual([]);
  });

  it('a found path shows an unnamed place until the company goes there', () => {
    const visit = { ...startVisit(landmark), flags: ['knows-cellar'] };
    const { nodes, paths } = landmarkSketch(landmark, visit);
    const cellar = nodes.find((n) => n.id === 'cellar')!;
    expect(cellar.state).toBe('glimpsed');
    expect(cellar.name).toBeNull();
    expect(paths).toHaveLength(1);

    const there = { ...visit, location: 'cellar', visited: [...visit.visited, 'cellar'] };
    const after = landmarkSketch(landmark, there);
    expect(after.nodes.find((n) => n.id === 'cellar')).toMatchObject({ state: 'here', name: expect.any(String) });
    expect(after.nodes.find((n) => n.id === 'yard')!.state).toBe('visited');
  });

  it('a place stays put as more is found', () => {
    const a = landmarkSketch(landmark, startVisit(landmark)).nodes[0];
    const b = landmarkSketch(landmark, { ...startVisit(landmark), flags: ['knows-cellar'] }).nodes.find((n) => n.id === 'yard')!;
    expect([a.x, a.y]).toEqual([b.x, b.y]);
  });

  it('uses the pack\'s own positions when given', () => {
    const r = raw();
    r.locations[0].position = { x: 0.2, y: 0.9 };
    const l = validateLandmark(r);
    expect(landmarkSketch(l, startVisit(l)).nodes[0]).toMatchObject({ x: 0.2, y: 0.9 });
    r.locations[0].position = { x: 3, y: 0 };
    expect(() => validateLandmark(r)).toThrow(/between 0 and 1/);
  });
});

describe('chooseWorldMap', () => {
  const maps = [{ id: 'some-art' }, { id: 'a-sketch' }, { id: 'region' }, { id: 'other-region' }];
  const none = { pinnedTo: [], notWorld: new Set<string>() };

  it('prefers the map the company is marked on', () => {
    expect(chooseWorldMap(maps, { ...none, markerMap: 'other-region', pinnedTo: ['region'] })?.id).toBe('other-region');
  });

  it('then the map landmarks are pinned to', () => {
    expect(chooseWorldMap(maps, { ...none, pinnedTo: ['region'] })?.id).toBe('region');
  });

  it('never a sketch or a picture', () => {
    expect(chooseWorldMap(maps, { ...none, notWorld: new Set(['some-art', 'a-sketch']) })?.id).toBe('region');
    expect(chooseWorldMap(maps.slice(0, 2), { ...none, notWorld: new Set(['some-art', 'a-sketch']) })).toBeNull();
  });
});

describe('havens on a map', () => {
  const base = { id: 'm', name: 'M', image: 'data:image/png;base64,AAAA', width: 2, height: 1 };
  it('keeps named havens and refuses one off the map', () => {
    const m = validateWorldMap({ ...base, havens: [{ name: 'Invented Inn', x: 0.5, y: 0.5, recommended: true }] });
    expect(m.havens).toEqual([{ name: 'Invented Inn', x: 0.5, y: 0.5, recommended: true }]);
    expect(() => validateWorldMap({ ...base, havens: [{ name: 'Nowhere', x: 2, y: 0 }] })).toThrow();
    expect(() => validateWorldMap({ ...base, havens: [{ x: 0.1, y: 0.1 }] })).toThrow(/needs a name/);
  });
});
