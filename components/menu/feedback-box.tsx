"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/ui/toast";
import { LIMITS } from "@/lib/validation";
import {
  submitFeedback,
  type FeedbackState,
} from "@/app/(app)/menu/actions";

function SaveButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className="btn btn-primary h-11 px-5 text-sm"
      disabled={pending}
    >
      {pending ? "Saving…" : "Save comment"}
      {!pending && <Icon name="arrowRight" size={15} />}
    </button>
  );
}

export function FeedbackBox({
  menuId,
  initialComment,
}: {
  menuId: string;
  initialComment: string | null;
}) {
  const [state, formAction] = useActionState<FeedbackState, FormData>(
    submitFeedback,
    null,
  );
  const [comment, setComment] = useState(initialComment ?? "");
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show("Comment saved for this meal.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form action={formAction} className="mt-3">
      <input type="hidden" name="menu_id" value={menuId} />
      <label className="label" htmlFor={`comment-${menuId}`}>
        Your comment on this meal
      </label>
      <textarea
        id={`comment-${menuId}`}
        name="comment"
        rows={2}
        maxLength={LIMITS.feedback}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="What worked, what didn't? The secretary reads every comment."
        className="field resize-y"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-cocoa-400">
          {comment.length}/{LIMITS.feedback}
        </span>
        <div className="flex items-center gap-3">
          {state?.ok && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-leaf-700">
              <Icon name="check" size={14} />
              Saved
            </span>
          )}
          <SaveButton />
        </div>
      </div>
    </form>
  );
}
