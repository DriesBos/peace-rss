'use client';

import { toast } from 'sonner';
import { textPage } from '@/lib/textPage';
import { Button } from '@/components/Button/Button';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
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
    label: 'Default',
    onClick: () => toast(NOTIFICATION_COPY.demo.defaultToast),
  },
  {
    id: 'description',
    label: 'With description',
    onClick: () =>
      toast(NOTIFICATION_COPY.demo.descriptionTitle, {
        description: NOTIFICATION_COPY.demo.descriptionBody,
      }),
  },
  {
    id: 'success',
    label: 'Success',
    onClick: () => toast.success(NOTIFICATION_COPY.demo.successToast),
  },
  {
    id: 'error',
    label: 'Error',
    onClick: () =>
      toast.error(NOTIFICATION_COPY.demo.errorTitle, {
        description: NOTIFICATION_COPY.demo.errorBody,
      }),
  },
  {
    id: 'action',
    label: 'Action',
    onClick: () =>
      toast(NOTIFICATION_COPY.demo.actionTitle, {
        action: (
          <button
            type="button"
            className="cursor-pointer border-none bg-transparent text-inherit"
            onClick={() => toast(NOTIFICATION_COPY.demo.actionUndoResult)}
          >
            {NOTIFICATION_COPY.demo.actionUndoLabel}
          </button>
        ),
      }),
  },
  {
    id: 'cancel',
    label: 'Cancel',
    onClick: () =>
      toast(NOTIFICATION_COPY.demo.cancelTitle, {
        cancel: (
          <button
            type="button"
            className="cursor-pointer border-none bg-transparent text-inherit opacity-70"
            onClick={() => toast(NOTIFICATION_COPY.demo.cancelResult)}
          >
            {NOTIFICATION_COPY.demo.cancelLabel}
          </button>
        ),
      }),
  },
  {
    id: 'loading',
    label: 'Loading',
    onClick: () => {
      const toastId = toast.loading(NOTIFICATION_COPY.demo.loadingTitle);
      setTimeout(() => {
        toast.success(NOTIFICATION_COPY.demo.loadingSuccess, { id: toastId });
      }, 1200);
    },
  },
  {
    id: 'promise',
    label: 'Promise',
    onClick: () => {
      const syncPromise = new Promise<string>((resolve) => {
        setTimeout(
          () => resolve(NOTIFICATION_COPY.demo.promiseSuccess),
          1400
        );
      });

      toast.promise(syncPromise, {
        loading: NOTIFICATION_COPY.demo.promiseLoading,
        success: (message) => message,
        error: NOTIFICATION_COPY.demo.promiseError,
      });
    },
  },
  {
    id: 'custom',
    label: 'Custom',
    onClick: () =>
      toast(
        <div className="flex flex-col gap-[2px]">
          <strong>{NOTIFICATION_COPY.demo.customTitle}</strong>
          <span>{NOTIFICATION_COPY.demo.customBody}</span>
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
            <h2 className={textPage.sectionTitle}>Notifications</h2>
            <p className={textPage.lead}>
              Trigger each toast style to preview how notifications feel in the app.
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
