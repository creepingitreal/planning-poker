import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ActionItemAssignee from './ActionItemAssignee.vue'

const participants = [
  { id: 'socket-alex', name: 'Alex' },
  { id: 'socket-sam', name: 'Sam' },
]

const mountAssignee = (props = {}, options = {}) =>
  mount(ActionItemAssignee, {
    ...options,
    props: {
      cardId: 'card-one',
      cardText: 'Send follow-up',
      participants,
      ...props,
    },
  })

const openPicker = async (wrapper) => {
  await wrapper.get('.owner-trigger').trigger('click')
  return wrapper.get('[role="combobox"]')
}

describe('ActionItemAssignee', () => {
  it('hides the owner label until assigned and opens a labelled participant list', async () => {
    const wrapper = mountAssignee()

    await flushPromises()
    expect(wrapper.find('.owner-label').exists()).toBe(false)
    expect(wrapper.get('.owner-trigger').classes()).toContain('icon-only')
    expect(wrapper.get('icon-stub').attributes('is-icon')).toBe('false')
    const combobox = await openPicker(wrapper)
    expect(wrapper.get('.owner-trigger').exists()).toBe(true)
    expect(wrapper.get('.owner-trigger').classes()).toContain('is-active')
    expect(wrapper.get('.owner-trigger').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(
      Array.from(
        wrapper
          .get('.owner-control')
          .element.querySelectorAll('button, .owner-picker'),
      ),
    ).toEqual([
      wrapper.get('.owner-trigger').element,
      wrapper.get('.owner-picker').element,
    ])
    expect(wrapper.get('.owner-control').classes()).toContain(
      'owner-control-open',
    )
    expect(combobox.attributes('aria-autocomplete')).toBe('list')
    expect(combobox.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[role="listbox"]').text()).toContain('Alex')
    expect(wrapper.get('[role="listbox"]').text()).toContain('Sam')
  })

  it('filters participants and offers a free-text owner when there is no exact match', async () => {
    const wrapper = mountAssignee()
    const combobox = await openPicker(wrapper)

    await combobox.setValue('Pat')

    expect(wrapper.get('[role="listbox"]').text()).toContain('Assign to Pat')
    expect(wrapper.get('[role="listbox"]').text()).not.toContain('Alex')
    await wrapper.get('[role="option"]').trigger('click')
    expect(wrapper.emitted('assign')).toEqual([['Pat']])
  })

  it('uses the matching participant rather than free text for an exact match', async () => {
    const wrapper = mountAssignee()
    const combobox = await openPicker(wrapper)

    await combobox.setValue('Alex')

    expect(wrapper.get('[role="listbox"]').text()).toContain('Alex')
    expect(wrapper.get('[role="listbox"]').text()).not.toContain(
      'Assign to Alex',
    )
    await combobox.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('assign')).toEqual([['Alex']])
    expect(wrapper.get('.owner-trigger').exists()).toBe(true)
    expect(wrapper.get('.owner-trigger').classes()).not.toContain('is-active')
  })

  it('supports arrow navigation and Escape in the unassigned picker', async () => {
    const wrapper = mountAssignee({}, { attachTo: document.body })
    let combobox = await openPicker(wrapper)
    await combobox.trigger('keydown', { key: 'ArrowDown' })

    expect(combobox.attributes('aria-activedescendant')).toBe(
      'assignee-options-card-one-option-1',
    )
    await combobox.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.owner-trigger').element)

    combobox = await openPicker(wrapper)
    await combobox.setValue('Alex')
    await combobox.trigger('keydown', { key: 'ArrowDown' })
    await combobox.trigger('keydown', { key: 'ArrowUp' })
    await combobox.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('assign')).toEqual([['Alex']])
    wrapper.unmount()
  })

  it('closes on blur without taking focus from the next control', async () => {
    const wrapper = mountAssignee({}, { attachTo: document.body })
    const combobox = await openPicker(wrapper)
    const nextButton = document.createElement('button')
    document.body.appendChild(nextButton)

    nextButton.focus()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
    expect(document.activeElement).toBe(nextButton)

    nextButton.remove()
    wrapper.unmount()
  })

  it('shows the full assigned name and can unassign it', async () => {
    const assignee = 'Alexandria Montgomery-Wellington-Smythe'
    const wrapper = mountAssignee({ assignee })

    await flushPromises()
    expect(wrapper.get('.owner-label').text()).toBe(
      `Assigned: ${assignee.toUpperCase()}`,
    )
    expect(wrapper.get('.owner-label').attributes('title')).toBe(
      `Assigned to: ${assignee}`,
    )
    expect(wrapper.find('.owner-control').exists()).toBe(false)
    expect(wrapper.find('.owner-trigger').exists()).toBe(false)
    expect(wrapper.get('.owner-unassign').attributes('aria-label')).toBe(
      'Unassign owner for Send follow-up',
    )
    expect(wrapper.get('.owner-unassign').classes()).toContain('icon-only')
    expect(wrapper.get('icon-stub').attributes('is-icon')).toBe('false')

    await wrapper.get('.owner-unassign').trigger('click')
    expect(wrapper.emitted('assign')).toEqual([[null]])

    await wrapper.setProps({ assignee: null })
    expect(wrapper.get('.owner-trigger').exists()).toBe(true)
    expect(wrapper.find('.owner-unassign').exists()).toBe(false)
  })
})
