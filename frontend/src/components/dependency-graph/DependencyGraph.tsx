import '@xyflow/react/dist/style.css'
import { useMemo } from 'react'
import {
  Background, Controls, Handle, MarkerType, MiniMap, Panel, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Edge, type Node, type NodeProps,
} from '@xyflow/react'
import type { Component, Dependency, RiskLevel } from '@/types'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { riskColors, riskStyles } from '@/components/risk/riskStyles'
import { layeredLayout } from '@/lib/graph'
import { componentTypeLabels, dependencyKindLabels } from '@/lib/labels'
import { GraphLegend } from './GraphLegend'

/** Extra per-node information for the impact graph. */
export interface GraphAnnotation {
  impactLevel?: RiskLevel
  isTarget?: boolean
}

type ComponentNodeData = {
  name: string
  typeLabel: string
  level: RiskLevel | null
  levelLabel: string
  isTarget: boolean
  selected: boolean
  ariaLabel: string
  onSelect: (id: string) => void
}
type ComponentFlowNode = Node<ComponentNodeData, 'component'>

const handleClass = '!h-1 !w-1 !border-0 !bg-transparent'

function ComponentNode({ id, data }: NodeProps<ComponentFlowNode>) {
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className={handleClass} />
      <button
        type="button"
        onClick={() => data.onSelect(id)}
        aria-pressed={data.selected}
        aria-label={data.ariaLabel}
        className={`nodrag nopan block w-[200px] rounded border bg-white px-3 py-2 text-left shadow-sm ${
          data.selected ? 'border-accent ring-2 ring-accent' : 'border-slate-300 hover:border-slate-500'
        }`}
      >
        {data.isTarget && <span className="mb-0.5 block text-[10px] font-medium text-slate-600">Component being changed</span>}
        <span className="block truncate font-mono text-xs font-semibold text-slate-900">{data.name}</span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">{data.typeLabel}</span>
          {data.level && (
            <Badge className={riskStyles[data.level].badge} dotClassName={riskStyles[data.level].dot}>
              {data.levelLabel} {data.level}
            </Badge>
          )}
        </span>
      </button>
      <Handle type="source" position={Position.Bottom} isConnectable={false} className={handleClass} />
    </>
  )
}

const nodeTypes = { component: ComponentNode }

interface DependencyGraphProps {
  components: Component[]
  /** Edges to draw; endpoints missing from `components` are ignored. */
  dependencies: Dependency[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onReset?: () => void
  annotations?: Record<string, GraphAnnotation>
  canvasClassName?: string
  ariaLabel: string
}

function GraphCanvas({ components, dependencies, selectedId, onSelect, onReset, annotations, canvasClassName = 'h-[520px]', ariaLabel }: DependencyGraphProps) {
  const { fitView } = useReactFlow<ComponentFlowNode, Edge>()
  const impactMode = annotations !== undefined

  const ids = useMemo(() => components.map((c) => c.id), [components])
  const edgesInGraph = useMemo(() => {
    const present = new Set(ids)
    return dependencies.filter((d) => present.has(d.sourceId) && present.has(d.targetId))
  }, [dependencies, ids])
  const positions = useMemo(() => layeredLayout(ids, edgesInGraph), [ids, edgesInGraph])

  const nodes = useMemo<ComponentFlowNode[]>(
    () =>
      components.map((c) => {
        const annotation = annotations?.[c.id]
        const level = annotation?.isTarget ? null : (annotation?.impactLevel ?? c.riskLevel)
        const levelLabel = impactMode ? 'Impact' : 'Risk'
        const typeLabel = componentTypeLabels[c.type]
        return {
          id: c.id,
          type: 'component',
          position: positions.get(c.id) ?? { x: 0, y: 0 },
          selected: c.id === selectedId,
          data: {
            name: c.name,
            typeLabel,
            level,
            levelLabel,
            isTarget: annotation?.isTarget ?? false,
            selected: c.id === selectedId,
            ariaLabel: `${c.name}, ${typeLabel}${level ? `, ${levelLabel.toLowerCase()} ${level}` : ', component being changed'}`,
            onSelect,
          },
        }
      }),
    [components, annotations, impactMode, positions, selectedId, onSelect],
  )

  const edges = useMemo<Edge[]>(() => {
    const names = new Map(components.map((c) => [c.id, c.name]))
    return edgesInGraph.map((d) => {
      const active = selectedId !== null && (d.sourceId === selectedId || d.targetId === selectedId)
      const color = active ? '#1d4ed8' : '#94a3b8'
      return {
        id: d.id,
        source: d.sourceId,
        target: d.targetId,
        type: 'smoothstep',
        label: dependencyKindLabels[d.kind],
        ariaLabel: `${names.get(d.sourceId)} ${dependencyKindLabels[d.kind]} ${names.get(d.targetId)}`,
        markerEnd: { type: MarkerType.ArrowClosed, color },
        style: { stroke: color, strokeWidth: active ? 2 : 1.25, strokeDasharray: d.kind === 'CONFIG_REFERENCE' ? '5 4' : undefined },
        labelStyle: { fontSize: 10, fill: '#475569' },
        labelBgStyle: { fill: '#f8fafc' },
        labelBgPadding: [4, 2],
      }
    })
  }, [components, edgesInGraph, selectedId])

  const handleReset = () => {
    onReset?.()
    void fitView({ padding: 0.2, duration: 200 })
  }

  return (
    <div className={`rounded border border-slate-200 bg-slate-50 ${canvasClassName}`}>
      <ReactFlow
        // Remount when the visible set changes so the view refits to the new nodes.
        key={ids.join(',')}
        aria-label={ariaLabel}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onPaneClick={() => onSelect(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.3}
        maxZoom={1.75}
      >
        <Background gap={20} color="#e2e8f0" />
        <Controls showInteractive={false} fitViewOptions={{ padding: 0.2 }} />
        <MiniMap<ComponentFlowNode>
          pannable
          zoomable
          ariaLabel="Graph mini-map"
          nodeColor={(node) => riskColors[node.data.level ?? 'UNKNOWN']}
        />
        <Panel position="top-right">
          <Button onClick={handleReset}>Reset view</Button>
        </Panel>
      </ReactFlow>
    </div>
  )
}

export function DependencyGraph(props: DependencyGraphProps) {
  return (
    <div className="space-y-3">
      <ReactFlowProvider>
        <GraphCanvas {...props} />
      </ReactFlowProvider>
      <GraphLegend mode={props.annotations ? 'impact' : 'risk'} />
    </div>
  )
}
