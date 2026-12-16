import { useEffect, useId, type ReactNode, type Ref } from 'react'

import { useChangeGate } from '@/change-gates/context'
import { cn } from '@/lib/cn'

/** The boxes a flagged field outlines: its own text box, number box or dropdown, or what it marks. */
export const ATTENTION_BOXES =
  'input:not([type=checkbox]):not([type=radio]), select, textarea, [data-attention-box]'

/**
 * The wrapper a form field is pointed at through (see `use-field-attention`).
 * While flagged its message sits right under it; otherwise it draws nothing of
 * its own.
 *
 * With `field-attention` on (a-refused-save-points-at-the-field, D1), the
 * outline is the field's own box: `data-field-attention` on this wrapper lets one rule
 * in `index.css` draw the box's border in the danger colour, and no frame is
 * drawn around label and message. A field that is not one box marks its box
 * with `data-attention-box` (D2). Off, the outline is its own layer, a little
 * outside the field, as #79 drew it.
 */
export function AttentionField({
  attentionRef,
  message,
  className,
  testId,
  children,
}: {
  attentionRef: Ref<HTMLDivElement>
  message: string | null
  className?: string
  testId?: string
  children: ReactNode
}) {
  const onBox = useChangeGate('field-attention')
  const messageId = useId()

  // The box says it is the invalid one, and which sentence describes it. The
  // wrapper is found through the message, which is only there while flagged.
  useEffect(() => {
    const wrapper = document.getElementById(messageId)?.parentElement
    if (!onBox || !message || !wrapper) return
    const boxes = [...wrapper.querySelectorAll<HTMLElement>(ATTENTION_BOXES)]
    for (const box of boxes) {
      box.setAttribute('aria-invalid', 'true')
      box.setAttribute('aria-describedby', messageId)
    }
    return () => {
      for (const box of boxes) {
        box.removeAttribute('aria-invalid')
        box.removeAttribute('aria-describedby')
      }
    }
  }, [onBox, message, messageId])

  return (
    <div
      ref={attentionRef}
      data-invalid={message ? '' : undefined}
      data-field-attention={message && onBox ? '' : undefined}
      data-testid={testId}
      className={cn('relative', className)}
    >
      {message && !onBox && (
        <span
          aria-hidden
          data-attention-frame=""
          className="pointer-events-none absolute -inset-2 rounded-xl ring-2 ring-danger"
        />
      )}
      {children}
      {message && (
        <p id={messageId} role="alert" className="mt-2 text-sm font-semibold text-danger">
          {message}
        </p>
      )}
    </div>
  )
}
