// The package is reachable by its name, the way the apps import it.
import { describe, it, expect } from 'vitest'

describe('image-colors-core', () => {
  it('loads by name in plain Node', async () => {
    const core = await import('image-colors-core')
    expect(Object.keys(core).length).toBeGreaterThan(0)
  })
})
