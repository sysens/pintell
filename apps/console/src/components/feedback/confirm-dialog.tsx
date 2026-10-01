'use client';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconTile,
} from '@pintell/ui';
import { CircleHelpIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** Shown on the confirm button while the action runs. */
  pendingLabel: string;
  pending: boolean;
  /** Red confirm button for actions that discard or refuse something. */
  destructive?: boolean;
  /** Keeps the confirm button disabled, e.g. until a required note is written. */
  confirmDisabled?: boolean;
  onConfirm: () => void;
  /** Extra inputs (a note, a limit) rendered between the text and the buttons. */
  children?: ReactNode;
}

/**
 * The console's confirmation step. Cancel comes first so it receives the initial focus;
 * Enter submits. While the action runs the dialog cannot be dismissed, so the operator
 * sees how it ended. A destructive step is marked by a warning tile as well as the red
 * button, so it never relies on colour alone.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  pending,
  destructive = false,
  confirmDisabled = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent role="alertdialog" className="sm:max-w-lg">
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            // React bubbles a portal's events to its React ancestors: a dialog opened from
            // inside another form must not submit that form too.
            event.stopPropagation();
            if (!pending && !confirmDisabled) {
              onConfirm();
            }
          }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <IconTile
              variant="soft"
              radius="full"
              className={destructive ? 'text-destructive' : 'text-primary'}
            >
              {destructive ? (
                <TriangleAlertIcon aria-hidden="true" />
              ) : (
                <CircleHelpIcon aria-hidden="true" />
              )}
            </IconTile>
            <DialogHeader className="min-w-0 flex-1 text-left sm:pt-1">
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
          </div>
          {children}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                onOpenChange(false);
              }}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={pending || confirmDisabled}
            >
              {pending ? (
                <>
                  <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
                  {pendingLabel}
                </>
              ) : (
                confirmLabel
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
