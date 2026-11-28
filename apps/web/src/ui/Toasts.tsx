import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider.tsx';

type Tone = 'success' | 'error';
interface Toast {
  readonly id: number;
  readonly tone: Tone;
  readonly message: string;
}

const ToastContext = createContext<((message: string, tone?: Tone) => void) | null>(null);

/** Notifications announced through live regions: polite for success, assertive for errors. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string, tone: Tone = 'success') => {
      const id = ++next.current;
      setToasts((all) => [...all.slice(-2), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);
  const render = (tone: Tone) =>
    toasts
      .filter((x) => x.tone === tone)
      .map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`}>
          {toast.tone === 'error' ? <CircleAlert aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          <p>{toast.message}</p>
          <button type="button" className="icon-button" onClick={() => dismiss(toast.id)} aria-label={t.common.dismiss}>
            <X aria-hidden="true" />
          </button>
        </div>
      ));
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts">
        <div role="status" aria-live="polite">
          {render('success')}
        </div>
        <div role="alert" aria-live="assertive">
          {render('error')}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside <ToastProvider>.');
  return value;
}
