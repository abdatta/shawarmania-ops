import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { FormEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ChangeGatesForTest, describeChangeGate } from '@/test/change-gates'

import { AttentionField } from './attention-field'
import { useFieldAttention } from './use-field-attention'

/**
 * A refused save points at the field (a-refused-save-points-at-the-field).
 * Off, the flagged field is framed as #79 drew it; on, the outline is the box
 * itself, which says it is invalid and which sentence describes it.
 */
function NameForm() {
  const attention = useFieldAttention<'name' | 'outlets'>()
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget as HTMLFormElement)
        if (!String(data.get('name') ?? '').trim()) attention.flag('name', 'A name is needed.')
        else attention.flag('outlets', 'Choose an outlet.')
      }}
    >
      <AttentionField
        attentionRef={attention.register('name')}
        message={attention.messageFor('name')}
        testId="name-field"
      >
        <label>
          Name
          <input name="name" onChange={() => attention.clear('name')} />
        </label>
      </AttentionField>
      <AttentionField
        attentionRef={attention.register('outlets')}
        message={attention.messageFor('outlets')}
        testId="outlets-field"
      >
        <div data-attention-box="" role="group" aria-label="Outlets">
          <label>
            <input type="checkbox" /> Kalyani
          </label>
        </div>
      </AttentionField>
      <button type="submit">Save</button>
    </form>
  )
}

function renderForm(on: boolean) {
  return render(
    <ChangeGatesForTest on={{ 'field-attention': on }}>
      <NameForm />
    </ChangeGatesForTest>,
  )
}

describeChangeGate('field-attention', (on) => {
  it('puts the message under the field and the cursor in its box', async () => {
    const user = userEvent.setup()
    renderForm(on)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByTestId('name-field')).toHaveTextContent('A name is needed.')
    expect(screen.getByLabelText('Name')).toHaveFocus()
  })

  it(
    on ? 'outlines the box itself, and no frame' : 'frames the whole field, as #79 drew it',
    async () => {
      const user = userEvent.setup()
      renderForm(on)

      await user.click(screen.getByRole('button', { name: 'Save' }))

      const field = screen.getByTestId('name-field')
      const box = screen.getByLabelText('Name')
      if (on) {
        expect(field).toHaveAttribute('data-field-attention')
        expect(field.querySelector('[data-attention-frame]')).toBeNull()
        expect(box).toHaveAttribute('aria-invalid', 'true')
        expect(box).toHaveAccessibleDescription('A name is needed.')
      } else {
        expect(field).not.toHaveAttribute('data-field-attention')
        expect(field.querySelector('[data-attention-frame]')).not.toBeNull()
        expect(box).not.toHaveAttribute('aria-invalid')
      }
    },
  )

  it('lets go of the field as soon as it changes', async () => {
    const user = userEvent.setup()
    renderForm(on)

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.type(screen.getByLabelText('Name'), 'A')

    expect(screen.getByTestId('name-field')).not.toHaveTextContent('A name is needed.')
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByTestId('name-field')).not.toHaveAttribute('data-field-attention')
  })
})

describe('motion', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  })

  for (const reduce of [false, true]) {
    it(reduce ? 'pulses under reduced motion' : 'shakes otherwise', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce, media: query }))
      const animate = vi.fn()
      Object.defineProperty(HTMLElement.prototype, 'animate', {
        value: animate,
        configurable: true,
      })
      const user = userEvent.setup()
      renderForm(true)

      await user.click(screen.getByRole('button', { name: 'Save' }))

      const [frames, options] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions]
      expect('opacity' in frames[0]!).toBe(reduce)
      expect(options.duration).toBe(reduce ? 600 : 420)
    })
  }
})

describe('a group of choices, with field-attention on', () => {
  it('marks the group’s own border, not each choice', async () => {
    const user = userEvent.setup()
    renderForm(true)

    await user.type(screen.getByLabelText('Name'), 'Asha')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByTestId('outlets-field')).toHaveAttribute('data-field-attention')
    expect(screen.getByRole('group', { name: 'Outlets' })).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('checkbox')).not.toHaveAttribute('aria-invalid')
    // The cursor lands on the first choice, so a keyboard user is in the group.
    expect(screen.getByRole('checkbox')).toHaveFocus()
  })
})
