import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect } from 'react';

interface ModalProps {
  open: boolean;
  title?: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  size?: 'sm' | 'md' | 'lg';
  closable?: boolean;
}

export function Modal({ open, title, children, onClose, size = 'md', closable = true }: ModalProps) {
  useEffect(() => {
    if (!open || !closable || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, closable]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={() => closable && onClose?.()}>
      <div className={`modal-card modal-${size}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {(title || (closable && onClose)) && (
          <div className="modal-head">
            {title && <h3 className="modal-title">{title}</h3>}
            {closable && onClose && (
              <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
