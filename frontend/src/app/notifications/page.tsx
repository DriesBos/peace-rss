'use client';

import { toast } from 'sonner';
import { textPage } from '@/lib/textPage';
import { Button } from '@/components/Button/Button';
import { readerCopy } from '@/content/reader';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';

type ToastButton = {
  id: string;
  label: string;
  onClick: () => void;
};

const TOAST_BUTTONS: ToastButton[] = [
  {
    id: 'default',
    label: readerCopy.toastDemo.buttons.default,
    onClick: () => toast(readerCopy.toastDemo.defaultToast),
  },
  {
    id: 'description',
    label: readerCopy.toastDemo.buttons.description,
    onClick: () =>
      toast(readerCopy.toastDemo.descriptionTitle, {
        description: readerCopy.toastDemo.descriptionBody,
      }),
  },
  {
    id: 'success',
    label: readerCopy.toastDemo.buttons.success,
    onClick: () => toast.success(readerCopy.toastDemo.successToast),
  },
  {
    id: 'error',
    label: readerCopy.toastDemo.buttons.error,
    onClick: () =>
      toast.error(readerCopy.toastDemo.errorTitle, {
        description: readerCopy.toastDemo.errorBody,
      }),
  },
  {
    id: 'action',
    label: readerCopy.toastDemo.buttons.action,
    onClick: () =>
      toast(readerCopy.toastDemo.actionTitle, {
        action: (
          <button
            type="button"
            className="cursor-pointer border-none bg-transparent text-inherit"
            onClick={() => toast(readerCopy.toastDemo.actionUndoResult)}
          >
            {readerCopy.toastDemo.actionUndoLabel}
          </button>
        ),
      }),
  },
  {
    id: 'cancel',
    label: readerCopy.toastDemo.buttons.cancel,
    onClick: () =>
      toast(readerCopy.toastDemo.cancelTitle, {
        cancel: (
          <button
            type="button"
            className="cursor-pointer border-none bg-transparent text-inherit opacity-70"
            onClick={() => toast(readerCopy.toastDemo.cancelResult)}
          >
            {readerCopy.toastDemo.cancelLabel}
          </button>
        ),
      }),
  },
  {
    id: 'loading',
    label: readerCopy.toastDemo.buttons.loading,
    onClick: () => {
      const toastId = toast.loading(readerCopy.toastDemo.loadingTitle);
      setTimeout(() => {
        toast.success(readerCopy.toastDemo.loadingSuccess, { id: toastId });
      }, 1200);
    },
  },
  {
    id: 'promise',
    label: readerCopy.toastDemo.buttons.promise,
    onClick: () => {
      const syncPromise = new Promise<string>((resolve) => {
        setTimeout(
          () => resolve(readerCopy.toastDemo.promiseSuccess),
          1400
        );
      });

      toast.promise(syncPromise, {
        loading: readerCopy.toastDemo.promiseLoading,
        success: (message) => message,
        error: readerCopy.toastDemo.promiseError,
      });
    },
  },
  {
    id: 'custom',
    label: readerCopy.toastDemo.buttons.custom,
    onClick: () =>
      toast(
        <div className="flex flex-col gap-[2px]">
          <strong>{readerCopy.toastDemo.customTitle}</strong>
          <span>{readerCopy.toastDemo.customBody}</span>
        </div>
      ),
  },
];

export default function NotificationsPage() {
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />

          <div className={textPage.textBlock}>
            <h2 className={textPage.sectionTitle}>{readerCopy.pages.notificationsTitle}</h2>
            <p className={textPage.lead}>
              {readerCopy.pages.notificationsLead}
            </p>
            <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-6">
              {TOAST_BUTTONS.map((button) => (
                <Button
                  key={button.id}
                  type="button"
                  variant="primary"
                  className="justify-center"
                  onClick={button.onClick}
                >
                  {button.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
