import type { Component, Dependency, GraphFilterMode } from '@/types'

/** Ids reachable from `startId` by following dependencies in one direction. */
function reach(startId: string, edges: Dependency[], direction: 'dependencies' | 'dependents'): Set<string> {
  const seen = new Set<string>([startId])
  const queue = [startId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined) break
    for (const edge of edges) {
      const [from, to] = direction === 'dependencies' ? [edge.sourceId, edge.targetId] : [edge.targetId, edge.sourceId]
      if (from === current && !seen.has(to)) {
        seen.add(to)
        queue.push(to)
      }
    }
  }
  return seen
}

export function visibleNodeIds(
  components: Component[],
  dependencies: Dependency[],
  focusId: string | null,
  mode: GraphFilterMode,
): Set<string> {
  if (!focusId || mode === 'ALL') return new Set(components.map((c) => c.id))
  const ids = new Set<string>([focusId])
  if (mode === 'DIRECT_DEPENDENCIES') {
    for (const e of dependencies) if (e.sourceId === focusId) ids.add(e.targetId)
  } else if (mode === 'DEPENDENTS') {
    for (const e of dependencies) if (e.targetId === focusId) ids.add(e.sourceId)
  } else {
    for (const id of reach(focusId, dependencies, 'dependents')) ids.add(id)
  }
  return ids
}

export interface NodePosition {
  x: number
  y: number
}

const X_GAP = 250
const Y_GAP = 130

/**
 * Layered layout: a component sits one layer below the lowest component that depends on it,
 * so dependents are above and dependencies below. Ties keep input order.
 */
export function layeredLayout(ids: string[], edges: Dependency[]): Map<string, NodePosition> {
  const idSet = new Set(ids)
  const inner = edges.filter((e) => idSet.has(e.sourceId) && idSet.has(e.targetId))
  const layer = new Map<string, number>(ids.map((id) => [id, 0]))
  // Relax edges repeatedly; the dependency graph is acyclic, and the pass limit guards against cycles.
  for (let pass = 0; pass < ids.length; pass += 1) {
    let changed = false
    for (const e of inner) {
      const next = (layer.get(e.sourceId) ?? 0) + 1
      if (next > (layer.get(e.targetId) ?? 0)) {
        layer.set(e.targetId, next)
        changed = true
      }
    }
    if (!changed) break
  }
  const rows = new Map<number, string[]>()
  for (const id of ids) {
    const l = layer.get(id) ?? 0
    rows.set(l, [...(rows.get(l) ?? []), id])
  }
  const positions = new Map<string, NodePosition>()
  for (const [l, row] of rows) {
    row.forEach((id, index) => positions.set(id, { x: (index - (row.length - 1) / 2) * X_GAP, y: l * Y_GAP }))
  }
  return positions
}

export interface Relation {
  component: Component
  dependency: Dependency
}

/** Components this one depends on, and components that depend on it. */
export function relatedComponents(id: string, components: Component[], dependencies: Dependency[]) {
  const byId = new Map(components.map((c) => [c.id, c]))
  const dependsOn: Relation[] = []
  const dependedOnBy: Relation[] = []
  for (const dependency of dependencies) {
    if (dependency.sourceId === id) {
      const component = byId.get(dependency.targetId)
      if (component) dependsOn.push({ component, dependency })
    } else if (dependency.targetId === id) {
      const component = byId.get(dependency.sourceId)
      if (component) dependedOnBy.push({ component, dependency })
    }
  }
  return { dependsOn, dependedOnBy }
}
