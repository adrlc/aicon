// src/components/common/Toast.tsx
// Backward-compatible re-export of the centralized Global Toast context.

export {
  ToastProvider,
  useToast,
  type ToastItem,
  type ToastType,
  type ToastVariant
} from '../../context/ToastContext';
export { ToastViewport } from './ToastViewport';
