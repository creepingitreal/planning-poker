import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpinTheWheel from './SpinTheWheel.vue'
import SidePanel from '../SidePanel/SidePanel.vue'
import {
  allocateRoomParticipantColours,
  clearCurrentRoom,
  setCurrentRoom,
} from '../../../js/roomNav.js'
import { getContrastingTextColour } from '../../../../../shared/colourAllocation.mjs'

const spinnerApi = vi.hoisted(() => ({
  spinWheel: vi.fn(),
  drawWheel: vi.fn(),
}))

vi.mock('vue-wheel-spinner', () => ({
  default: {
    name: 'VueWheelSpinner',
    props: ['slices', 'winnerIndex', 'sounds', 'sliceFontStyle'],
    emits: ['spin-start', 'spin-end'],
    methods: spinnerApi,
    template: '<div class="wheel-spinner"><canvas /><slot /></div>',
  },
}))

let resizeObserver

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback) {
        this.callback = callback
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        resizeObserver = this
      }
    },
  )
})

describe('SpinTheWheel', () => {
  it('resets retained allocations when the room session changes or ends', () => {
    setCurrentRoom('first-room', 'First team')
    expect(
      allocateRoomParticipantColours(['Alex'], { Alex: '#123456' }).Alex,
    ).toBe('#123456')
    setCurrentRoom('second-room', 'Second team')
    expect(
      allocateRoomParticipantColours(['Alex'], { Alex: '#abcdef' }).Alex,
    ).toBe('#abcdef')
    clearCurrentRoom()
    setCurrentRoom('second-room', 'Second team')
    expect(
      allocateRoomParticipantColours(['Alex'], { Alex: '#654321' }).Alex,
    ).toBe('#654321')
  })

  it('keeps sidebar and wheel colours aligned throughout participant changes', async () => {
    setCurrentRoom('colour-room', 'Team')
    const players = { alex: { user: 'Alex', color: '#123456' } }
    const wheel = mount(SpinTheWheel, {
      props: { players, manualNames: ['Guest'] },
    })
    const sidebar = mount(SidePanel, {
      props: { players, allowManual: true, manualNamesArr: ['Guest'] },
      global: { stubs: { RouterLink: true } },
    })
    await sidebar.get('.logo').trigger('click')

    const readColours = () =>
      Object.fromEntries(
        wheel
          .getComponent({ name: 'VueWheelSpinner' })
          .props('slices')
          .map((slice) => [slice.text, slice.color]),
      )
    const initialColours = readColours()
    const expectMatchingSidebar = () => {
      for (const [name, colour] of Object.entries(readColours())) {
        const row = sidebar
          .findAll('.users-list-item')
          .find((item) => item.findAll('span')[1].text() === name)
        const channels = colour
          .slice(1)
          .match(/../g)
          .map((hex) => Number.parseInt(hex, 16))
        expect(row.get('.user-colour-dot').element.style.backgroundColor).toBe(
          `rgb(${channels.join(', ')})`,
        )
      }
    }
    expectMatchingSidebar()

    let samColour
    for (const manualNames of [['Guest', 'Sam'], ['Sam'], ['Sam', 'Guest']]) {
      await sidebar.setProps({ manualNamesArr: manualNames })
      await wheel.setProps({ manualNames })
      samColour ??= readColours().Sam
      expect(readColours().Sam).toBe(samColour)
      expect(readColours().Alex).toBe(initialColours.Alex)
      if (manualNames.includes('Guest')) {
        expect(readColours().Guest).toBe(initialColours.Guest)
      }
      expectMatchingSidebar()
    }

    const retainedColours = readColours()
    await sidebar.get('.side-panel-close').trigger('click')
    await sidebar.get('.logo').trigger('click')
    expectMatchingSidebar()
    await sidebar.setProps({ players: {} })
    await wheel.setProps({ players: {} })
    await sidebar.setProps({ players })
    await wheel.setProps({ players })
    expect(readColours()).toEqual(retainedColours)
    expectMatchingSidebar()
  })

  it.each([
    ['#000000', '#ffffff'],
    ['#ffffff', '#000000'],
    ['#123456', '#ffffff'],
    ['#abcdef', '#000000'],
    ['#777777', '#000000'],
    ['#000', '#ffffff'],
    ['#FFF', '#000000'],
    [null, '#000000'],
    ['invalid', '#000000'],
  ])('chooses the highest contrast text for %s', (background, foreground) => {
    expect(getContrastingTextColour(background)).toBe(foreground)
  })

  it('reads the canvas font from the brand token', async () => {
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      getPropertyValue: () => 'Georgia, serif',
    })
    const wrapper = mount(SpinTheWheel)
    await nextTick()

    expect(
      wrapper.getComponent({ name: 'VueWheelSpinner' }).props('sliceFontStyle'),
    ).toBe('bold 16px Georgia, serif')
  })

  it('disables spinning when there are no participants', async () => {
    const wrapper = mount(SpinTheWheel)
    const spinner = wrapper.getComponent({ name: 'VueWheelSpinner' })

    expect(spinner.props('slices')).toEqual([])
    expect(spinner.props('winnerIndex')).toBe(0)
    expect(spinner.props('sounds')).toEqual({ spinning: null, won: null })
    expect(wrapper.get('.spin-button').element.disabled).toBe(true)
    await wrapper.get('.spin-button').trigger('click')
    expect(spinnerApi.spinWheel).not.toHaveBeenCalled()
  })

  it('combines unique room and manual participants while preserving assigned colours', () => {
    const wrapper = mount(SpinTheWheel, {
      props: {
        players: {
          alex: { user: 'Alex', color: '#123456' },
          duplicate: { user: 'Alex', color: '#123456' },
          sam: { user: 'Sam', color: '#abcdef' },
          empty: { user: '' },
        },
        manualNames: ['Alex', 'Guest'],
      },
    })
    const slices = wrapper
      .getComponent({ name: 'VueWheelSpinner' })
      .props('slices')

    expect(slices.map((slice) => slice.text)).toEqual(['Alex', 'Sam', 'Guest'])
    expect(slices[0].color).toBe('#123456')
    expect(slices[1].color).toBe('#abcdef')
    expect(slices[0].textColor).toBe('#ffffff')
    expect(slices[1].textColor).toBe('#000000')
    expect(new Set(slices.map((slice) => slice.color)).size).toBe(3)
    expect(wrapper.get('.spin-button').element.disabled).toBe(false)
  })

  it('clamps the configured winner to the available slices before spinning', async () => {
    const wrapper = mount(SpinTheWheel, {
      props: { manualNames: ['Alex', 'Sam'] },
    })
    await wrapper.setData({ defaultWinner: 20 })

    expect(
      wrapper.getComponent({ name: 'VueWheelSpinner' }).props('winnerIndex'),
    ).toBe(1)
    wrapper.vm.spinFor(20)
    expect(spinnerApi.spinWheel).toHaveBeenCalledWith(1)
  })

  it.each([
    [0, 0],
    [0.5, 1],
    [0.99, 2],
  ])(
    'aims each spin at a random slice (Math.random %s → slice %s)',
    async (random, index) => {
      const wrapper = mount(SpinTheWheel, {
        props: { manualNames: ['Alex', 'Sam', 'Jo'] },
      })
      // Stubbed after mounting so colour allocation keeps real randomness.
      vi.spyOn(Math, 'random').mockReturnValue(random)

      await wrapper.get('.spin-button').trigger('click')
      expect(spinnerApi.spinWheel).toHaveBeenCalledWith(index)
    },
  )

  it('prevents additional spins during animation and records the reported winner', async () => {
    const wrapper = mount(SpinTheWheel, {
      props: { manualNames: ['Alex', 'Sam'] },
    })
    const spinner = wrapper.getComponent({ name: 'VueWheelSpinner' })
    await wrapper.setData({ winnerResult: { text: 'Previous winner' } })

    spinner.vm.$emit('spin-start')
    await nextTick()
    expect(wrapper.vm.winnerResult).toBeNull()
    expect(wrapper.get('.spin-button').element.disabled).toBe(true)
    await wrapper.get('.spin-button').trigger('click')
    expect(spinnerApi.spinWheel).not.toHaveBeenCalled()

    spinner.vm.$emit('spin-end', 1)
    await nextTick()
    expect(wrapper.vm.winnerResult.text).toBe('Sam')
    expect(wrapper.get('.spin-button').element.disabled).toBe(false)
  })

  it('announces the winner above the wheel until the next spin', async () => {
    const wrapper = mount(SpinTheWheel, {
      props: {
        players: { sam: { user: 'Sam', color: '#123456' } },
        manualNames: ['Alex'],
      },
    })
    const spinner = wrapper.getComponent({ name: 'VueWheelSpinner' })
    const region = wrapper.get('.wheel-winner')

    expect(region.attributes('aria-live')).toBe('polite')
    expect(wrapper.find('.wheel-winner-badge').exists()).toBe(false)

    spinner.vm.$emit('spin-end', 0)
    await nextTick()
    const badge = wrapper.get('.wheel-winner-badge')
    expect(badge.text()).toBe('Sam wins!')
    // Brand colours come from the stylesheet, not the participant colour.
    expect(badge.attributes('style')).toBeUndefined()

    spinner.vm.$emit('spin-start')
    await nextTick()
    expect(wrapper.find('.wheel-winner-badge').exists()).toBe(false)
  })

  it.each([
    // Four slices of 90°. The arrow points down (90°), so with no rotation
    // it sits over slice 1; rotating the wheel moves other slices under it.
    ['rotate3d(0, 0, 1, 0deg)', 'Sam'],
    ['rotate3d(0, 0, 1, 45deg)', 'Alex'],
    ['rotate3d(0, 0, 1, 135deg)', 'Kim'],
    ['rotate3d(0, 0, 1, 225deg)', 'Jo'],
    ['rotate3d(0, 0, 1, -100deg)', 'Jo'],
  ])(
    'announces the slice the wheel stopped on at %s, not the reported index',
    async (transform, winner) => {
      const wrapper = mount(SpinTheWheel, {
        props: { manualNames: ['Alex', 'Sam', 'Jo', 'Kim'] },
      })
      const spinner = wrapper.getComponent({ name: 'VueWheelSpinner' })
      spinner.get('canvas').element.style.transform = transform

      spinner.vm.$emit('spin-end', 0)
      await nextTick()
      expect(wrapper.get('.wheel-winner-badge').text()).toBe(`${winner} wins!`)
    },
  )

  it('announces nothing when the reported winner is out of range', async () => {
    const wrapper = mount(SpinTheWheel, { props: { manualNames: ['Alex'] } })

    wrapper.getComponent({ name: 'VueWheelSpinner' }).vm.$emit('spin-end', 5)
    await nextTick()
    expect(wrapper.vm.winnerResult).toBeNull()
    expect(wrapper.find('.wheel-winner-badge').exists()).toBe(false)
  })

  it('hides slice names on small screens and follows screen size changes', async () => {
    const query = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => query),
    )
    const wrapper = mount(SpinTheWheel, {
      props: { manualNames: ['Alex', 'Sam'] },
    })
    await nextTick()
    const sliceTexts = () =>
      wrapper
        .getComponent({ name: 'VueWheelSpinner' })
        .props('slices')
        .map((slice) => slice.text)

    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 640px)')
    expect(sliceTexts()).toEqual(['', ''])

    const [, onChange] = query.addEventListener.mock.calls[0]
    onChange({ matches: true })
    await nextTick()
    expect(sliceTexts()).toEqual(['Alex', 'Sam'])

    wrapper.getComponent({ name: 'VueWheelSpinner' }).vm.$emit('spin-end', 1)
    onChange({ matches: false })
    await nextTick()
    expect(sliceTexts()).toEqual(['', ''])
    expect(wrapper.get('.wheel-winner-badge').text()).toBe('Sam wins!')

    wrapper.unmount()
    expect(query.removeEventListener).toHaveBeenCalledWith('change', onChange)
    vi.unstubAllGlobals()
  })

  it('redraws only at a positive width and disconnects its observer on unmount', () => {
    const wrapper = mount(SpinTheWheel)

    expect(resizeObserver.observe).toHaveBeenCalledWith(wrapper.element)
    resizeObserver.callback([{ contentRect: { width: 0 } }])
    expect(spinnerApi.drawWheel).not.toHaveBeenCalled()
    resizeObserver.callback([{ contentRect: { width: 640 } }])
    expect(spinnerApi.drawWheel).toHaveBeenCalledTimes(1)
    wrapper.unmount()
    expect(resizeObserver.disconnect).toHaveBeenCalledTimes(1)
  })
})
