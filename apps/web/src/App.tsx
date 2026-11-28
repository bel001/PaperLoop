import { RouterProvider } from 'react-router/dom';
import { DatabaseGate } from './app/DatabaseGate.tsx';
import { router } from './app/router.tsx';
import { ThemeProvider } from './app/theme.tsx';
import { OfflineProvider } from './offline/OfflineProvider.tsx';
import { I18nProvider } from './i18n/I18nProvider.tsx';
import { ToastProvider } from './ui/Toasts.tsx';

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <ToastProvider>
          <DatabaseGate>
            <OfflineProvider>
              <RouterProvider router={router} />
            </OfflineProvider>
          </DatabaseGate>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
