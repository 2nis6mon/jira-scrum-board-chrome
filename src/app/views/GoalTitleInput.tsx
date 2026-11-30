import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { SprintGoal } from "../../core/sprintGoals";

/**
 * Titre d'objectif modifiable sur place, partagé par le Sprint Planning et le board (13.1) : écrit
 * dans Jira quand il est validé (Entrée ou sortie du champ), Échap rend le titre de Jira. Un titre
 * vide ou inchangé n'écrit rien. `onClose` (board) : le champ a été validé ou annulé.
 */
export function GoalTitleInput({
  goal,
  label,
  className,
  disabled,
  autoFocus = false,
  onRename,
  onClose,
}: {
  goal: SprintGoal;
  label: string;
  className: string;
  disabled: boolean;
  autoFocus?: boolean;
  /** Écrit le titre puis rend celui relu dans Jira (`null` : objectif disparu). */
  onRename(title: string): Promise<string | null>;
  onClose?: () => void;
}) {
  const [value, setValue] = useState(goal.title);
  // Dernier titre envoyé : la sortie du champ juste après Entrée ne le renvoie pas.
  const sent = useRef<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    setValue(goal.title);
    sent.current = null;
  }, [goal.title]);

  useLayoutEffect(() => {
    if (!autoFocus) return;
    field.current?.focus();
    field.current?.select();
  }, [autoFocus]);

  const restore = (input: HTMLInputElement) => {
    input.value = goal.title;
    setValue(goal.title);
  };
  const commit = (input: HTMLInputElement) => {
    const title = input.value.trim();
    if (!title) {
      restore(input);
      return;
    }
    if (title === goal.title || title === sent.current) return;
    sent.current = title;
    void onRename(title).then((jiraTitle) => {
      // Refus ou échec relu sans changement dans Jira : le champ rend le titre de Jira et le
      // même titre peut être renvoyé.
      if (jiraTitle === null || jiraTitle === title || sent.current !== title) return;
      sent.current = null;
      input.value = jiraTitle;
      setValue(jiraTitle);
    });
  };

  return (
    <input
      ref={field}
      class={className}
      type="text"
      aria-label={label}
      title={goal.title}
      value={value}
      maxLength={500}
      disabled={disabled}
      onInput={(event) => setValue(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit(event.currentTarget);
          onClose?.();
        } else if (event.key === "Escape") {
          event.preventDefault();
          restore(event.currentTarget);
          onClose?.();
        }
      }}
      onBlur={(event) => {
        commit(event.currentTarget);
        onClose?.();
      }}
    />
  );
}
