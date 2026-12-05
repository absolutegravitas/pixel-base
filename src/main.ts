// Pixel Base - panel entry point.
// Phase 3: isometric office + animated characters driven by simulated (demo) agents.

import * as audio from './audio'
import { bubbleFor, drawBubble, drawCharacter, LOOKS, lookOf, STATUS_COLOR } from './character'
import { DemoDirector } from './demo'
import { Docks } from './docks'
import type { AgentRow, WorkspaceRow } from './docks'
import { AgentFeed, settingsKeyOf } from './feed'
import type { HostLike } from './feed'
import { PRESETS, applyLayout, exportLayout, parseLayout, resolveLayout } from './layout'
import { customLooks, parseLooks, pickLook, setCustomLooks } from './looks'
import { loadRunsAndSubagents, noteFor } from './notes'
import type { RunInfo } from './notes'
import { isSubagentId, subagentCharId, subagentLabel, subagentTag } from './subagents'
import type { SubagentInfo } from './subagents'
import { DEMO_USAGE, demoLimits, loadLimits, loadUsage } from './usage'
import type { LimitsData, LimitsState, UsageData, UsageState } from './usage'
import { NavGrid } from './nav'
import { DESKS, HANGOUTS, roomAt, roomName } from './rooms'
import type { RoomId } from './rooms'
import { buildOffice } from './scene'
import { Sim } from './sim'
import * as store from './store'
import { RES } from './gfx'
import { motifFor } from './motifs'
import { THEMES, getTheme, setTheme } from './theme'
import { Viewport } from './viewport'
import { World } from './world'

let BG = getTheme().bg

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node as T
}

const stage = el<HTMLDivElement>('stage')
const canvas = el<HTMLCanvasElement>('view')
const zoomLabel = el<HTMLSpanElement>('zoom')
const statusText = el<HTMLSpanElement>('statusText')
const statusDot = el<HTMLElement>('statusDot')
const demoBtn = el<HTMLButtonElement>('demo')
const ctx = canvas.getContext('2d')
if (!ctx) throw new Error('2D canvas is not available')

let office = buildOffice()
let nav = new NavGrid(office.solids)
let sim = new Sim(nav, DESKS, HANGOUTS)
let world = new World(office, sim)
let demo = new DemoDirector(sim)
const view = new Viewport(office.width, office.height) // the office keeps its size across themes and desk layouts

// --- drawing ---------------------------------------------------------------------------------

let drawQueued = false
function requestDraw(): void {
  if (drawQueued) return
  drawQueued = true
  requestAnimationFrame(() => {
    drawQueued = false
    draw()
  })
}

function draw(): void {
  const c = ctx as CanvasRenderingContext2D
  const dpr = window.devicePixelRatio || 1
  const w = Math.max(1, Math.round(view.vw * dpr))
  const h = Math.max(1, Math.round(view.vh * dpr))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.fillStyle = BG
  c.fillRect(0, 0, view.vw, view.vh)
  // Hard pixels when the bitmap is magnified, smooth resampling when it is shrunk (the bitmap has
  // RES device pixels per world pixel, so it is shrunk whenever zoom * dpr is below RES).
  c.imageSmoothingEnabled = view.zoom * dpr < RES
  c.imageSmoothingQuality = 'high'
  c.drawImage(world.canvas, view.originX(), view.originY(), office.width * view.zoom, office.height * view.zoom)
  zoomLabel.textContent = `${Math.round(view.zoom * 100)}%`
  placeNotes()
}

// --- animation loop (runs only while there are characters and the panel is visible) -----------

const FRAME_MS = 50 // 20 fps is plenty for pixel art
const SYNC_MS = 250 // how often live statuses are re-derived (done -> completed -> celebrating -> idle)
let rafId = 0
let lastNow = 0
let lastCompose = 0
let lastSync = 0
let dirty = true

function loop(now: number): void {
  rafId = 0
  const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000))
  lastNow = now
  const active = sim.chars.size > 0 && !document.hidden
  if (active) {
    if (demoOn) demo.update(dt)
    else if (now - lastSync >= SYNC_MS) {
      lastSync = now
      syncLive()
    }
    sim.update(dt)
  }
  if (dirty || (active && now - lastCompose >= FRAME_MS)) {
    const forced = dirty
    dirty = false
    lastCompose = now
    world.compose()
    refreshCard()
    refreshDocks(forced)
    refreshNotes()
    draw()
  }
  if (active) rafId = requestAnimationFrame(loop)
}

function kick(): void {
  dirty = true
  if (!rafId) {
    lastNow = performance.now()
    rafId = requestAnimationFrame(loop)
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) kick()
})

/** True until the user pans or zooms: then resizing and folding docks re-fit the office. */
let autoFit = true
let docksReady = false

function resize(): void {
  const rect = stage.getBoundingClientRect()
  // A hidden or not yet laid out panel has no size: wait for a real one instead of fitting to nothing.
  if (rect.width < 8 || rect.height < 8) return
  const first = view.vw === 1 && view.vh === 1
  view.resize(rect.width, rect.height)
  if (first) view.fit()
  else if (autoFit && docksReady) applyInsets()
  requestDraw()
}
new ResizeObserver(resize).observe(stage)
resize()

// --- camera interaction ----------------------------------------------------------------------

let drag: { id: number; x: number; y: number; startX: number; startY: number; moved: boolean } | null = null

canvas.addEventListener('pointerdown', (e) => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false }
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
    drag.moved = true
    canvas.classList.add('drag')
  }
  if (!drag.moved) return
  autoFit = false
  view.panBy(e.clientX - drag.x, e.clientY - drag.y)
  drag.x = e.clientX
  drag.y = e.clientY
  requestDraw()
})
canvas.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const wasClick = !drag.moved
  drag = null
  canvas.classList.remove('drag')
  if (wasClick) {
    const rect = canvas.getBoundingClientRect()
    const wx = (e.clientX - rect.left - view.originX()) / view.zoom
    const wy = (e.clientY - rect.top - view.originY()) / view.zoom
    select(world.hitTest(wx, wy))
  }
})
canvas.addEventListener('pointercancel', () => {
  drag = null
  canvas.classList.remove('drag')
})

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    autoFit = false
    const rect = canvas.getBoundingClientRect()
    view.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - rect.left, e.clientY - rect.top)
    requestDraw()
  },
  { passive: false }
)
/** Fit the office between the docks and keep it fitted while docks fold and the panel resizes. */
function fitView(): void {
  autoFit = true
  if (docksReady) applyInsets()
  else view.fit()
}
canvas.addEventListener('dblclick', () => {
  fitView()
  requestDraw()
})

function bind(id: string, action: () => void): void {
  el<HTMLButtonElement>(id).addEventListener('click', () => {
    action()
    requestDraw()
  })
}
bind('zin', () => {
  autoFit = false
  view.step(1)
})
bind('zout', () => {
  autoFit = false
  view.step(-1)
})
bind('fit', fitView)
bind('one', () => {
  autoFit = false
  view.actualSize()
})

window.addEventListener('keydown', (e) => {
  if (e.key === '+' || e.key === '=') {
    autoFit = false
    view.step(1)
  } else if (e.key === '-') {
    autoFit = false
    view.step(-1)
  } else if (e.key === '0') fitView()
  else if (e.key === 'Escape') select(null)
  else return
  requestDraw()
})

// --- selection & profile card ----------------------------------------------------------------

const card = el<HTMLDivElement>('card')
const avatar = el<HTMLCanvasElement>('avatar')
const cName = el<HTMLDivElement>('cname')
const cStatus = el<HTMLDivElement>('cstatus')
const cWhere = el<HTMLDivElement>('cwhere')
const cDesk = el<HTMLDivElement>('cdesk')
const cKind = el<HTMLDivElement>('ckind')
const cTask = el<HTMLDivElement>('ctask')
const cLook = el<HTMLSpanElement>('clook')
const avatarCtx = avatar.getContext('2d') as CanvasRenderingContext2D

const STATUS_LABEL = {
  idle: 'Idle',
  working: 'Working',
  thinking: 'Thinking',
  waiting: 'Waiting',
  blocked: 'Blocked',
  completed: 'Completed',
  celebrating: 'Celebrating',
  failed: 'Failed'
} as const

const MODE_LABEL = {
  seated: 'at desk',
  sitting: 'sitting down',
  rising: 'getting up',
  walking: 'walking',
  standing: 'standing'
} as const

/** The files the agent's last run touched most (base names only), as bars. */
function renderHeat(hot: Array<{ name: string; edits: number; reads: number }>): void {
  cHeat.replaceChildren()
  cHeat.hidden = hot.length === 0
  const top = Math.max(1, ...hot.map((h) => h.edits * 2 + h.reads))
  for (const h of hot) {
    const row = document.createElement('div')
    row.className = 'hr'
    const name = document.createElement('span')
    name.className = 'hn'
    name.textContent = h.name
    name.title = `${h.name}: ${h.edits} edit${h.edits === 1 ? '' : 's'}, ${h.reads} read${h.reads === 1 ? '' : 's'}`
    const bar = document.createElement('i')
    bar.className = 'hb'
    bar.style.width = `${Math.max(4, Math.round(((h.edits * 2 + h.reads) / top) * 50))}px`
    row.append(name, bar)
    cHeat.append(row)
  }
}

function isCrew(id: string): boolean {
  return id.startsWith('crew-')
}

function select(id: string | null): void {
  editFor = null
  world.selectedId = id && sim.chars.has(id) ? id : null
  card.hidden = world.selectedId === null
  kick()
}

let cardKey = ''
function refreshCard(): void {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  if (!ch) {
    card.hidden = true
    return
  }
  card.hidden = false
  const status = ch.info.status
  const d = ch.info.details
  const ageSec = d ? Math.max(0, Math.floor((Date.now() + clockOffset - d.since) / 1000)) : 0
  const hot = (demoOn ? demo.runs : runs).get(ch.info.id)?.hot ?? []
  const key = `${ch.info.name}|${JSON.stringify(hot)}|${status}|${ch.mode}|${roomAt(ch.gx, ch.gy).id}|${ch.lookId}|${d?.task ?? ''}|${d ? ageSec : ''}`
  if (key !== cardKey) {
    cardKey = key
    cName.textContent = ch.info.name
    cStatus.textContent = STATUS_LABEL[status]
    cStatus.style.setProperty('--dot', STATUS_COLOR[status])
    cWhere.textContent = `${roomName(roomAt(ch.gx, ch.gy).id)} · ${MODE_LABEL[ch.mode]}`
    cDesk.textContent = ch.desk.id.toUpperCase()
    cLook.textContent = LOOKS[ch.lookId].name
    // Facts reported by Orca itself (live mode only).
    cKind.textContent = d ? `${d.kind || 'agent'} · Orca: ${d.orcaState} for ${formatAge(ageSec)}` : isCrew(ch.info.id) ? 'Idle crew · not an agent' : 'Simulated agent'
    if (d && !d.terminalId) cKind.textContent += ' · no terminal'
    cTask.textContent = d?.task ? `Task: ${d.task}` : d?.title ? d.title : ''
    cTask.hidden = !cTask.textContent
    renderHeat(hot)
    refreshActions()
  }
  avatarCtx.setTransform(1, 0, 0, 1, 0, 0)
  avatarCtx.clearRect(0, 0, avatar.width, avatar.height)
  avatarCtx.setTransform(6, 0, 0, 6, 0, 0)
  avatarCtx.imageSmoothingEnabled = false
  drawCharacter(avatarCtx, 9, 29, lookOf(ch.lookId), { pose: 'stand', view: 'front', flip: false, t: ch.t, mood: 'none', lift: 0 })
}

// --- agent actions (Phase 5): view-only, routed through the plugin's worker ----------------------

const cActions = el<HTMLDivElement>('cactions')
const cFocus = el<HTMLButtonElement>('cfocus')
const cOpen = el<HTMLButtonElement>('copen')
const cMsg = el<HTMLDivElement>('cmsg')
const cEdit = el<HTMLDivElement>('cedit')
const cHeat = el<HTMLDivElement>('cheat')
const cNameInput = el<HTMLInputElement>('cnameinput')
const cRoom = el<HTMLSelectElement>('croom')
/** The agent whose name and room the edit row currently shows (so typing is never overwritten). */
let editFor: string | null = null
let msgTimer: ReturnType<typeof setTimeout> | undefined

function showMessage(text: string, tone: 'ok' | 'error'): void {
  cMsg.textContent = text
  cMsg.dataset.tone = tone
  cMsg.hidden = false
  clearTimeout(msgTimer)
  msgTimer = setTimeout(() => (cMsg.hidden = true), 4500)
}

/** Ask this plugin's worker to act (Orca only lets workers focus terminals / open workspaces). */
async function callWorker(name: string, input: unknown): Promise<unknown> {
  if (!host) throw Object.assign(new Error('Not running inside Orca'), { code: 'unavailable' })
  if (host.plugin?.request) return host.plugin.request(name, input, { timeoutMs: 8000 })
  const res = (await host.host.call('plugin.request', { name, input, timeoutMs: 8000 })) as { output: unknown }
  return res.output
}

function explain(error: unknown): string {
  const e = (error ?? {}) as { code?: string; message?: string }
  switch (e.code) {
    case 'capability_denied':
    case 'consent_required':
      return 'Pixel Base needs the workspace:write permission (approve it in Orca).'
    case 'unknown_method':
      return 'The Pixel Base worker is not running yet (reload the plugin).'
    case 'not_permitted':
      return 'Orca does not allow this from here.'
    case 'timeout':
      return 'Orca did not answer in time.'
    default:
      return e.message ? `Could not do that: ${e.message}` : 'Could not do that.'
  }
}

async function runAction(button: HTMLButtonElement, action: () => Promise<string>): Promise<void> {
  button.disabled = true
  try {
    showMessage(await action(), 'ok')
  } catch (error) {
    showMessage(explain(error), 'error')
  } finally {
    button.disabled = false
    refreshActions()
  }
}

cFocus.addEventListener('click', () => {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  const terminalId = ch?.info.details?.terminalId
  if (!terminalId) return
  void runAction(cFocus, async () => {
    const res = (await callWorker('pixel.focusTerminal', { terminalId })) as { focused?: boolean }
    return res.focused === false ? 'Orca could not move to that terminal.' : 'Showing the terminal in Orca.'
  })
})

/** The workspace to open for the selected agent: its own, else the focused one. */
function targetWorkspace(): { workspaceId: string; name: string; branch: string } | null {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  const d = ch?.info.details
  if (d?.workspaceId) return { workspaceId: d.workspaceId, name: d.workspaceName, branch: '' }
  const ctx = feed?.context
  if (ctx && (ctx.workspaceId || ctx.displayName)) return { workspaceId: ctx.workspaceId ?? '', name: ctx.displayName, branch: ctx.branch }
  return null
}

cOpen.addEventListener('click', () => {
  const target = targetWorkspace()
  if (!target) return
  void runAction(cOpen, async () => {
    await callWorker('pixel.openWorkspace', target)
    return 'Showing the workspace in Orca.'
  })
})

/** Buttons only exist for real Orca agents (never for demo characters). */
function refreshActions(): void {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  const live = !!ch?.info.details && !demoOn && !!host
  cActions.hidden = !live
  cEdit.hidden = !live
  if (live && ch?.info.details && editFor !== ch.info.id) {
    editFor = ch.info.id
    const key = settingsKeyOf(ch.info.details.workspaceName, ch.info.details.kind)
    cNameInput.value = store.get().names[key] ?? ''
    cNameInput.placeholder = ch.info.details.workspaceName || ch.info.details.kind || 'Display name'
    cRoom.value = store.get().rooms[key] ?? ''
  }
  if (!live) return
  const hasTerminal = !!ch?.info.details?.terminalId
  cFocus.disabled = !hasTerminal
  cFocus.title = hasTerminal ? 'Show this agent’s terminal in Orca' : 'Orca did not report a terminal for this agent'
  const canOpen = targetWorkspace() !== null
  cOpen.disabled = !canOpen
  cOpen.title = canOpen ? 'Show this agent’s workspace in Orca' : 'Orca has not reported the workspace yet'
}

function changeLook(delta: number): void {
  if (!world.selectedId) return
  const ch = sim.chars.get(world.selectedId)
  if (ch) sim.setLook(ch.info.id, ch.lookId + delta)
  kick()
}
el<HTMLButtonElement>('lprev').addEventListener('click', () => changeLook(-1))
el<HTMLButtonElement>('lnext').addEventListener('click', () => changeLook(1))
el<HTMLButtonElement>('cclose').addEventListener('click', () => select(null))

function formatAge(sec: number): string {
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.floor(sec / 60)}m`
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`
}

// --- data sources: live Orca agents or simulated demo agents ----------------------------------

let demoOn = false
let host: HostLike | null = null
let feed: AgentFeed | null = null
/** Test hook: lets a debug session fast-forward the clock used for live status timing. */
let clockOffset = 0

// --- docks: AGENTS, USAGE, ACTIVITY ------------------------------------------------------------

let usage: UsageData | null = null
let usageState: UsageState = 'loading'
let limits: LimitsData | null = null
let limitsState: LimitsState = 'loading'
let limitsReason = ''
let usageBusy = false
let usageTimer: ReturnType<typeof setInterval> | undefined

const docks = new Docks(
  {
    selectAgent: (id) => select(id),
    openWorkspace: (w) => void openWorkspaceRow(w),
    toggled: (name, open) => {
      if (name === 'usage' && open) void refreshUsage()
      applyInsets()
      kick()
    }
  },
  stage.getBoundingClientRect().width
)

/** While the camera is still "fitted", keep the office centred in the strip the docks leave free. */
function applyInsets(): void {
  const wide = view.vw >= 860 // in a narrow sidebar the docks simply float over the office
  view.insetL = wide && docks.isOpen('agents') ? 240 : 0
  view.insetR = wide && docks.isOpen('usage') ? 240 : 0
  if (autoFit) view.fit()
  requestDraw()
}
docksReady = true
applyInsets()

async function openWorkspaceRow(w: WorkspaceRow): Promise<void> {
  try {
    await callWorker('pixel.openWorkspace', { workspaceId: w.id, name: w.name, branch: w.branch ?? '' })
    toast(`Showing ${w.name} in Orca.`)
  } catch (error) {
    toast(explain(error), true)
  }
}

/** Plan limits and token usage, read through the plugin worker (demo mode shows labelled, simulated numbers). */
async function refreshUsage(): Promise<void> {
  if (demoOn) {
    usage = DEMO_USAGE
    usageState = 'demo'
    limits = demoLimits(Date.now() + clockOffset)
    limitsState = 'demo'
    return refreshDocks(true)
  }
  if (!host) {
    usage = null
    usageState = 'unavailable'
    limits = null
    limitsState = 'unavailable'
    limitsReason = 'cli_not_found'
    return refreshDocks(true)
  }
  if (usageBusy) return
  usageBusy = true
  const request = (name: string, input?: unknown): Promise<unknown> => callWorker(name, input)
  const [tokens, plan] = await Promise.allSettled([loadUsage(request), loadLimits(request)])
  if (tokens.status === 'fulfilled') {
    usage = tokens.value
    usageState = 'ok'
  } else {
    const code = (tokens.reason as { code?: string }).code
    if (code === 'capability_denied' || code === 'consent_required') usageState = 'denied'
    else if (code === 'unknown_method' || code === 'not_permitted') usageState = 'unavailable'
    else if (!usage) usageState = 'error' // a failed refresh keeps the numbers already shown
    if (usageState !== 'ok') usage = null
  }
  if (plan.status === 'fulfilled') {
    limitsReason = ''
    if (plan.value.state === 'ok') {
      limits = plan.value.data
      limitsState = 'ok'
    } else {
      limits = null
      limitsState = 'unavailable'
      limitsReason = plan.value.reason
    }
  } else {
    const code = (plan.reason as { code?: string }).code
    limits = limitsState === 'ok' ? limits : null // a failed refresh keeps the numbers already shown
    if (limitsState !== 'ok') {
      limitsState = code === 'unknown_method' || code === 'not_permitted' ? 'unavailable' : 'error'
      limitsReason = limitsState === 'unavailable' ? 'cli_failed' : ''
    }
  }
  usageBusy = false
  refreshDocks(true)
}

let lastDocks = 0
function refreshDocks(force = false): void {
  const t = performance.now()
  if (!force && t - lastDocks < 400) return
  lastDocks = t
  const live = !demoOn && !!feed?.live
  const views = !demoOn && feed ? feed.views(Date.now() + clockOffset) : []
  const rows: AgentRow[] = demoOn
    ? [...sim.chars.values()].map((ch) => ({
        id: ch.info.id,
        name: ch.info.name,
        kind: 'demo',
        status: ch.info.status,
        statusLabel: STATUS_LABEL[ch.info.status],
        task: '',
        lookId: ch.lookId,
        selectable: true,
        deskless: false
      }))
    : views.map((v) => ({
        id: v.key,
        name: v.name,
        kind: v.kind,
        status: v.status,
        statusLabel: STATUS_LABEL[v.status],
        // Orca's terminal title is often just the agent's own name: don't repeat the badge.
        task: v.task || (v.title.toLowerCase() === v.kind.toLowerCase() ? '' : v.title),
        lookId: sim.chars.get(v.key)?.lookId ?? 0,
        selectable: sim.chars.has(v.key),
        deskless: v.deskIndex < 0
      }))
  const workspaces: WorkspaceRow[] | null = live
    ? (feed?.workspaces ?? []).map((w) => ({ id: w.id, name: w.name, branch: w.branch, agents: views.filter((v) => v.workspaceId === w.id).length }))
    : null
  docks.renderAgents(rows, world.selectedId, workspaces, live)
  docks.renderUsage({ data: usage, state: usageState }, { data: limits, state: limitsState, reason: limitsReason }, Date.now() + clockOffset)
  docks.renderActivity(demoOn ? demo.activity : (feed?.activity ?? []), !demoOn)
}

// --- messages above heads: what an agent's last run did -----------------------------------------

const notesLayer = el<HTMLDivElement>('notes')
let runs = new Map<string, RunInfo>()
/** Subagents running now (live mode): each is drawn in the Meeting room until its call ends. */
let subagents: SubagentInfo[] = []
let runsBusy = false
let lastRuns = 0
let runsTimer: ReturnType<typeof setInterval> | undefined
const noteEls = new Map<string, { el: HTMLElement; key: string }>()
let notes: Array<{ id: string; ax: number; ay: number }> = []

/** Ask the worker what each agent's latest run did (live mode only). */
async function refreshRuns(): Promise<void> {
  if (demoOn || !host || runsBusy) return
  const t = performance.now()
  if (t - lastRuns < 800) return
  lastRuns = t
  runsBusy = true
  try {
    const loaded = await loadRunsAndSubagents((name, input) => callWorker(name, input))
    runs = loaded.runs
    subagents = loaded.subagents
    syncSubagents()
    kick()
  } catch {
    // no worker (an older Orca, or not running yet): there are simply no messages
  } finally {
    runsBusy = false
  }
}

/** Create, update and drop the message cards to match the agents' runs; placeNotes() positions them. */
function refreshNotes(): void {
  const now = Date.now() + clockOffset
  const source = demoOn ? demo.runs : runs
  const next: typeof notes = []
  for (const ch of sim.chars.values()) {
    const id = ch.info.id
    const run = source.get(id)
    const working = ch.info.status === 'working' || ch.info.status === 'thinking' // already on the next run
    const note = run && !working ? noteFor(run, now) : null
    if (!note) continue
    const a = world.noteAnchor(ch)
    next.push({ id, ax: a.x, ay: a.y })
    const key = `${note.tone}|${note.lead}|${note.body}|${note.tests}`
    let rec = noteEls.get(id)
    if (!rec) {
      const el = document.createElement('div')
      notesLayer.appendChild(el)
      rec = { el, key: '' }
      noteEls.set(id, rec)
    }
    if (rec.key !== key) {
      rec.key = key
      rec.el.className = `note ${note.tone}`
      rec.el.replaceChildren()
      const lead = document.createElement('b')
      lead.textContent = note.lead
      rec.el.append(lead)
      if (note.body) rec.el.append(document.createTextNode(` ${note.body}`))
      if (note.tests) {
        const tests = document.createElement('span')
        tests.className = `nt ${note.testsTone}`
        tests.textContent = ` ${note.tests}`
        rec.el.append(tests)
      }
      const tail = document.createElement('i')
      tail.className = 'tail'
      rec.el.append(tail)
    }
  }
  const live = new Set(next.map((n) => n.id))
  for (const [id, rec] of noteEls) {
    if (live.has(id)) continue
    rec.el.remove()
    noteEls.delete(id)
  }
  notes = next
}

/**
 * Put each card above its character's head for the current camera (cheap: a few elements). When two
 * cards would cover each other (several agents finishing together), the one further back moves up.
 */
function placeNotes(): void {
  const placed: Array<{ l: number; r: number; t: number; b: number }> = []
  const order = [...notes].sort((a, b) => b.ay - a.ay) // front-most character first
  for (const n of order) {
    const rec = noteEls.get(n.id)
    if (!rec) continue
    const w = rec.el.offsetWidth
    const h = rec.el.offsetHeight
    const sx = view.originX() + n.ax * view.zoom
    const sy = view.originY() + n.ay * view.zoom - 6
    const half = w / 2 + 6
    const x = Math.min(Math.max(sx, half), Math.max(half, view.vw - half)) // keep it inside the panel
    let bottom = Math.max(sy, h + 4)
    for (let pass = 0; pass < placed.length; pass++) {
      const hit = placed.find((p) => x - w / 2 < p.r && x + w / 2 > p.l && bottom - h < p.b && bottom > p.t)
      if (!hit) break
      bottom = Math.max(h + 4, hit.t - 6) // just above the card it would cover
    }
    placed.push({ l: x - w / 2, r: x + w / 2, t: bottom - h, b: bottom })
    rec.el.style.left = `${Math.round(x)}px`
    rec.el.style.top = `${Math.round(bottom)}px`
    rec.el.style.setProperty('--tx', `${Math.round(Math.max(-w / 2 + 12, Math.min(w / 2 - 12, sx - x)))}px`)
  }
}

const CREW_SIZE = 3
/** The last visual status of each agent, to chime only when one *becomes* waiting or blocked. */
const lastStatus = new Map<string, string>()

function roomPref(key: string): RoomId | null {
  return store.get().rooms[key] ?? null
}

/** Idle crew: only with the setting on, only when Orca reports no agent at all, always ghosted and tagged. */
function syncCrew(wanted: boolean): Set<string> {
  const ids = new Set<string>()
  if (!wanted) return ids
  for (let i = 0; i < CREW_SIZE; i++) {
    const id = `crew-${i + 1}`
    ids.add(id)
    if (sim.chars.has(id)) continue
    const taken = new Set([...sim.chars.values()].map((c) => c.lookId))
    sim.upsert({ id, name: 'CREW', tag: 'IDLE CREW', ghost: true, status: 'idle', deskId: DESKS[i % DESKS.length].id }, pickLook(`crew-${i}`, taken))
  }
  return ids
}

/** Mirror the feed into the simulation: add/update agents that have a desk, drop the rest. */
function syncLive(): void {
  if (!feed) return
  const now = Date.now() + clockOffset
  const seen = new Set<string>()
  const chimes = store.get().chimes
  for (const v of feed.views(now)) {
    if (v.deskIndex < 0) continue
    seen.add(v.key)
    const prev = lastStatus.get(v.key)
    if (chimes && prev && prev !== v.status && (v.status === 'waiting' || v.status === 'blocked')) audio.chime(v.status)
    lastStatus.set(v.key, v.status)
    // One recognisable look per kind of agent, kept for as long as the agent exists.
    let look: number | undefined
    if (!sim.chars.has(v.key)) look = pickLook(v.kind || 'agent', new Set([...sim.chars.values()].map((c) => c.lookId)))
    sim.upsert(
      {
        id: v.key,
        name: v.name,
        status: v.status,
        deskId: DESKS[v.deskIndex].id,
        // Nothing to focus: draw the agent see-through.
        ghost: !v.terminalId,
        room: roomPref(v.settingsKey) ?? undefined,
        details: {
          terminalId: v.terminalId,
          workspaceId: v.workspaceId,
          workspaceName: v.workspaceName,
          kind: v.kind,
          title: v.title,
          task: v.task,
          orcaState: v.raw,
          since: v.since
        }
      },
      look
    )
  }
  for (const id of lastStatus.keys()) if (!seen.has(id)) lastStatus.delete(id)
  const crew = syncCrew(store.get().crew && feed.live && !feed.error && feed.count === 0)
  for (const id of [...sim.chars.keys()]) {
    if (seen.has(id) || crew.has(id) || isSubagentId(id)) continue
    sim.remove(id)
    if (world.selectedId === id) select(null)
  }
  syncSubagents() // a subagent whose agent just disappeared goes with it
  updateStatus()
}

/**
 * Mirror the running subagents into the Meeting room: one character per subagent whose agent is still
 * listed, up to the room's spots. A subagent leaves as soon as its call ends (the next worker answer).
 */
function syncSubagents(): void {
  if (demoOn || !feed) return
  const listed = new Set(feed.views(Date.now() + clockOffset).map((v) => v.key))
  const wanted = new Map<string, SubagentInfo>()
  for (const s of subagents) {
    if (listed.has(s.key)) wanted.set(subagentCharId(s.key, s.id), s)
  }
  for (const id of [...sim.chars.keys()]) {
    if (!isSubagentId(id) || wanted.has(id)) continue
    sim.remove(id)
    if (world.selectedId === id) select(null)
  }
  for (const [id, s] of wanted) {
    if (sim.chars.has(id)) continue
    const label = subagentLabel(s.type)
    sim.upsert({ id, name: label, tag: subagentTag(label, getTheme().uniform), status: 'working', deskId: DESKS[0].id, meeting: true })
  }
  // Those that did not fit the Meeting room and its standing area are counted, not drawn.
  subagentShown = [...sim.chars.keys()].filter(isSubagentId).length
  subagentHidden = wanted.size - subagentShown
  kick()
}

/** Sub-agents drawn now, and running but not drawn for lack of room (live mode). */
let subagentShown = 0
let subagentHidden = 0

/** A short message in the status chip (e.g. after opening a workspace); the normal status returns after. */
let toastUntil = 0
function toast(text: string, error = false): void {
  toastUntil = Date.now() + 3500
  statusText.textContent = text
  statusText.title = text
  statusDot.style.background = error ? '#ff6b6b' : '#6df08a'
  setTimeout(updateStatus, 3600)
}

function updateStatus(): void {
  if (Date.now() < toastUntil) return
  let text: string
  let color = '#6b7388'
  if (demoOn) {
    text = `Demo mode · ${demo.count} simulated agents`
    color = '#f0b35a'
  } else if (!host) {
    text = 'No Orca host · open inside Orca for live agents'
  } else if (!feed || !feed.live) {
    text = feed?.error ?? 'Connecting to Orca…'
  } else {
    const wsCount = feed.workspaces?.length
    const ws = wsCount ? ` · ${wsCount} workspace${wsCount === 1 ? '' : 's'}` : feed.workspaceLabel ? ` · ${feed.workspaceLabel}` : ''
    const n = feed.count
    const extra = feed.overflow ? ` (${feed.overflow} without a desk)` : ''
    if (feed.error) {
      // Never claim "no agents" when the truth is that Orca would not tell us.
      text = `Can't read agents · ${feed.error}`
      color = '#ff6b6b'
    } else {
      const subs = subagentShown + subagentHidden
      const subText = subs ? ` · ${subs} sub-agent${subs === 1 ? '' : 's'}${subagentHidden ? ` (${subagentHidden} not shown)` : ''}` : ''
      text = n === 0 ? `Live${ws} · no agents running${store.get().crew ? ' · idle crew' : ''}` : `Live${ws} · ${n} agent${n === 1 ? '' : 's'}${extra}${subText}`
      if (!feed.eventsOk) text += ' · polling'
      color = feed.eventsOk ? '#6df08a' : '#ffd23f'
    }
  }
  statusText.textContent = text
  statusText.title = text
  statusDot.style.background = color
}

async function startLive(h: HostLike): Promise<void> {
  host = h
  feed?.stop()
  const f = new AgentFeed(h, DESKS.map((d) => d.roomId))
  f.preferRoom = roomPref
  f.nameFor = (key) => store.get().names[key]
  feed = f
  f.onChange = () => {
    if (demoOn) return updateStatus()
    syncLive()
    void refreshRuns() // a state change usually means a run just started or ended
    kick()
  }
  await f.start()
  updateStatus()
  void refreshUsage()
  clearInterval(usageTimer)
  usageTimer = setInterval(() => {
    if (!document.hidden && !demoOn) void refreshUsage()
  }, 60000)
  void refreshRuns()
  clearInterval(runsTimer)
  runsTimer = setInterval(() => {
    if (!document.hidden && !demoOn) void refreshRuns()
  }, 3000)
}

function setDemo(on: boolean): void {
  demoOn = on
  demo.stop() // also clears the simulation
  world.selectedId = null
  card.hidden = true
  if (on) demo.start()
  else syncLive()
  if (!on) {
    usage = null
    usageState = 'loading'
    limits = null
    limitsState = 'loading'
  } else {
    runs = new Map()
    subagents = []
  }
  void refreshUsage()
  demoBtn.setAttribute('aria-pressed', String(on))
  demoBtn.classList.toggle('on', on)
  updateStatus()
  kick()
}
demoBtn.addEventListener('click', () => setDemo(!demoOn))

// --- settings: theme, desks, extras, layout / looks JSON ---------------------------------------------

const cfgBtn = el<HTMLButtonElement>('cfg')
const settingsBox = el<HTMLDivElement>('settings')
const sTheme = el<HTMLSelectElement>('stheme')
const sLayout = el<HTMLSelectElement>('slayout')
const sCrew = el<HTMLInputElement>('screw')
const sChimes = el<HTMLInputElement>('schimes')
const sRadio = el<HTMLInputElement>('sradio')
const sJson = el<HTMLTextAreaElement>('sjson')
const sMsg = el<HTMLDivElement>('smsg')

/** `?theme=night` picks a theme for this view only (handy for previews); it is not saved. */
const urlTheme = new URLSearchParams(location.search).get('theme')
/** `?layout=full` does the same for the desk layout (a preset id). */
const urlLayout = new URLSearchParams(location.search).get('layout')

function say(text: string, tone: 'ok' | 'error' = 'ok'): void {
  sMsg.textContent = text
  sMsg.dataset.tone = tone
}

/** Rebuilds the office for the saved theme, desk layout and custom looks, then reseats everyone. */
let appliedLayout = ''

function rebuild(): void {
  const s = store.get()
  const parsed = parseLooks(s.looks)
  setCustomLooks(parsed.ok ? parsed.looks : [])
  setTheme(urlTheme ?? s.theme)
  applyLayout(urlLayout ?? s.layout)
  const layoutKey = JSON.stringify(DESKS.map((d) => [d.gx, d.gy]))
  const layoutChanged = layoutKey !== appliedLayout
  appliedLayout = layoutKey
  BG = getTheme().bg
  if (audio.isRadioOn()) audio.setRadio(true, getTheme().id) // the new theme has its own song
  document.body.style.background = BG
  office = buildOffice()
  nav = new NavGrid(office.solids)
  sim = new Sim(nav, DESKS, HANGOUTS)
  world = new World(office, sim)
  world.ambient = motifFor(getTheme().id)?.ambient?.() ?? null
  lastStatus.clear()
  card.hidden = true
  if (demoOn) {
    demo = new DemoDirector(sim)
    demo.start()
  } else {
    demo = new DemoDirector(sim)
    // A new desk layout seats everyone again; a theme change alone keeps every agent at its desk.
    if (layoutChanged) feed?.setDeskRooms(DESKS.map((d) => d.roomId))
    syncLive()
  }
  runs = new Map()
  kick()
}

function fillSettings(): void {
  const s = store.get()
  if (!sTheme.options.length) for (const t of THEMES) sTheme.add(new Option(t.label, t.id))
  sTheme.value = urlTheme ?? s.theme
  const r = resolveLayout(s.layout)
  sLayout.replaceChildren()
  for (const p of PRESETS) sLayout.add(new Option(p.label, p.id))
  if (r.id === 'custom') sLayout.add(new Option(`Custom: ${r.spec.name} (${r.spec.desks.length})`, 'custom'))
  sLayout.value = r.id
  sCrew.checked = s.crew
  sChimes.checked = s.chimes
  sRadio.checked = s.radio
}

cfgBtn.addEventListener('click', () => {
  const open = settingsBox.hidden
  settingsBox.hidden = !open
  cfgBtn.setAttribute('aria-expanded', String(open))
})
sTheme.addEventListener('change', () => {
  store.update({ theme: sTheme.value })
  rebuild()
})
sLayout.addEventListener('change', () => {
  if (sLayout.value === 'custom') return
  store.update({ layout: sLayout.value })
  rebuild()
  applyInsets()
})
sCrew.addEventListener('change', () => {
  store.update({ crew: sCrew.checked })
  syncLive()
  kick()
})
sChimes.addEventListener('change', () => {
  if (sChimes.checked && !audio.unlock()) {
    sChimes.checked = false
    return say('This panel cannot play sound here.', 'error')
  }
  store.update({ chimes: sChimes.checked })
  if (sChimes.checked) audio.chime('waiting') // a sample, so you know what it sounds like
})
sRadio.addEventListener('change', () => {
  if (sRadio.checked && !audio.unlock()) {
    sRadio.checked = false
    return say('This panel cannot play sound here.', 'error')
  }
  store.update({ radio: sRadio.checked })
  audio.setRadio(sRadio.checked, getTheme().id)
})
// Sound may only start after a click or key press. A saved "radio on" waits for the first one that the
// browser accepts: every click and key press tries until the music is really playing.
const tryRadio = (): void => {
  if (store.get().chimes) audio.unlock()
  if (store.get().radio && !audio.isRadioOn()) audio.startRadioFromGesture(getTheme().id)
}
window.addEventListener('pointerdown', tryRadio)
window.addEventListener('keydown', tryRadio)

el<HTMLButtonElement>('sexl').addEventListener('click', () => {
  sJson.value = exportLayout(DESKS.map((d) => ({ gx: d.gx, gy: d.gy })), resolveLayout(store.get().layout).spec.name)
  say('Layout exported below. Edit it and press Import layout.')
})
el<HTMLButtonElement>('simpl').addEventListener('click', () => {
  let parsed: unknown
  try {
    parsed = JSON.parse(sJson.value)
  } catch {
    return say('That is not valid JSON.', 'error')
  }
  const r = parseLayout(parsed)
  if (!r.ok) return say(r.error, 'error')
  store.update({ layout: r.layout })
  fillSettings()
  rebuild()
  applyInsets()
  say(`Imported "${r.layout.name}": ${r.layout.desks.length} desks.`)
})
el<HTMLButtonElement>('sexk').addEventListener('click', () => {
  const mine = customLooks()
  const template = { ...LOOKS[0], name: 'Mine' }
  sJson.value = JSON.stringify(mine.length ? mine : [template], null, 2)
  say(mine.length ? `${mine.length} custom look(s) exported.` : 'No custom looks yet: here is a template to edit.')
})
el<HTMLButtonElement>('simpk').addEventListener('click', () => {
  let parsed: unknown
  try {
    parsed = JSON.parse(sJson.value)
  } catch {
    return say('That is not valid JSON.', 'error')
  }
  const r = parseLooks(parsed)
  if (!r.ok) return say(r.error, 'error')
  store.update({ looks: r.looks })
  rebuild()
  say(`${r.looks.length} custom look(s) saved. Use the arrows on a profile card to wear them.`)
})

cNameInput.addEventListener('change', () => {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  const d = ch?.info.details
  if (!d) return
  const key = settingsKeyOf(d.workspaceName, d.kind)
  const names = { ...store.get().names }
  if (cNameInput.value.trim()) names[key] = cNameInput.value.trim()
  else delete names[key]
  store.update({ names })
  feed?.onChange()
})
cRoom.addEventListener('change', () => {
  const ch = world.selectedId ? sim.chars.get(world.selectedId) : undefined
  const d = ch?.info.details
  if (!d) return
  const key = settingsKeyOf(d.workspaceName, d.kind)
  const rooms = { ...store.get().rooms }
  if (cRoom.value) rooms[key] = cRoom.value as RoomId
  else delete rooms[key]
  store.update({ rooms })
  feed?.reseat()
})

// Inside Orca `window.orca` exists: show real agents. In a plain browser fall back to the demo.
const detected = (window as unknown as { orca?: HostLike }).orca
if (detected && detected.host) {
  setDemo(false)
  void startLive(detected)
} else {
  setDemo(true)
}
// Saved settings arrive a moment later (plugin storage is asynchronous): apply them, then redraw.
void store.load().then(() => {
  fillSettings()
  rebuild()
  applyInsets()
})

// Test hook (preview only, `?debug`): advance the simulation by hand, e.g. when the browser
// throttles requestAnimationFrame for a hidden pane.
if (location.search.includes('debug')) {
  const tickOnce = (dt: number): void => {
    if (demoOn) demo.update(dt)
    else syncLive()
    sim.update(dt)
  }
  ;(window as unknown as Record<string, unknown>).pixelBase = {
    get sim() {
      return sim
    },
    get world() {
      return world
    },
    view,
    settings: store,
    rebuild,
    sprites: { drawCharacter, drawBubble, bubbleFor, LOOKS },
    advance(seconds: number, stepMs = 50): void {
      for (let t = 0; t < seconds; t += stepMs / 1000) {
        tickOnce(stepMs / 1000)
      }
      world.compose()
      refreshCard()
      refreshNotes()
      draw()
    },
    /** Advance simulation time without rendering (fast, for soak tests). */
    tick: tickOnce,
    /** Fast-forward the clock used to derive completed/celebrating/idle from `done`. */
    skip(seconds: number): void {
      clockOffset += seconds * 1000
    },
    /** The (possibly fast-forwarded) clock live statuses are derived from. */
    now: (): number => Date.now() + clockOffset,
    startLive,
    feed: () => feed,
    docks,
    get demo() {
      return demo
    },
    refreshUsage,
    refreshRuns,
    runs: () => runs,
    select
  }
}
