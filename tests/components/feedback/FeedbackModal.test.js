import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import FeedbackModal from '@/components/feedback/FeedbackModal.vue'
import { useJudgements } from '@/composables/useJudgements'
import { defaultParentColors } from '@/composables/useParentColors'
import { __resetNuxtState } from '#app'

const match = { color: '#826644', percentage: 33, parent: { id: 'gray', name: 'Gray', hex: '#808080', distance: 18.2, margin: 0.9, alternatives: [{ parentId: 'gray' }, { parentId: 'olive' }, { parentId: 'chocolate' }] } }

describe('FeedbackModal', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetNuxtState()
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }))
  })

  it('applying a correction emits it for the image and records it as a judgement against the active set', async () => {
    const wrapper = mount(FeedbackModal, { props: { isVisible: true, match, parentColors: defaultParentColors() } })
    const tiles = wrapper.findAll('.cursor-pointer')
    expect(tiles).toHaveLength(32)
    expect(tiles[0].text()).toContain('Brown') // nearest first (human-32: #826644 is nearest to Brown)
    const chocolate = tiles.find((t) => t.text().includes('Chocolate'))
    await chocolate.trigger('click')
    await wrapper.findAll('button').find((b) => b.text() === 'Apply correction').trigger('click')

    const emitted = wrapper.emitted('feedback-submitted')[0][0]
    expect(emitted.correction).toMatchObject({ parentId: 'chocolate', parentName: 'Chocolate', parentHex: '#3D1C02' })

    const { pending } = useJudgements({ autoFlushMs: 0 })
    expect(pending.value).toHaveLength(1)
    expect(pending.value[0]).toMatchObject({
      hex: '#826644', parentId: 'chocolate', parentName: 'Chocolate', suggestedParentId: 'gray', source: 'review',
      parentSet: { id: 'human-32', version: 1 },
      context: { distance: 18.2, margin: 0.9, alternatives: ['gray', 'olive', 'chocolate'] },
    })
  })
})
