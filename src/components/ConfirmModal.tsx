import React from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { AlertTriangle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ConfirmModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onClose: () => void;
  isDanger?: boolean;
}

export default function ConfirmModal({
  isOpen,
  title = 'Xác nhận hành động',
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  onConfirm,
  onClose,
  isDanger = true
}: ConfirmModalProps) {
  const dialogRef = useDialogFocus(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        id="custom-confirm-overlay" 
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs z-[100] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Xác nhận hành động"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.15 }}
          className="w-full max-w-sm bg-[var(--ui-surface)] text-[var(--ui-ink)] border border-[var(--ui-line)] rounded-3xl shadow-2xl p-6 relative overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top warning line decoration */}
          <div className={`absolute top-0 left-0 right-0 h-1.5 ${isDanger ? 'bg-rose-500' : 'bg-indigo-500'}`} />

          {/* Close button */}
          <button
            onClick={onClose}
            aria-label="Đóng xác nhận"
            className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--ui-muted)] hover:text-[var(--ui-ink)] hover:bg-[var(--ui-soft)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Icon and Title */}
          <div className="flex items-start gap-3.5 mb-4">
            <div className={`p-2.5 rounded-2xl shrink-0 ${isDanger ? 'bg-[var(--ui-error-soft)] text-[var(--ui-error)]' : 'bg-[var(--ui-tint)] text-[var(--ui-primary)]'}`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-[var(--ui-ink)] leading-snug">
                {title}
              </h3>
              <p className="text-xs text-[var(--ui-muted)] leading-relaxed font-medium">
                {message}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2.5 mt-5">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 bg-[var(--ui-soft)] hover:brightness-95 text-[var(--ui-ink)] font-bold text-xs rounded-xl transition-all border border-[var(--ui-line)] cursor-pointer text-center"
            >
              {cancelText}
            </button>
            <button
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className={`flex-1 py-2.5 text-white font-bold text-xs rounded-xl transition-all shadow-md cursor-pointer text-center ${
                isDanger 
                  ? 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 shadow-rose-600/10' 
                  : 'bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 shadow-indigo-600/10'
              }`}
            >
              {confirmText}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
