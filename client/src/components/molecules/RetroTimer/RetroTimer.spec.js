import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RetroTimer from './RetroTimer.vue'

const mountTimer = (timer = { duration: 300, remaining: 65, running: false }) =>
  mount(RetroTimer, { props: { timer }, attachTo: document.body })

describe('RetroTimer', () => {
  it('formats the remaining time as m:ss', async () => {
    const wrapper = mountTimer()

    expect(wrapper.get('.timer-display').text()).toBe('1:05')
    expect(wrapper.get('.timer-edit-btn').attributes('aria-label')).toBe(
      'Edit timer duration, current time 1:05',
    )

    await wrapper.setProps({
      timer: { duration: 300, remaining: 0, running: false },
    })
    expect(wrapper.get('.timer-display').text()).toBe('0:00')
    expect(wrapper.get('.timer-edit-btn').attributes('aria-label')).toBe(
      'Edit timer duration, current time 0:00',
    )

    await wrapper.setProps({
      timer: { duration: 300, remaining: -3, running: false },
    })
    expect(wrapper.get('.timer-display').text()).toBe('0:00')

    await wrapper.setProps({ timer: { duration: 300, running: false } })
    expect(wrapper.get('.timer-display').text()).toBe('0:00')
  })

  it('emits start, pause and reset, and disables invalid actions', async () => {
    const wrapper = mountTimer()

    expect(wrapper.get('[aria-label="Pause timer"]').element.disabled).toBe(
      true,
    )
    await wrapper.get('[aria-label="Start timer"]').trigger('click')
    await wrapper.get('[aria-label="Reset timer"]').trigger('click')
    expect(wrapper.emitted('start')).toEqual([[]])
    expect(wrapper.emitted('reset')).toEqual([[]])

    await wrapper.setProps({
      timer: { duration: 300, remaining: 65, running: true },
    })
    expect(wrapper.get('[aria-label="Start timer"]').element.disabled).toBe(
      true,
    )
    await wrapper.get('[aria-label="Pause timer"]').trigger('click')
    expect(wrapper.emitted('pause')).toEqual([[]])

    await wrapper.setProps({
      timer: { duration: 300, remaining: 0, running: false },
    })
    expect(wrapper.get('[aria-label="Start timer"]').element.disabled).toBe(
      true,
    )
    expect(wrapper.get('[aria-label="Reset timer"]').element.disabled).toBe(
      false,
    )
  })

  it('lets users type a custom time and emits it in seconds', async () => {
    const wrapper = mountTimer()
    const editTimer = async (text, key = 'enter') => {
      await wrapper.get('.timer-edit-btn').trigger('click')
      const input = wrapper.get('.timer-input')
      expect(input.element.value).toBe('1:05')
      expect(document.activeElement).toBe(input.element)
      await input.setValue(text)
      await input.trigger(`keydown.${key}`)
    }

    await editTimer('10')
    await editTimer('7:30')
    await editTimer('0:45')
    await editTimer('99:59')
    expect(wrapper.emitted('set')).toEqual([[600], [450], [45], [5999]])

    for (const invalid of ['', 'abc', '0', '1:75', '100', '0:00']) {
      await editTimer(invalid)
    }
    await editTimer('3', 'esc')
    expect(wrapper.emitted('set')).toHaveLength(4)
    expect(wrapper.find('.timer-input').exists()).toBe(false)

    await wrapper.get('.timer-edit-btn').trigger('click')
    await wrapper.get('.timer-input').setValue('2')
    await wrapper.get('.timer-input').trigger('blur')
    expect(wrapper.emitted('set').at(-1)).toEqual([120])
  })

  it('labels the duration input for screen readers', async () => {
    const wrapper = mountTimer()

    await wrapper.get('.timer-edit-btn').trigger('click')

    expect(wrapper.get('.timer-input').attributes()).toMatchObject({
      'aria-label': 'Timer duration in minutes and seconds',
      inputmode: 'numeric',
      maxlength: '5',
    })
  })

  it('does not allow editing the time while the timer is running', async () => {
    const wrapper = mountTimer({ duration: 300, remaining: 65, running: true })
    const editButton = wrapper.get('.timer-edit-btn')

    expect(editButton.element.disabled).toBe(true)
    expect(editButton.attributes('title')).toBe('Pause to edit the time')
    await editButton.trigger('click')
    expect(wrapper.find('.timer-input').exists()).toBe(false)
  })
})
