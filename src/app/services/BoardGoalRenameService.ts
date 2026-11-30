import type { BoardConfiguration } from "../../core/boardConfiguration";
import { type BoardSnapshot, goalsOfSprint, isForeignSprint } from "../../core/boardIssue";
import { goalColorName } from "../../core/sprintGoals";
import {
  proposableSprintIds,
  type SprintPermissionCache,
  type SprintPermissionReader,
  sprintPermissionCache,
} from "../../core/sprintPermissions";
import {
  type PlanningOutcome,
  type PlanningReader,
  writeTextGoals,
} from "../../core/sprintPlanning";
import { JiraError } from "../../jira/errors";
import type { JiraSprint } from "../../jira/models";
import type { WriteNotice } from "../model/BoardTypes";
import { planningOutcomeMessage, sourceText } from "../model/messages";
import type { BoardScope, BoardWriteGateway, RecordWrite, StateValue } from "./ports";

// Story 13.1 : renommer un objectif texte du sprint en cours depuis le board, en gardant son
// identifiant (ses tickets le suivent). Même séquence que le Sprint Planning (E8 puis E5, une fois
// chacune, relues), ouverte au sprint actif sur demande explicite (décision du 30/11/2026).

/** Ce que l'en-tête d'un objectif propose : le geste, le geste désactivé (droits), ou rien. */
export type GoalRenaming =
  | { readonly kind: "ok" }
  | { readonly kind: "hidden" }
  | { readonly kind: "denied" };

/** Sprints dont Jira a dit que l'utilisateur ne peut pas les modifier, pour un board. */
export interface RenameRefusals {
  readonly boardId: number;
  readonly sprintIds: ReadonlySet<number>;
}

export interface BoardGoalRenameState {
  writeNotice: StateValue<WriteNotice | null>;
  refusals: StateValue<RenameRefusals | null>;
  /** Objectif dont le renommage est en cours d'écriture. */
  renamingGoalId: StateValue<string | null>;
}

export interface BoardGoalRenameEffects {
  scope: BoardScope;
  now(): Date;
  record: RecordWrite;
  sync(): Promise<void>;
}

/**
 * Sprint actif du board qui porte l'objectif texte, s'il peut être renommé depuis le board :
 * mode « texte du sprint » affiché et configuré, sprint du board (jamais un sprint d'un autre
 * board), propriété des objectifs lue au chargement (base de la zone protégée). Sinon `null`.
 */
export function renamableGoalSprint(
  snapshot: BoardSnapshot,
  configuration: BoardConfiguration,
  goalId: string,
): JiraSprint | null {
  if (configuration.goalSource !== "sprintText" || snapshot.goalsOrigin !== "sprintText")
    return null;
  if (!snapshot.goals.some((goal) => goal.id === goalId)) return null;
  const sprintId = snapshot.goalSprintOf?.[goalId] ?? snapshot.sprint?.id;
  const sprint = snapshot.activeSprints.find((candidate) => candidate.id === sprintId);
  if (sprint?.state !== "active" || isForeignSprint(sprint, configuration.boardId)) return null;
  if (!Object.hasOwn(snapshot.storedGoalProperties ?? {}, sprint.id)) return null;
  return sprint;
}

export class BoardGoalRenameService {
  readonly #client: PlanningReader & SprintPermissionReader;
  readonly #gate: BoardWriteGateway;
  readonly #state: BoardGoalRenameState;
  readonly #effects: BoardGoalRenameEffects;
  /** Droits lus une fois par board, à la première demande ; vidés au changement de board. */
  #permissions: SprintPermissionCache = sprintPermissionCache();
  #boardId: number | null = null;
  readonly #requested = new Set<number>();

  constructor(
    client: PlanningReader & SprintPermissionReader,
    gate: BoardWriteGateway,
    state: BoardGoalRenameState,
    effects: BoardGoalRenameEffects,
  ) {
    this.#client = client;
    this.#gate = gate;
    this.#state = state;
    this.#effects = effects;
  }

  /**
   * Geste proposé sur l'en-tête de l'objectif. La première demande pour un sprint lit les droits
   * (règle de 0.43.1) ; tant qu'ils ne sont pas connus, ou s'ils sont indécidables, le geste reste
   * actif et le refus éventuel de Jira est affiché.
   */
  renamable(
    snapshot: BoardSnapshot | null,
    configuration: BoardConfiguration | null,
    goalId: string,
  ): GoalRenaming {
    if (!snapshot || !configuration) return { kind: "hidden" };
    const sprint = renamableGoalSprint(snapshot, configuration, goalId);
    if (!sprint) return { kind: "hidden" };
    this.#readRights(configuration.boardId, sprint);
    const refusals = this.#state.refusals.value;
    return refusals?.boardId === configuration.boardId && refusals.sprintIds.has(sprint.id)
      ? { kind: "denied" }
      : { kind: "ok" };
  }

  #readRights(boardId: number, sprint: JiraSprint): void {
    if (this.#boardId !== boardId) {
      this.#boardId = boardId;
      this.#permissions = sprintPermissionCache();
      this.#requested.clear();
    }
    if (this.#requested.has(sprint.id)) return;
    this.#requested.add(sprint.id);
    void this.#noteRefusal(boardId, sprint);
  }

  /** Lectures seules ; une lecture en échec rend le sprint proposable (jamais rejetée). */
  async #noteRefusal(boardId: number, sprint: JiraSprint): Promise<void> {
    const proposable = await proposableSprintIds(this.#client, [sprint], this.#permissions);
    if (this.#boardId !== boardId || proposable.has(sprint.id)) return;
    const current = this.#state.refusals.peek();
    const known = current?.boardId === boardId ? current.sprintIds : new Set<number>();
    this.#state.refusals.value = { boardId, sprintIds: new Set([...known, sprint.id]) };
  }

  /**
   * Renomme l'objectif : titre vide ou inchangé, rien ; titre d'un autre objectif du même sprint
   * (casse ignorée), refus avant toute écriture. Sinon E8 puis E5 par la porte du board, une seule
   * tentative, journal « objectif », avis si tout n'est pas confirmé, puis relecture du board.
   */
  async rename(
    snapshot: BoardSnapshot | null,
    configuration: BoardConfiguration | null,
    goalId: string,
    title: string,
  ): Promise<void> {
    if (!snapshot || !configuration || this.#state.renamingGoalId.peek() !== null) return;
    const sprint = renamableGoalSprint(snapshot, configuration, goalId);
    if (!sprint) return;
    const refusals = this.#state.refusals.peek();
    if (refusals?.boardId === configuration.boardId && refusals.sprintIds.has(sprint.id)) return;
    const goals = goalsOfSprint(snapshot, sprint.id);
    const goal = goals.find((candidate) => candidate.id === goalId);
    const renamed = title.trim();
    if (!goal || !renamed || renamed === goal.title) return;
    const folded = renamed.toLocaleLowerCase();
    if (
      goals.some(
        (other) => other.id !== goalId && other.title.trim().toLocaleLowerCase() === folded,
      )
    ) {
      this.#state.writeNotice.value = {
        tone: "warning",
        text: "Un autre objectif de ce sprint porte déjà ce titre.",
        suggestion: "Rien n'a été écrit.",
        sessionLost: false,
        issueKey: null,
      };
      return;
    }

    const generation = this.#effects.scope.generation();
    this.#state.writeNotice.value = null;
    this.#state.renamingGoalId.value = goalId;
    try {
      let outcome: PlanningOutcome;
      try {
        outcome = await this.#gate.run(({ writer }) =>
          writeTextGoals(this.#client, writer, {
            sprintId: sprint.id,
            baseText: sprint.goal ?? "",
            baseProperty: snapshot.storedGoalProperties?.[sprint.id] ?? null,
            // Couleur locale du board jamais écrite (préférence personnelle) : un objectif encore
            // absent de la propriété reçoit celle de sa position, comme au rattachement.
            goals: goals.map((candidate) => ({
              ...candidate,
              color: goalColorName(candidate.position),
              ...(candidate.id === goalId ? { title: renamed } : {}),
            })),
            sprintState: "active",
            accountId: snapshot.currentUser?.accountId ?? null,
            now: this.#effects.now(),
          }),
        );
      } catch (error) {
        outcome = { kind: "refused", reason: { reason: "failed", error } };
      }
      if (outcome.kind !== "unchanged") {
        await this.#effects.record({
          action: "objectif",
          issueKey: null,
          from: goal.title,
          to: renamed,
          outcome: auditOutcome(outcome),
          detail: null,
          detailMessage: planningOutcomeMessage(outcome),
        });
      }
      const { scope } = this.#effects;
      if (scope.disposed() || generation !== scope.generation()) return;
      if (outcome.kind !== "done") {
        const error = outcomeError(outcome);
        this.#state.writeNotice.value = {
          tone: outcome.kind === "partial" ? "error" : "warning",
          text: sourceText(planningOutcomeMessage(outcome)),
          suggestion: null,
          sessionLost: error instanceof JiraError && error.isAuthenticationFailure,
          issueKey: null,
        };
      }
      await this.#effects.sync();
    } finally {
      this.#state.renamingGoalId.value = null;
    }
  }
}

function outcomeError(outcome: PlanningOutcome): unknown {
  if (outcome.kind === "partial") return outcome.error;
  if (outcome.kind === "refused" && outcome.reason.reason === "failed") return outcome.reason.error;
  return null;
}

/** Comme le Sprint Planning : écrit, « réussi » ; résultat inconnu après envoi, « incertain ». */
function auditOutcome(outcome: PlanningOutcome): "réussi" | "échec" | "incertain" {
  if (outcome.kind === "done" || outcome.kind === "unchanged") return "réussi";
  return outcome.kind === "partial" &&
    outcome.error instanceof JiraError &&
    outcome.error.isOutcomeUnknown
    ? "incertain"
    : "échec";
}
