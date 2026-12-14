import { useEffect } from 'react';
import { Toaster, toast } from 'sonner';

export default function SiteFeedback() {
  useEffect(() => {
    const onToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) toast.success(message);
    };
    const onToastError = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) toast.error(message);
    };
    document.addEventListener('catalog:toast', onToast);
    document.addEventListener('catalog:toast-error', onToastError);
    return () => {
      document.removeEventListener('catalog:toast', onToast);
      document.removeEventListener('catalog:toast-error', onToastError);
    };
  }, []);

  return <Toaster theme="dark" position="bottom-right" richColors />;
}
