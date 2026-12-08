const controlsSelector = 'input:not([type="hidden"]),textarea,select,[role="combobox"],[role="checkbox"],[role="switch"],[role="spinbutton"],[contenteditable="true"],[data-enter-control]'

function available(element: HTMLElement) {
 return element.tabIndex >= 0 && !element.matches(':disabled,[readonly],[aria-disabled="true"],[aria-readonly="true"]') &&
  !element.closest('[hidden],[inert],[aria-hidden="true"]') && element.getClientRects().length > 0 &&
  getComputedStyle(element).visibility === 'visible'
}

export function enterControls(root: HTMLElement): HTMLElement[] {
 const groups = new Set<Element>()
 return Array.from(root.querySelectorAll<HTMLElement>(controlsSelector)).filter(element => {
  if (!available(element)) return false
  // A segmented date is one field, rather than three stops for day/month/year.
  const group = element.closest('[data-enter-group]')
  if (group && groups.has(group)) return false
  if (group) groups.add(group)
  return true
 })
}

export function focusNextField(root: HTMLElement, current: HTMLElement, direction = 1) {
 const controls = enterControls(root), group = current.closest('[data-enter-group]')
 const index = controls.findIndex(control => control === current || Boolean(group?.contains(control)))
 const next = index < 0 ? undefined : controls[index + direction]
 if (!next) return
 next.focus({preventScroll: true})
 if (next instanceof HTMLInputElement && ['text','search','tel','url','email','password'].includes(next.type)) next.select()
 next.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'})
}

// Capture also sees portalled select options. It never handles controls in
// dialogs or outside the editor, and never invokes save/finish actions.
export function installEnterNavigation(getRoot: () => HTMLElement | null, enabled: () => boolean) {
 let disposed = false
 let pendingSelect: {root: HTMLElement; trigger: HTMLElement; direction: number} | undefined
 const timers = new Set<ReturnType<typeof setTimeout>>(), frames = new Set<number>()
 const modalOpen = () => Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"],[role="alertdialog"]')).some(dialog => dialog.getClientRects().length > 0)
 function onFocusin(event: FocusEvent) {
  if (!pendingSelect) return
  if (modalOpen()) { pendingSelect = undefined; return }
  if (event.target !== pendingSelect.trigger) return
  const {root,trigger,direction} = pendingSelect
  pendingSelect = undefined
  const timer = setTimeout(() => {
   timers.delete(timer)
   const frame = requestAnimationFrame(() => {
    frames.delete(frame)
    if (!disposed && enabled() && !modalOpen() && getRoot() === root && trigger.isConnected && trigger.getAttribute('aria-expanded') === 'false' && document.activeElement === trigger) focusNextField(root, trigger, direction)
   })
   frames.add(frame)
  }, 0)
  timers.add(timer)
 }
 function cancelPendingSelect() { pendingSelect = undefined }
 function onKeydown(event: KeyboardEvent) {
  if (!event.repeat) cancelPendingSelect()
  if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || !enabled() || modalOpen()) return
  const root = getRoot(), target = event.target
  if (!root || !(target instanceof HTMLElement)) return
  const listbox = target.closest<HTMLElement>('[role="listbox"]')
  if (listbox) {
   // Selects temporarily mark the background aria-hidden while open, so locate
   // the owning trigger by its public ARIA relation, not the current tab stops.
   const trigger = Array.from(root.querySelectorAll<HTMLElement>('[role="combobox"][aria-controls]')).find(control => control.getAttribute('aria-controls')?.split(/\s+/).includes(listbox.id))
   if (!trigger || !target.closest('[role="option"]:not([data-disabled]):not([aria-disabled="true"])')) return
   if (event.repeat) { event.preventDefault(); return }
   // Wait for the select's own focus restoration, including closing animation.
   // A reference/confirmation dialog cancels the move instead of losing focus.
   pendingSelect = {root,trigger,direction:event.shiftKey ? -1 : 1}
   return
  }
  const current = target.closest<HTMLElement>(controlsSelector)
  if (!current || !root.contains(current) || !available(current)) return
  if (event.shiftKey && (current instanceof HTMLTextAreaElement || current.isContentEditable && current.getAttribute('role') !== 'spinbutton')) return
  // Reference buttons retain Enter activation. Auxiliary buttons are not stops.
  if (current.matches('[data-enter-control]') && !event.shiftKey) return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) focusNextField(root, current, event.shiftKey ? -1 : 1)
 }
 document.addEventListener('keydown', onKeydown, true)
 document.addEventListener('focusin', onFocusin, true)
 document.addEventListener('pointerdown', cancelPendingSelect, true)
 return () => {
  disposed = true
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('focusin', onFocusin, true)
  document.removeEventListener('pointerdown', cancelPendingSelect, true)
  cancelPendingSelect()
  for (const timer of timers) clearTimeout(timer)
  for (const frame of frames) cancelAnimationFrame(frame)
 }
}
