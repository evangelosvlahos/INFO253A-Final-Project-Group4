import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from './Icons.jsx'
import './FieldDialog.css'

export default function FieldDialog({ title, dialogRef, onClose, children }) {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
    dialog.querySelector('[data-initial-focus]')?.focus()
  }, [dialogRef])

  return createPortal(
    <dialog
      ref={dialogRef}
      className="field-dialog"
      aria-label={title}
      onClose={onClose}
      onClick={event => {
        if (event.target === event.currentTarget) dialogRef.current.close()
      }}
    >
      <div className="field-dialog-content">
        <header className="field-dialog-head">
          <h2 className="edit-bar-title">{title}</h2>
          <button type="button" className="sheet-close" aria-label="Cancel" onClick={() => dialogRef.current.close()}>
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
