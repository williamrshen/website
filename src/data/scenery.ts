import type { SceneryConfig } from '../garden/scenery.ts'
import { contact } from './contact.ts'
import { experience } from './experience.ts'
import { projectPlants } from './garden.ts'
import { projectEntries } from './projectEntries.ts'

/**
 * Scenery down the page: a few small scenes beside the blocks, in either margin. Blocks are the
 * page's sections (by id) and the footer. Scene objects use the garden's object types; `opens` on
 * a scene or an object makes it open a detail dialog or a `#<section>/<item>` panel when clicked.
 * Positions are in tiles relative to the scene's anchor, with +x toward the lower right of the
 * screen and +y toward the lower left. See `SceneryConfig` for the rest.
 */
export const scenery: SceneryConfig = {
  minMargin: 84,
  fullMargin: 136,
  marginTiles: 8.6,
  unit: { min: 10, max: 26 },
  blocks: {
    about: {
      // A log cabin, its mailbox at the gate (it opens the contact details).
      left: {
        down: 9, out: 5.3, compact: true,
        islands: [{ x: 0, y: 0, radius: 2.3 }],
        objects: [
          { id: 'pine', type: 'pine', x: -1.3, y: -1.3, scale: 0.55 },
          { id: 'cabin', type: 'house', chimney: true, width: 2, depth: 1.5 },
          { id: 'mailbox', type: 'mailbox', x: 1.5, y: -0.2, opens: { label: 'say hello', detail: contact } },
          { id: 'rock', type: 'rock', x: -0.3, y: 1.4, scale: 0.3 },
        ],
      },
      // A young oak among rocks.
      right: {
        down: 4.5, out: 3.2,
        islands: [{ x: 0.8, y: -0.8, radius: 2 }],
        objects: [
          { id: 'oak', type: 'oak', x: 0.7, y: -1.9, scale: 0.28, seed: 2198020462 },
          { id: 'rock', type: 'rock', x: -0.7, y: -0.9, scale: 0.42 },
          { id: 'pebble', type: 'rock', x: -0.2, y: -1.2, scale: 0.26 },
        ],
      },
    },
    experience: {
      // A lone lamp.
      left: {
        down: 8, out: 3.3,
        islands: [{ x: 0, y: 0, radius: 0.9 }],
        objects: [{ id: 'lamp', type: 'lamppost' }],
      },
      // A workshop with a signpost: one sign per role.
      right: {
        down: 6, out: 5.1, compact: true,
        opens: { label: 'experience', href: `#experience/${experience[0].id}` },
        islands: [{ x: 0, y: 0, radius: 2.1 }],
        objects: [
          { id: 'shed', type: 'house', shed: true, width: 1.6, depth: 1.3, wallHeight: 0.95 },
          { id: 'signpost', type: 'signpost', x: -0.4, y: 1.4, boards: experience.length },
          { id: 'lamp', type: 'lamppost', x: 0.5, y: -1.4 },
        ],
      },
    },
    work: {
      // A raised bed with one plant per project, as in the garden.
      left: {
        down: 6, out: 5.1,
        opens: { label: 'projects', href: `#work/${projectEntries[0].id}` },
        islands: [{ x: 0, y: 0, radius: 2.2 }],
        objects: [
          { id: 'planter', type: 'planter', length: 2.6, width: 0.8 },
          ...projectPlants.map((plant, index) => ({
            id: plant.id, type: 'specimen' as const, species: plant.species, scale: 0.8,
            x: -1 + index * (2 / Math.max(1, projectPlants.length - 1)), y: 0,
          })),
          { id: 'pine', type: 'pine', x: -1.2, y: -1.4, scale: 0.45 },
        ],
      },
    },
    hobbies: {
      left: {
        down: 7, out: 5.1,
        islands: [{ x: 0, y: 0, radius: 2.2 }],
        objects: [
          { id: 'portal', type: 'portal', x: -1.1, y: -0.9, opens: { label: 'MCSR Ranked', href: '#hobbies/mcsr' } },
          { id: 'cube', type: 'puzzleCube', x: 1.2, y: 1.1, opens: { label: 'Speedcubing', href: '#hobbies/speedcubing' } },
        ],
      },
      right: {
        down: 7, out: 5.1,
        islands: [{ x: 0, y: 0, radius: 2.2 }],
        objects: [
          { id: 'tetromino', type: 'tetromino', shape: 'T', x: -1.6, y: -1.3, opens: { label: 'TETR.IO', href: '#hobbies/tetris' } },
          { id: 'table', type: 'pingpong', x: 0.7, y: 0.9, opens: { label: 'Table Tennis', href: '#hobbies/table-tennis' } },
        ],
      },
    },
    footer: {
      // A bench under a lamp; across the page, a pond.
      left: {
        down: 3, out: 4.8,
        islands: [{ x: 0, y: 0, radius: 2 }],
        objects: [
          { id: 'bench', type: 'bench', x: -0.6, y: -0.4 },
          { id: 'lamp', type: 'lamppost', x: 0.9, y: -0.9 },
        ],
      },
      right: {
        down: 3, out: 4.8,
        islands: [{ x: 0, y: 0, radius: 2 }],
        objects: [{ id: 'pond', type: 'pond', radius: 1.15 }],
      },
    },
  },
}
