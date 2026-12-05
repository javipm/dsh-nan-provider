import test from 'node:test'
import assert from 'node:assert/strict'

// Minimal browser shell: the loader records the registration and the factory
// gets a fake `react` (registration only touches React.createElement at render
// time, which these tests never invoke).
let registration
globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      registration = entry
    },
  },
}

await import('../client.js')

const fakeReact = {
  createElement: () => null,
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useCallback: fn => fn,
}

const moduleExports = registration.factory(specifier => {
  if (specifier === 'react') return fakeReact
  if (specifier === '@deepseek-ai/dsh-client-ui-primitives') return { Button: () => null }
  throw new Error(`unexpected external: ${specifier}`)
})

test('client module registers under the package id', () => {
  assert.equal(registration.id, 'dsh-nan-provider')
  assert.equal(moduleExports.name, 'nan-provider-client')
  assert.deepEqual(moduleExports.inject, ['slots'])
  assert.equal(typeof moduleExports.apply, 'function')
})

test('apply registers the settings section and its icon', () => {
  const registered = []
  const injected = []
  const ctx = {
    slots: {
      inject(name, factory) {
        injected.push(name)
        factory()
      },
      register(options, component) {
        registered.push({ options, component })
        return () => {}
      },
    },
  }

  moduleExports.apply(ctx)

  assert.deepEqual(injected, ['settings.section', 'conversation.composer.dock', 'settings.section.icon'])
  assert.equal(registered.length, 3)
  assert.equal(registered[0].options.name, 'settings.section')
  assert.equal(registered[0].options.id, 'nan-provider')
  assert.equal(registered[0].options.label(), 'NaN')
  assert.equal(typeof registered[0].component, 'function')
  assert.equal(registered[1].options.name, 'conversation.composer.dock')
  assert.equal(registered[1].options.id, 'nan-usage')
  assert.equal(typeof registered[1].component, 'function')
  assert.equal(registered[2].options.name, 'settings.section.icon')
})

// Every `*Style` the client references must be defined in it: a refactor that
// dropped the chip's style helpers shipped a chip that threw on render
// (`pillStyle is not defined`) and vanished from the Desktop composer.
test('every style helper the client uses is defined', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const used = new Set(source.match(/\b[a-z][A-Za-z]*Style\b/g))
  const missing = [...used].filter(name => !new RegExp(`const ${name}\\s*=`).test(source))
  assert.deepEqual(missing, [])
})

let RealReact
let TestRenderer
try {
  RealReact = (await import('react')).default
  TestRenderer = (await import('react-test-renderer')).default
} catch {
  RealReact = undefined
}

test('the composer chip renders closed and open with a usage report', { skip: RealReact === undefined }, async () => {
  const report = {
    windowKind: 'period',
    credits: { allowance: 14000, used: 2087.7, remaining: 11912.3, periodStart: '2026-11-26T09:30:00Z', periodEnd: '2099-12-26T09:30:00Z' },
    totals: { totalTokens: 5, apiRequests: 1, credits: 2, byModel: [] },
  }
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, report }), { status: 200 })
  globalThis.document ??= { addEventListener() {}, removeEventListener() {} }
  const real = registration.factory(specifier => (specifier === 'react' ? RealReact : { Button: () => null }))
  let Chip
  real.apply({ slots: { inject: (_name, factory) => factory(), register: (options, component) => { if (options.name === 'conversation.composer.dock') Chip = component; return () => {} } } })

  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let renderer
  await TestRenderer.act(async () => {
    renderer = TestRenderer.create(RealReact.createElement(Chip, {}))
  })
  const button = renderer.root.findByType('button')
  assert.match(JSON.stringify(renderer.toJSON()), /NaN 11,912\.3 cr/)
  await TestRenderer.act(async () => {
    button.props.onClick()
  })
  assert.match(JSON.stringify(renderer.toJSON()), /este periodo/)
  await TestRenderer.act(async () => renderer.unmount())
})
