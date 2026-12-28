import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DynamicDrawUsage, ExtrudeGeometry, Fog, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, MathUtils, Mesh, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, RepeatWrapping,
  Scene, Shape, SRGBColorSpace, Vector3, WebGLRenderer, type BufferGeometry, type Material,
} from 'three'
import { axisMoney } from '../lib/format'
import { niceStep } from '../lib/ticks'

/**
 * A model on a desk: a house and an apartment block, each standing on the money that choice leaves you with.
 * Heights share one scale and both buildings are equally tall, so the taller side always has more money.
 */

/** Height, in scene units, of the largest total in the 40 years. */
const TALLEST = 11
const BUILDING = 2.75
const STACK = { x: 3.1, width: 4.2, depth: 3, columns: 3, rows: 2 }
const MOST_LAYERS = 64
const FOV = 28

const COLOR = {
  buy: '#2f5cf0', rent: '#ff9630', haze: '#30454a', mat: '#46646a', note: '#e6f3d8', noteLine: '#a9c79a', noteDark: '#7ba070',
  wall: '#f6f1e6', trim: '#ffffff', glass: '#38505f', lit: '#ffd58a', lawn: '#7fae5c', leaf: '#5d9148', leafLight: '#76a957', trunk: '#80603f', paving: '#c9c6bd',
}

export type Side = 'buy' | 'rent'

export interface Totals {
  buy: number
  rent: number
  /** Largest total on either side over the whole projection; sets the scale. */
  largest: number
}

export interface Insets { top: number; right: number; bottom: number; left: number }

export interface MoneyScene {
  update: (totals: Totals) => void
  resize: (insets: Insets) => void
  dispose: () => void
}

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The cut edges of a wad of notes with a paper strap around it. */
const wadSide = (strap: string) => paint(256, 96, (context) => {
  context.fillStyle = COLOR.note
  context.fillRect(0, 0, 256, 96)
  context.fillStyle = COLOR.noteLine
  for (let y = 14; y < 88; y += 14) context.fillRect(0, y, 256, 3)
  context.fillStyle = strap
  context.fillRect(78, 0, 100, 96)
  context.fillStyle = 'rgb(20 40 30 / 0.55)'
  context.fillRect(0, 89, 256, 7)
})

/** The face of the top note. */
const wadTop = (strap: string) => paint(256, 256, (context) => {
  context.fillStyle = COLOR.note
  context.fillRect(0, 0, 256, 256)
  context.strokeStyle = COLOR.noteDark
  context.lineWidth = 6
  context.strokeRect(14, 14, 228, 228)
  context.fillStyle = strap
  context.fillRect(78, 0, 100, 256)
})

interface Lead { split: { value: number }; strength: { value: number } }

/** Colors everything above the other side's height, so the lead is visible as part of the stack. */
function showLead(material: MeshStandardMaterial, tint: string, lead: Lead) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { leadSplit: lead.split, leadStrength: lead.strength, leadTint: { value: new Color(tint) } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vStackY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStackY = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vStackY;\nuniform float leadSplit, leadStrength;\nuniform vec3 leadTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, leadTint * (0.55 + 0.45 * diffuseColor.g), leadStrength * smoothstep(leadSplit - 0.015, leadSplit + 0.015, vStackY));')
  }
}

export function createMoneyScene({ canvas, labels, still }: { canvas: HTMLCanvasElement; labels: Record<Side, HTMLElement>; still: boolean }): MoneyScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  scene.background = new Color(COLOR.haze)
  scene.fog = new Fog(COLOR.haze, 60, 150)
  const camera = new PerspectiveCamera(FOV, 1, 1, 400)

  scene.add(new HemisphereLight('#dbe8ff', '#7d705f', 1.9))
  const sun = new DirectionalLight('#fff0d6', 3.1)
  sun.position.set(-11, 26, 27)
  sun.target.position.set(0, 5, 0)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 16, bottom: -16, near: 5, far: 80 })
  sun.shadow.normalBias = 0.04
  scene.add(sun, sun.target)

  const materials = new Map<string, MeshStandardMaterial>()
  const flat = (color: string, glow = 0) => {
    const key = `${color}/${glow}`
    if (!materials.has(key)) materials.set(key, new MeshStandardMaterial({ color, roughness: 0.85, emissive: color, emissiveIntensity: glow }))
    return materials.get(key)!
  }
  const cube = new BoxGeometry(1, 1, 1)
  const add = (parent: Object3D, geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  /** A box placed by the middle of its base. */
  const block = (parent: Object3D, color: string, [w, h, d]: number[], [x, y, z]: number[], glow = 0) => {
    const mesh = add(parent, cube, flat(color, glow), x, y + h / 2, z)
    mesh.scale.set(w, h, d)
    return mesh
  }
  const windowPane = (parent: Object3D, x: number, y: number, z: number, w: number, h: number, lit: boolean) => {
    block(parent, COLOR.trim, [w + 0.1, h + 0.1, 0.05], [x, y - 0.05, z])
    block(parent, lit ? COLOR.lit : COLOR.glass, [w, h, 0.05], [x, y, z + 0.02], lit ? 0.45 : 0)
  }
  const gable = (width: number, height: number, depth: number) => {
    const shape = new Shape()
    shape.moveTo(-width / 2, 0)
    shape.lineTo(width / 2, 0)
    shape.lineTo(0, height)
    return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
  }
  const foliage = new IcosahedronGeometry(1, 1)
  const bush = (parent: Object3D, x: number, z: number, size: number, color = COLOR.leaf) => { add(parent, foliage, flat(color), x, 0.14 + size * 0.7, z).scale.setScalar(size) }
  const lawn = (parent: Object3D) => {
    block(parent, COLOR.paving, [STACK.width, 0.06, STACK.depth], [0, 0, 0])
    block(parent, COLOR.lawn, [STACK.width - 0.12, 0.08, STACK.depth - 0.12], [0, 0.06, 0])
  }

  // The desk: a cutting mat printed with a grid.
  const matTexture = paint(512, 512, (context) => {
    context.fillStyle = COLOR.mat
    context.fillRect(0, 0, 512, 512)
    context.strokeStyle = 'rgb(214 236 236 / 0.10)'
    context.lineWidth = 2
    for (let at = 0; at <= 512; at += 128) { context.beginPath(); context.moveTo(at, 0); context.lineTo(at, 512); context.moveTo(0, at); context.lineTo(512, at); context.stroke() }
    context.strokeStyle = 'rgb(214 236 236 / 0.26)'
    context.lineWidth = 4
    context.strokeRect(0, 0, 512, 512)
  })
  matTexture.wrapS = matTexture.wrapT = RepeatWrapping
  matTexture.repeat.set(60, 60)
  const desk = add(scene, new PlaneGeometry(360, 360), new MeshStandardMaterial({ map: matTexture, roughness: 0.95 }), 0, 0, 0)
  desk.rotation.x = -Math.PI / 2
  desk.castShadow = false

  // A pencil and some coins give the desk its scale.
  const pencil = new Group()
  const along = (radius: number, end: number, length: number, at: number, color: string, sides: number) => { add(pencil, new CylinderGeometry(end, radius, length, sides), flat(color), 0, at + length / 2, 0) }
  along(0.2, 0.2, 0.5, 0, '#d98982', 16)
  along(0.21, 0.21, 0.4, 0.5, '#b9b6aa', 16)
  along(0.22, 0.22, 7, 0.9, '#e0b23a', 6)
  along(0.21, 0.06, 0.8, 7.9, '#e3c39a', 16)
  along(0.06, 0.01, 0.2, 8.7, '#2a2a2e', 12)
  pencil.rotation.set(0, 0.5, -Math.PI / 2, 'YXZ')
  pencil.position.set(-14.5, 0.2, -0.5)
  scene.add(pencil)
  const coin = new CylinderGeometry(0.62, 0.62, 0.14, 40)
  const gold = new MeshStandardMaterial({ color: '#e2b14a', roughness: 0.35, metalness: 0.35 })
  const coins: [number, number, number][] = [[7.4, 1.6, 7], [8.7, 0.8, 3], [-7.5, 2.4, 4]]
  coins.forEach(([x, z, count], pile) => {
    for (let i = 0; i < count; i += 1) add(scene, coin, gold, x + Math.sin(i * 2.3 + pile * 5) * 0.05, 0.07 + i * 0.145, z + Math.cos(i * 1.7) * 0.05)
  })

  // The house, in the color used for buying.
  const house = new Group()
  lawn(house)
  block(house, COLOR.paving, [0.5, 0.02, 0.75], [-0.35, 0.14, 1.06])
  block(house, COLOR.wall, [2.1, 1.25, 1.6], [-0.35, 0.14, -0.15])
  add(house, gable(2.6, 1.15, 1.95), flat(COLOR.buy), -0.35, 1.36, -0.15)
  add(house, gable(1.86, 0.82, 0.04), flat(COLOR.wall), -0.35, 1.38, 0.815)
  block(house, '#b5654a', [0.26, 0.9, 0.26], [-0.95, 1.75, -0.5])
  block(house, COLOR.wall, [1.15, 0.85, 1.35], [1.25, 0.14, -0.2])
  add(house, gable(1.45, 0.55, 1.55), flat(COLOR.buy), 1.25, 0.98, -0.2)
  block(house, COLOR.trim, [0.8, 0.6, 0.05], [1.25, 0.14, 0.48])
  for (const y of [0.3, 0.46]) block(house, '#cfd3d4', [0.8, 0.02, 0.02], [1.25, y, 0.515])
  block(house, COLOR.buy, [0.36, 0.72, 0.06], [-0.35, 0.14, 0.66])
  windowPane(house, -0.98, 0.52, 0.66, 0.42, 0.46, true)
  windowPane(house, 0.28, 0.52, 0.66, 0.42, 0.46, true)
  windowPane(house, -0.35, 1.52, 0.84, 0.32, 0.34, false)
  block(house, COLOR.trunk, [0.12, 0.7, 0.12], [-1.72, 0.14, 0.4])
  add(house, foliage, flat(COLOR.leafLight), -1.72, 1.15, 0.4).scale.set(0.42, 0.55, 0.42)
  bush(house, -1.25, 0.95, 0.19)
  bush(house, 0.5, 0.95, 0.17)
  bush(house, 0.2, 0.98, 0.14, COLOR.leafLight)

  // The apartment block, in the color used for renting and exactly as tall as the house.
  const flats = new Group()
  lawn(flats)
  block(flats, COLOR.rent, [2.7, 2.2, 1.6], [0, 0.14, -0.2])
  block(flats, COLOR.trim, [2.82, 0.1, 1.72], [0, 2.34, -0.2])
  block(flats, '#c9cdd0', [0.7, 0.21, 0.6], [-0.6, 2.44, -0.3])
  add(flats, new CylinderGeometry(0.17, 0.17, 0.21, 20), flat('#8d6a4a'), 0.75, 2.545, -0.3)
  for (let floor = 0; floor < 4; floor += 1) {
    const y = 0.26 + floor * 0.53
    for (let column = 0; column < 4; column += 1) {
      const x = -0.96 + column * 0.64
      if (floor === 0 && (column === 1 || column === 2)) continue
      windowPane(flats, x, y + 0.02, 0.61, 0.36, 0.32, (floor * 3 + column * 5) % 4 < 2)
      if (floor > 0 && (column === 0 || column === 3)) {
        block(flats, COLOR.trim, [0.54, 0.05, 0.26], [x, y - 0.07, 0.73])
        block(flats, COLOR.wall, [0.54, 0.13, 0.03], [x, y - 0.02, 0.85])
      }
    }
  }
  block(flats, COLOR.glass, [0.62, 0.42, 0.05], [0, 0.14, 0.61])
  block(flats, COLOR.trim, [0.9, 0.06, 0.4], [0, 0.6, 0.76])
  block(flats, COLOR.paving, [0.6, 0.02, 0.7], [0, 0.14, 1.08])
  bush(flats, -1.0, 1.0, 0.2)
  bush(flats, 1.0, 1.0, 0.2)
  add(flats, new ConeGeometry(0.34, 1.1, 9), flat(COLOR.leaf), 1.75, 0.75, 0.5)
  add(flats, new ConeGeometry(0.3, 0.9, 9), flat(COLOR.leafLight), -1.75, 0.62, 0.35)

  const wads = STACK.columns * STACK.rows
  const makeStack = (side: Side, x: number, building: Group) => {
    const lead: Lead = { split: { value: 0 }, strength: { value: 0 } }
    const faces = (map: CanvasTexture) => {
      const material = new MeshStandardMaterial({ map, roughness: 0.9 })
      showLead(material, COLOR[side], lead)
      return material
    }
    const edge = faces(wadSide(COLOR[side]))
    const face = faces(wadTop(COLOR[side]))
    const mesh = new InstancedMesh(cube, [edge, edge, face, face, edge, edge], MOST_LAYERS * wads)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    const group = new Group()
    group.position.x = x
    group.add(mesh, building)
    scene.add(group)
    return { group, mesh, lead, building, height: 0, goal: 0, hop: 0, label: labels[side] }
  }
  const stacks = { buy: makeStack('buy', -STACK.x, house), rent: makeStack('rent', STACK.x, flats) }

  // A tape measure between them, pulled out as far as the money reaches.
  const tapeCanvas = document.createElement('canvas')
  tapeCanvas.width = 160
  tapeCanvas.height = 2048
  const tapeTexture = new CanvasTexture(tapeCanvas)
  tapeTexture.colorSpace = SRGBColorSpace
  tapeTexture.anisotropy = 8
  const TAPE_WIDTH = 1.25
  const tapeLength = TAPE_WIDTH * (tapeCanvas.height / tapeCanvas.width) * 1.18
  const tapeGeometry = new PlaneGeometry(TAPE_WIDTH, 1).translate(0, 0.5, 0)
  const tape = add(scene, tapeGeometry, new MeshStandardMaterial({ map: tapeTexture, roughness: 0.6 }), 0, 0, -1.2)
  tape.castShadow = false
  tape.receiveShadow = false
  block(scene, '#e9e6dc', [TAPE_WIDTH + 0.14, 0.08, 0.16], [0, 0, 0]).position.set(0, 0, -1.2)
  const tapeEnd = scene.children.at(-1) as Mesh
  block(scene, '#26343a', [1.7, 0.75, 1], [0, 0, -1.3])
  block(scene, '#e9e6dc', [0.9, 0.36, 0.04], [0, 0.18, -0.79])

  const level = new Group()
  const dashMaterial = flat('#ffffff', 0.6)
  for (let i = 0; i < 12; i += 1) add(level, cube, dashMaterial, -5.0 + i * (10 / 11), 0, STACK.depth / 2 + 0.06).scale.set(0.5, 0.05, 0.05)
  level.children.forEach((dash) => { dash.castShadow = false })
  scene.add(level)

  let scale = TALLEST / 1e6
  let layer = 1
  let drawnTape = ''
  const drawTape = (largest: number, unit: number) => {
    const key = `${largest}/${unit}`
    if (key === drawnTape) return
    drawnTape = key
    const context = tapeCanvas.getContext('2d')!
    const pixels = tapeCanvas.height / tapeLength
    context.fillStyle = '#f4f1e6'
    context.fillRect(0, 0, 160, 2048)
    context.fillStyle = '#1b2529'
    context.font = '700 46px "Schibsted Grotesk Variable", system-ui, sans-serif'
    context.textBaseline = 'bottom'
    context.textAlign = 'right'
    // Label at round amounts that are far enough apart to read.
    const every = Math.max(1, Math.ceil(niceStep((largest / TALLEST) * 1.4) / unit - 1e-9))
    for (let step = 1; step * unit * scale < tapeLength; step += 1) {
      const y = 2048 - step * unit * scale * pixels
      const major = step % every === 0
      context.fillRect(0, y - 2, major ? 160 : 24, 4)
      if (major) context.fillText(axisMoney(step * unit), 154, y - 6, 124)
    }
    tapeTexture.needsUpdate = true
  }

  const dummy = new Object3D()
  const buildStack = ({ mesh, height, building, hop }: typeof stacks.buy) => {
    const layers = Math.min(MOST_LAYERS, Math.ceil(height / layer - 1e-6))
    const wide = STACK.width / STACK.columns
    const deep = STACK.depth / STACK.rows
    let count = 0
    for (let row = 0; row < layers; row += 1) {
      const thick = Math.min(layer, height - row * layer)
      for (let i = 0; i < wads; i += 1) {
        // A little disorder, the same every time, so it reads as wads of notes placed by hand.
        const loose = Math.sin(row * 12.9 + i * 78.2) * 0.5
        dummy.position.set((i % STACK.columns - (STACK.columns - 1) / 2) * wide + loose * 0.05, row * layer + thick / 2, (Math.floor(i / STACK.columns) - (STACK.rows - 1) / 2) * deep + Math.cos(row * 7.7 + i * 31) * 0.03)
        dummy.rotation.y = loose * 0.035
        dummy.scale.set(wide - 0.05, Math.max(thick, 0.001), deep - 0.05)
        dummy.updateMatrix()
        mesh.setMatrixAt(count, dummy.matrix)
        count += 1
      }
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    building.position.y = height + hop
  }

  let size = { width: 1, height: 1 }
  let inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  let turn = 0
  let tilt = 0.2
  let framed = 0
  const point = new Vector3()

  const aim = () => {
    const width = Math.max(120, size.width - inset.left - inset.right)
    const height = Math.max(120, size.height - inset.top - inset.bottom)
    const top = framed + BUILDING
    const half = Math.tan(MathUtils.degToRad(FOV / 2))
    const aspect = width / height
    const distance = Math.max((top / 2 * Math.cos(tilt) + 1.5 * Math.sin(tilt)) / half + 1.5, 5.55 / (half * aspect) + 1.5)
    const middle = (top + Math.max(stacks.buy.height, stacks.rent.height) + BUILDING) / 4
    camera.position.set(Math.sin(turn) * Math.cos(tilt) * distance, middle + Math.sin(tilt) * distance, Math.cos(turn) * Math.cos(tilt) * distance)
    camera.lookAt(0, middle, 0)
    camera.aspect = aspect
    // Center the model in the part of the canvas that nothing covers.
    camera.setViewOffset(width, height, -inset.left, -inset.top, size.width, size.height)
    camera.updateMatrixWorld()
    const [buy, rent] = [stacks.buy, stacks.rent].map((stack) => {
      point.set(stack.group.position.x, stack.height + BUILDING + 0.15, 0).project(camera)
      return { label: stack.label, x: (point.x + 1) / 2 * size.width, y: (1 - point.y) / 2 * size.height }
    })
    // Tags never cover each other, however close together the buildings look.
    const apart = Math.max(0, (buy.label.offsetWidth + rent.label.offsetWidth) / 2 + 6 - (rent.x - buy.x)) / 2
    buy.x -= apart
    rent.x += apart
    for (const { label, x, y } of [buy, rent]) label.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }

  let frame = 0
  let before = 0
  let ahead: Side | null = null
  let hopStart = -1

  const draw = () => {
    const { buy, rent } = stacks
    buildStack(buy)
    buildStack(rent)
    const low = Math.min(buy.height, rent.height)
    const high = Math.max(buy.height, rent.height)
    for (const stack of [buy, rent]) {
      stack.lead.split.value = low
      stack.lead.strength.value = stack.height > low ? 1 : 0
    }
    level.position.y = low
    level.visible = high - low > 0.02 && low > 0.1
    const reach = Math.min(tapeLength, high + 0.9)
    tape.scale.y = reach
    tapeTexture.repeat.y = reach / tapeLength
    tapeEnd.position.y = reach
    aim()
    renderer.render(scene, camera)
  }

  const step = (now: number) => {
    frame = 0
    const elapsed = Math.min(50, now - before || 16)
    before = now
    const ease = still ? 1 : 1 - Math.exp(-elapsed / 110)
    let moving = false
    const approach = (value: number, goal: number, rate: number) => {
      if (Math.abs(goal - value) < 0.002) return goal
      moving = true
      return value + (goal - value) * rate
    }
    for (const stack of [stacks.buy, stacks.rent]) stack.height = approach(stack.height, stack.goal, ease)
    const tallest = Math.max(stacks.buy.goal, stacks.rent.goal)
    // Pull back as the money grows, but by less than it grows, so more money looks like more.
    framed = approach(framed, Math.max(tallest, stacks.buy.height, stacks.rent.height) * 0.78 + TALLEST * 0.22, still ? 1 : ease * 0.8)
    if (hopStart >= 0 && ahead) {
      const t = (now - hopStart) / 420
      stacks[ahead].hop = t < 1 ? Math.sin(Math.PI * t) * 0.55 : 0
      if (t < 1) moving = true
      else hopStart = -1
    }
    draw()
    if (moving) frame = requestAnimationFrame(step)
  }
  const wake = () => {
    if (frame) return
    before = performance.now()
    frame = requestAnimationFrame(step)
  }

  // Dragging sideways turns the model a little; up and down is left to page scrolling on touch screens.
  let grab: { x: number; y: number; turn: number; tilt: number } | null = null
  const down = (event: PointerEvent) => {
    grab = { x: event.clientX, y: event.clientY, turn, tilt }
    canvas.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    if (!grab) return
    turn = MathUtils.clamp(grab.turn - (event.clientX - grab.x) * 0.005, -0.7, 0.7)
    if (event.pointerType === 'mouse') tilt = MathUtils.clamp(grab.tilt + (event.clientY - grab.y) * 0.004, 0.06, 0.8)
    wake()
  }
  const up = () => { grab = null }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)

  return {
    update({ buy, rent, largest }) {
      const top = Math.max(largest, 1)
      const unit = niceStep(top / 40)
      scale = TALLEST / top
      layer = unit * scale
      drawTape(top, unit)
      stacks.buy.goal = Math.max(0, buy) * scale
      stacks.rent.goal = Math.max(0, rent) * scale
      const next: Side | null = buy === rent ? null : buy > rent ? 'buy' : 'rent'
      if (ahead && next && next !== ahead && !still) {
        stacks[ahead].hop = 0
        hopStart = performance.now()
      }
      ahead = next
      wake()
    },
    resize(next) {
      inset = next
      size = { width: Math.max(1, canvas.clientWidth), height: Math.max(1, canvas.clientHeight) }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(size.width, size.height, false)
      if (frame) return
      draw()
    },
    dispose() {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return
        item.geometry.dispose()
        for (const material of [item.material].flat() as MeshStandardMaterial[]) {
          material.map?.dispose()
          material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
